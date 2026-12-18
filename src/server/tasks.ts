/**
 * Задачи: чтение и запись в базу задач Notion.
 */
import { isFullPage, type PageObjectResponse } from "@notionhq/client";
import { addDays } from "@/lib/dates";
import { UserFacingError } from "@/lib/errors";
import {
  assigneeValue,
  dateValue,
  pageToTask,
  STATUS,
  statusValue,
  TASK_PROP,
  type PageLike,
  type Task,
  type TaskStatus,
} from "@/lib/mapping";
import { cached, invalidate } from "./cache";
import { timezone, todayLocal } from "./config";
import { collectAll, notionCall, sameId } from "./notion";
import { assigneeKind, loadSchema } from "./schema";

type Filter = Record<string, unknown>;

function toTask(page: PageObjectResponse): Task {
  return pageToTask(page as unknown as PageLike, timezone());
}

/**
 * Все задачи (assignee не задан) или задачи одного человека.
 * Закрытые задачи берём только изменённые за последние 7 дней — для блока «Готово за 7 дней».
 */
export async function listTasks(assignee?: string): Promise<Task[]> {
  return cached(`tasks:${assignee ?? "*"}`, async () => {
    const schema = await loadSchema("tasks");
    const kind = assigneeKind(schema);
    const since = addDays(todayLocal(), -7);
    const filters: Filter[] = [
      {
        or: [
          { property: TASK_PROP.status, status: { does_not_equal: STATUS.done } },
          { timestamp: "last_edited_time", last_edited_time: { on_or_after: since } },
        ],
      },
    ];
    if (assignee && kind === "select") filters.push({ property: TASK_PROP.assignee, select: { equals: assignee } });
    if (assignee && kind === "multi_select") filters.push({ property: TASK_PROP.assignee, multi_select: { contains: assignee } });
    const pages = await collectAll({ op: "tasks.query", id: schema.dataSourceId }, (c, cursor) =>
      c.dataSources.query({
        data_source_id: schema.dataSourceId,
        filter: { and: filters } as never,
        start_cursor: cursor,
        page_size: 100,
      }),
    );
    const tasks = pages.filter(isFullPage).map(toTask);
    // Для people фильтр по имени пользователя Notion делаем в коде.
    return assignee ? tasks.filter((t) => t.assignee === assignee) : tasks;
  });
}

/** Одна задача. Проверяет, что страница — из базы задач (а не любая страница рабочего пространства). */
export async function getTask(id: string): Promise<Task> {
  const schema = await loadSchema("tasks");
  let page;
  try {
    page = await notionCall({ op: "pages.retrieve", id }, (c) => c.pages.retrieve({ page_id: id }));
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "object_not_found" || code === "validation_error") {
      throw new UserFacingError("not_found", "Задачу удалили или переместили в Notion", 404);
    }
    throw err;
  }
  if (!isFullPage(page) || page.in_trash) {
    throw new UserFacingError("not_found", "Задачу удалили или переместили в Notion", 404);
  }
  const parent = page.parent as { type: string; data_source_id?: string; database_id?: string };
  if (!sameId(parent.data_source_id, schema.dataSourceId)) {
    throw new UserFacingError("not_found", "Такой задачи нет в базе задач", 404);
  }
  return toTask(page);
}

async function updateProperties(id: string, properties: Record<string, unknown>, op: string): Promise<Task> {
  const page = await notionCall({ op, id }, (c) => c.pages.update({ page_id: id, properties: properties as never }));
  invalidate("tasks:");
  if (!isFullPage(page)) return getTask(id);
  return toTask(page);
}

export async function setStatus(id: string, status: TaskStatus): Promise<Task> {
  const schema = await loadSchema("tasks");
  const options = schema.properties[TASK_PROP.status]?.options ?? [];
  if (!options.includes(status)) {
    throw new UserFacingError("validation", `В Notion нет статуса «${status}». Попросите Ксению проверить базу`, 422);
  }
  try {
    return await updateProperties(id, { [TASK_PROP.status]: statusValue(status) }, "pages.update.status");
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e.code === "validation_error" && typeof e.message === "string" && e.message.includes(status)) {
      throw new UserFacingError("validation", `В Notion нет статуса «${status}». Попросите Ксению проверить базу`, 422);
    }
    throw err;
  }
}

export async function setDue(id: string, due: string | null): Promise<Task> {
  return updateProperties(id, { [TASK_PROP.due]: dateValue(due) }, "pages.update.due");
}

/** Найти id пользователя Notion по имени — для «Кто» типа people. */
async function findNotionUserId(name: string): Promise<string | null> {
  const known = (await listTasks()).find((t) => t.assignee === name && t.assigneeId);
  if (known?.assigneeId) return known.assigneeId;
  try {
    const users = await collectAll({ op: "users.list" }, (c, cursor) => c.users.list({ start_cursor: cursor, page_size: 100 }));
    const u = users.find((x) => x.type === "person" && "name" in x && x.name === name);
    return u?.id ?? null;
  } catch {
    return null;
  }
}

export async function setAssignee(id: string, name: string): Promise<Task> {
  const schema = await loadSchema("tasks");
  const kind = assigneeKind(schema);
  const userId = kind === "people" ? await findNotionUserId(name) : null;
  if (kind === "people" && !userId) {
    throw new UserFacingError("validation", `В Notion не нашли пользователя «${name}». Проверьте имя в TEAM (notionName)`, 422);
  }
  return updateProperties(id, { [TASK_PROP.assignee]: assigneeValue(kind, name, userId) }, "pages.update.assignee");
}
