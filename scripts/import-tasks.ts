/**
 * npm run import-tasks -- путь/к/файлу.md [--dry-run] [--year 2027]
 * Читает markdown-таблицу «Задача | Статус | Тип | Блок | Кто | Срок | Комментарий» и создаёт страницы в базе задач.
 * Идемпотентно: задача с тем же кодом «Т…» (или, если кода нет, с тем же названием) обновляется, а не дублируется.
 */
import { readFileSync } from "node:fs";
import { isFullPage, type PageObjectResponse } from "@notionhq/client";
import { formatDayShort } from "../src/lib/dates";
import { parseTasksMarkdown, type ImportRow } from "../src/lib/import-parser";
import { assigneeValue, pageToTask, TASK_PROP, toRichText, type PageLike, type Task } from "../src/lib/mapping";
import { timezone } from "../src/server/config";
import { collectAll, notionCall } from "../src/server/notion";
import { assigneeKind, loadSchema } from "../src/server/schema";

function parseArgs(argv: string[]) {
  let file: string | null = null;
  let dryRun = false;
  let year: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") dryRun = true;
    else if (a === "--year") year = Number(argv[++i]);
    else if (a.startsWith("--year=")) year = Number(a.slice(7));
    else if (!a.startsWith("--")) file = a;
  }
  if (year != null && (!Number.isInteger(year) || year < 2000 || year > 2100)) {
    console.error("✗ --year должен быть годом, например --year 2027");
    process.exit(1);
  }
  return { file, dryRun, year };
}

function describe(row: ImportRow): string {
  const due = row.due ? formatDayShort(row.due) : "без срока";
  return `${row.fullTitle}  ·  ${row.status} · ${row.type} · ${row.block ?? "без блока"} · ${row.assignee ?? "никто"} · ${due}`;
}

async function main() {
  const { file, dryRun, year } = parseArgs(process.argv.slice(2));
  if (!file) {
    console.error("Укажите файл: npm run import-tasks -- examples/tasks-january-2027.md --dry-run");
    process.exit(1);
  }
  let md: string;
  try {
    md = readFileSync(file, "utf8");
  } catch {
    console.error(`✗ Файл ${file} не найден`);
    process.exit(1);
  }

  const parsed = parseTasksMarkdown(md, { year });
  console.log(`Строк задач: ${parsed.rows.length}${dryRun ? "  (пробный режим — в Notion ничего не пишется)" : ""}\n`);
  for (const w of parsed.warnings) console.log(`! строка ${w.line}: ${w.reason}`);
  if (parsed.errors.length) {
    console.log("\nНе разобрались (пропущены):");
    for (const e of parsed.errors) console.log(`  строка ${e.line}: ${e.reason}\n    ${e.text}`);
    console.log("");
  }
  if (parsed.rows.length === 0) return;

  const schema = await loadSchema("tasks");
  const kind = assigneeKind(schema);
  const statusOptions = schema.properties[TASK_PROP.status]?.options ?? [];

  // Все задачи базы, включая закрытые — чтобы не создавать дубли.
  const pages = await collectAll({ op: "tasks.query.all", id: schema.dataSourceId }, (c, cursor) =>
    c.dataSources.query({ data_source_id: schema.dataSourceId, start_cursor: cursor, page_size: 100 }),
  );
  const tasks: Task[] = pages.filter(isFullPage).map((p: PageObjectResponse) => pageToTask(p as unknown as PageLike, timezone()));
  const byCode = new Map(tasks.filter((t) => t.code).map((t) => [t.code as string, t]));
  const byTitle = new Map(tasks.map((t) => [t.fullTitle.trim(), t]));
  const userIds = new Map(tasks.filter((t) => t.assignee && t.assigneeId).map((t) => [t.assignee as string, t.assigneeId as string]));

  let created = 0;
  let updated = 0;
  let failed = 0;

  for (const row of parsed.rows) {
    const existing = (row.code && byCode.get(row.code)) || byTitle.get(row.fullTitle.trim());
    const verb = existing ? "обновить" : "создать";
    if (!statusOptions.includes(row.status)) {
      console.log(`✗ ${row.fullTitle}: в Notion нет статуса «${row.status}». Задача пропущена`);
      failed++;
      continue;
    }
    if (row.assignee && kind === "people" && !userIds.has(row.assignee)) {
      console.log(`✗ ${row.fullTitle}: «Кто» — люди Notion, а пользователя «${row.assignee}» в базе ещё не встречали. Назначьте его в Notion вручную`);
      failed++;
      continue;
    }
    if (dryRun) {
      console.log(`${verb}: ${describe(row)}`);
      continue;
    }
    const properties: Record<string, unknown> = {
      [TASK_PROP.title]: { title: toRichText(row.fullTitle) },
      [TASK_PROP.status]: { status: { name: row.status } },
      [TASK_PROP.type]: { select: { name: row.type } },
      [TASK_PROP.block]: { select: row.block ? { name: row.block } : null },
      [TASK_PROP.due]: { date: row.due ? { start: row.due } : null },
      [TASK_PROP.comment]: { rich_text: row.comment ? toRichText(row.comment) : [] },
    };
    if (row.assignee) properties[TASK_PROP.assignee] = assigneeValue(kind, row.assignee, userIds.get(row.assignee) ?? null);
    try {
      if (existing) {
        await notionCall({ op: "import.update", id: existing.id }, (c) => c.pages.update({ page_id: existing.id, properties: properties as never }));
        updated++;
      } else {
        await notionCall({ op: "import.create", id: schema.dataSourceId }, (c) =>
          c.pages.create({ parent: { data_source_id: schema.dataSourceId }, properties: properties as never }),
        );
        created++;
      }
      console.log(`✓ ${verb === "создать" ? "создана" : "обновлена"}: ${describe(row)}`);
    } catch (err) {
      failed++;
      console.log(`✗ ${row.fullTitle}: ${(err as Error).message}`);
    }
  }

  if (dryRun) {
    console.log("\nЭто был пробный запуск. Чтобы записать в Notion, запустите ту же команду без --dry-run.");
  } else {
    console.log(`\nГотово: создано ${created}, обновлено ${updated}, с ошибкой ${failed}, не разобрано строк ${parsed.errors.length}.`);
  }
}

main().catch((err) => {
  const code = (err as { code?: string }).code;
  if (code === "unauthorized") console.error("\n✗ Токен Notion не подходит. Проверьте NOTION_TOKEN в .env");
  else if (code === "object_not_found" || code === "restricted_resource") {
    console.error("\n✗ Интеграция не видит базу задач. В Notion: база → «•••» → Connections → добавьте интеграцию. Проверьте NOTION_TASKS_DB_ID");
  } else console.error("\n✗ Не получилось:", (err as Error).message);
  process.exit(1);
});
