/**
 * Импорт задач из таблицы. Повторный импорт того же файла не создаёт дубли:
 * задача с тем же кодом «Т…» (а без кода — с тем же названием) обновляется.
 */
import { formatDMY } from "@/lib/dates";
import type { ImportRow } from "@/lib/import-parser";
import type { Task } from "@/lib/model";
import { addComment } from "./comments";
import { db, type Db } from "./db";
import { createTask, listAllTasks, setAssignee, setDue, setStatus, updateTask } from "./tasks";

export type ImportAction = "create" | "update" | "same";

export interface ImportPlanItem {
  line: number;
  action: ImportAction;
  code: string | null;
  title: string;
  /** что поменяется у существующей задачи */
  changes: string[];
  taskId: string | null;
}

function titleKey(t: string): string {
  return t.trim().replace(/\s+/g, " ").toLowerCase();
}

function diff(row: ImportRow, t: Task): string[] {
  const out: string[] = [];
  if (row.title !== t.title) out.push("название");
  if (row.status !== t.status) out.push(`статус ${t.status} → ${row.status}`);
  if (row.type !== t.type) out.push(`тип → ${row.type}`);
  if ((row.block ?? null) !== t.block) out.push(`блок → ${row.block ?? "без блока"}`);
  if ((row.assignee ?? null) !== t.assignee) out.push(`кто → ${row.assignee ?? "никто"}`);
  if ((row.due ?? null) !== t.due) out.push(`срок → ${row.due ? formatDMY(row.due) : "без срока"}`);
  if (row.description !== t.description) out.push("описание");
  return out;
}

/** План импорта: что создастся, что обновится, что уже совпадает. В базу ничего не пишет. */
export async function planImport(rows: readonly ImportRow[], conn?: Db): Promise<ImportPlanItem[]> {
  const d = conn ?? (await db());
  const tasks = await listAllTasks(d);
  const byCode = new Map(tasks.filter((t) => t.code).map((t) => [t.code as string, t]));
  const byTitle = new Map(tasks.map((t) => [titleKey(t.title), t]));
  // Последняя строка с тем же кодом побеждает.
  const last = new Map<string, ImportRow>();
  for (const r of rows) last.set(r.code ?? `title:${titleKey(r.title)}`, r);

  const plan: ImportPlanItem[] = [];
  for (const row of last.values()) {
    const existing = (row.code && byCode.get(row.code)) || (!row.code ? byTitle.get(titleKey(row.title)) : undefined);
    if (!existing) {
      plan.push({ line: row.line, action: "create", code: row.code, title: row.title, changes: [], taskId: null });
      continue;
    }
    const changes = diff(row, existing);
    plan.push({
      line: row.line,
      action: changes.length ? "update" : "same",
      code: row.code,
      title: row.title,
      changes,
      taskId: existing.id,
    });
  }
  return plan.sort((a, b) => a.line - b.line);
}

export interface ImportSummary {
  created: number;
  updated: number;
  same: number;
  plan: ImportPlanItem[];
}

export async function applyImport(rows: readonly ImportRow[], author: string, conn?: Db): Promise<ImportSummary> {
  const d = conn ?? (await db());
  const plan = await planImport(rows, d);
  const byLine = new Map(rows.map((r) => [r.line, r]));
  let created = 0;
  let updated = 0;
  let same = 0;
  for (const item of plan) {
    const row = byLine.get(item.line)!;
    if (item.action === "create") {
      // Задачи без кода получают код только при создании в дашборде; при импорте оставляем как в файле.
      const t = await createTask(
        {
          code: row.code,
          title: row.title,
          type: row.type,
          block: row.block,
          assignee: row.assignee,
          due: row.due,
          description: row.description,
          status: row.status,
        },
        { autoCode: false },
        d,
      );
      await addComment(t.id, author, "задача импортирована", d);
      created++;
    } else if (item.action === "update" && item.taskId) {
      const id = item.taskId;
      await updateTask(id, { title: row.title, type: row.type, block: row.block, description: row.description }, d);
      await setDue(id, row.due, d);
      await setAssignee(id, row.assignee, d);
      await setStatus(id, row.status, d);
      await addComment(id, author, `импорт обновил: ${item.changes.join(", ")}`, d);
      updated++;
    } else {
      same++;
    }
  }
  return { created, updated, same, plan };
}
