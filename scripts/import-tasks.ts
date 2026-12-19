/**
 * npm run import-tasks -- путь/к/файлу.csv [--dry-run] [--year 2027]
 * Читает таблицу задач (CSV из Notion или markdown «Задача | Статус | Тип | Блок | Кто | Срок | Комментарий»)
 * и записывает в базу дашборда. Повторный запуск не создаёт дубли: задача с тем же кодом «Т…»
 * (а без кода — с тем же названием) обновляется.
 * То же самое есть в дашборде: «Импорт задач» внизу экрана у Ксении и Кати.
 */
import { readFileSync } from "node:fs";
import { parseTasksText } from "../src/lib/import-parser";
import { team } from "../src/server/config";
import { closeDb, databaseUrl } from "../src/server/db";
import { applyImport, planImport } from "../src/server/import";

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

const ACTION_RU = { create: "+ новая     ", update: "~ обновится ", same: "= без изменений" } as const;

async function main() {
  const { file, dryRun, year } = parseArgs(process.argv.slice(2));
  if (!file) {
    console.error("Укажите файл: npm run import-tasks -- examples/tasks-january-2027.md --dry-run");
    process.exit(1);
  }
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    console.error(`✗ Файл ${file} не найден`);
    process.exit(1);
  }
  if (!databaseUrl()) {
    console.error("✗ DATABASE_URL не задан. Впишите адрес базы в .env (см. .env.example)");
    process.exit(1);
  }

  let names: string[] | undefined;
  try {
    names = team().map((p) => p.name);
  } catch {
    console.log("! TEAM не задан — имена из колонки «Кто» возьмём как есть\n");
  }

  const parsed = parseTasksText(text, { year, team: names });
  console.log(`Формат: ${parsed.format === "csv" ? "CSV" : "markdown"}. Строк задач: ${parsed.rows.length}${dryRun ? "  (пробный режим — в базу ничего не пишется)" : ""}\n`);
  for (const w of parsed.warnings) console.log(`! строка ${w.line}: ${w.reason}`);
  if (parsed.errors.length) {
    console.log("\nНе разобрались (пропущены):");
    for (const e of parsed.errors) console.log(`  строка ${e.line}: ${e.reason}\n    ${e.text}`);
    console.log("");
  }
  if (parsed.rows.length === 0) return;

  const plan = dryRun ? await planImport(parsed.rows) : (await applyImport(parsed.rows, "импорт")).plan;
  for (const p of plan) {
    console.log(`${ACTION_RU[p.action]} ${p.code ? `${p.code} · ` : ""}${p.title}${p.changes.length ? `\n               ${p.changes.join(", ")}` : ""}`);
  }
  const count = (a: string) => plan.filter((p) => p.action === a).length;
  console.log(`\n${dryRun ? "Будет" : "Готово"}: новых ${count("create")}, обновлено ${count("update")}, без изменений ${count("same")}, ошибок ${parsed.errors.length}`);
}

main()
  .catch((err) => {
    console.error("✗", (err as Error).message);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
