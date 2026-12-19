/**
 * Задачи: чтение и запись в базу.
 */
import { UserFacingError } from "@/lib/errors";
import {
  DEFAULT_BLOCKS,
  nextCode,
  STATUS,
  type Task,
  type TaskStatus,
  type TaskType,
} from "@/lib/model";
import { db, type Db } from "./db";

const ISO_TS = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

const TASK_COLUMNS = `
  id::text as id, code, title, status, type, block, assignee,
  to_char(due, 'YYYY-MM-DD') as due,
  description,
  to_char(done_at at time zone 'UTC', ${ISO_TS}) as done_at,
  to_char(updated_at at time zone 'UTC', ${ISO_TS}) as updated_at
`;

interface TaskRow {
  id: string;
  code: string | null;
  title: string;
  status: TaskStatus;
  type: TaskType;
  block: string | null;
  assignee: string | null;
  due: string | null;
  description: string;
  done_at: string | null;
  updated_at: string;
}

function toTask(r: TaskRow): Task {
  return {
    id: r.id,
    code: r.code,
    title: r.title,
    status: r.status,
    type: r.type,
    block: r.block,
    assignee: r.assignee,
    due: r.due,
    description: r.description,
    doneAt: r.done_at,
    updatedAt: r.updated_at,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTaskId(id: string): boolean {
  return UUID_RE.test(id);
}

function notFound(): UserFacingError {
  return new UserFacingError("not_found", "Задачу удалили", 404);
}

/**
 * Все задачи (assignee не задан) или задачи одного человека.
 * Закрытые берём только за последние 8 дней — для блока «Готово за 7 дней».
 */
export async function listTasks(assignee?: string, conn?: Db): Promise<Task[]> {
  const d = conn ?? (await db());
  const rows = await d.query<TaskRow>(
    `select ${TASK_COLUMNS} from tasks
     where deleted_at is null
       and (status <> 'Готово' or done_at >= now() - interval '8 days')
       and ($1::text is null or assignee = $1::text)
     order by due nulls last, code`,
    [assignee ?? null],
  );
  return rows.map(toTask);
}

/** Все задачи без фильтра по закрытым — для импорта и проверки кодов. */
export async function listAllTasks(conn?: Db): Promise<Task[]> {
  const d = conn ?? (await db());
  const rows = await d.query<TaskRow>(`select ${TASK_COLUMNS} from tasks where deleted_at is null order by code`);
  return rows.map(toTask);
}

export async function getTask(id: string, conn?: Db): Promise<Task> {
  if (!isTaskId(id)) throw notFound();
  const d = conn ?? (await db());
  const rows = await d.query<TaskRow>(`select ${TASK_COLUMNS} from tasks where id = $1::uuid and deleted_at is null`, [id]);
  if (!rows[0]) throw notFound();
  return toTask(rows[0]);
}

async function updateOne(d: Db, id: string, setSql: string, params: unknown[]): Promise<Task> {
  if (!isTaskId(id)) throw notFound();
  const rows = await d.query<TaskRow>(
    `update tasks set ${setSql}, updated_at = now() where id = $1::uuid and deleted_at is null returning ${TASK_COLUMNS}`,
    [id, ...params],
  );
  if (!rows[0]) throw notFound();
  return toTask(rows[0]);
}

export async function setStatus(id: string, status: TaskStatus, conn?: Db): Promise<Task> {
  const d = conn ?? (await db());
  return updateOne(
    d,
    id,
    `status = $2::text, done_at = case when $2::text = '${STATUS.done}' then coalesce(done_at, now()) else null end`,
    [status],
  );
}

export async function setDue(id: string, due: string | null, conn?: Db): Promise<Task> {
  const d = conn ?? (await db());
  return updateOne(d, id, "due = $2::date", [due]);
}

export async function setAssignee(id: string, assignee: string | null, conn?: Db): Promise<Task> {
  const d = conn ?? (await db());
  return updateOne(d, id, "assignee = $2::text", [assignee]);
}

export interface TaskInput {
  code: string | null;
  title: string;
  type: TaskType;
  block: string | null;
  assignee: string | null;
  due: string | null;
  description: string;
  status?: TaskStatus;
}

/** Создать задачу. Если код не указан — берём следующий свободный. */
export async function createTask(input: TaskInput, opts: { autoCode?: boolean } = {}, conn?: Db): Promise<Task> {
  const d = conn ?? (await db());
  let code = input.code;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!code && opts.autoCode !== false) {
      const codes = await d.query<{ code: string }>("select code from tasks where deleted_at is null and code is not null");
      code = nextCode(codes.map((c) => c.code));
    }
    try {
      const rows = await d.query<TaskRow>(
        `insert into tasks (code, title, type, block, assignee, due, description, status, done_at)
         values ($1::text, $2::text, $3::text, $4::text, $5::text, $6::date, $7::text, $8::text,
                 case when $8::text = '${STATUS.done}' then now() else null end)
         returning ${TASK_COLUMNS}`,
        [code, input.title, input.type, input.block, input.assignee, input.due, input.description, input.status ?? STATUS.notStarted],
      );
      return toTask(rows[0]);
    } catch (err) {
      // Код заняли одновременно — берём следующий (только для автокода).
      if ((err as { code?: string }).code === "23505" && !input.code && attempt < 2) {
        code = null;
        continue;
      }
      throw err;
    }
  }
  throw new UserFacingError("conflict", "Не получилось подобрать код задачи. Попробуйте ещё раз", 409);
}

export type TaskPatch = Partial<Pick<TaskInput, "code" | "title" | "type" | "block" | "description">>;

export async function updateTask(id: string, patch: TaskPatch, conn?: Db): Promise<Task> {
  const d = conn ?? (await db());
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, cast: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length + 1}::${cast}`);
  };
  if (patch.code !== undefined) add("code", "text", patch.code);
  if (patch.title !== undefined) add("title", "text", patch.title);
  if (patch.type !== undefined) add("type", "text", patch.type);
  if (patch.block !== undefined) add("block", "text", patch.block);
  if (patch.description !== undefined) add("description", "text", patch.description);
  if (sets.length === 0) return getTask(id, d);
  return updateOne(d, id, sets.join(", "), params);
}

/** Удаление мягкое: задача пропадает из дашборда, но остаётся в базе на случай ошибки. */
export async function deleteTask(id: string, conn?: Db): Promise<void> {
  if (!isTaskId(id)) throw notFound();
  const d = conn ?? (await db());
  const rows = await d.query<{ id: string }>(
    "update tasks set deleted_at = now(), updated_at = now() where id = $1::uuid and deleted_at is null returning id::text as id",
    [id],
  );
  if (!rows[0]) throw notFound();
}

/** Блоки: стандартные плюс все, что встречаются в задачах. */
export async function listBlocks(conn?: Db): Promise<string[]> {
  const d = conn ?? (await db());
  const rows = await d.query<{ block: string }>(
    "select distinct block from tasks where deleted_at is null and block is not null and block <> '' order by block",
  );
  const out: string[] = [...DEFAULT_BLOCKS];
  for (const r of rows) if (!out.includes(r.block)) out.push(r.block);
  return out;
}

export async function suggestCode(conn?: Db): Promise<string> {
  const d = conn ?? (await db());
  const codes = await d.query<{ code: string }>("select code from tasks where deleted_at is null and code is not null");
  return nextCode(codes.map((c) => c.code));
}
