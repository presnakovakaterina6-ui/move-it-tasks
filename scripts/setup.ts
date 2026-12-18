/**
 * npm run setup
 * Создаёт в Notion базы «Цифры недели» и «Цели месяца» под страницей NOTION_PARENT_PAGE_ID (если их ещё нет),
 * заполняет цель января 2027 и печатает id баз для .env.
 */
import { isFullBlock, isFullPage } from "@notionhq/client";
import { GOALS_PROP, METRICS_PROP } from "../src/lib/mapping";
import { normalizeNotionId } from "../src/server/config";
import { collectAll, notionCall } from "../src/server/notion";
import { resolveDataSourceId } from "../src/server/schema";

const METRICS_TITLE = "Цифры недели";
const GOALS_TITLE = "Цели месяца";

const number = { number: { format: "number" } };
const text = { rich_text: {} };
const date = { date: {} };

const METRICS_SCHEMA = {
  [METRICS_PROP.week]: { title: {} },
  [METRICS_PROP.start]: date,
  [METRICS_PROP.leads]: number,
  [METRICS_PROP.booked]: number,
  [METRICS_PROP.arrived]: number,
  [METRICS_PROP.bought]: number,
  [METRICS_PROP.revenue]: number,
  [METRICS_PROP.adSpend]: number,
  [METRICS_PROP.reach]: number,
  [METRICS_PROP.enteredBy]: text,
  [METRICS_PROP.comment]: text,
};

const GOALS_SCHEMA = {
  [GOALS_PROP.period]: { title: {} },
  [GOALS_PROP.from]: date,
  [GOALS_PROP.to]: date,
  [GOALS_PROP.arrivedGoal]: number,
  [GOALS_PROP.boughtGoal]: number,
  [GOALS_PROP.revenueGoal]: number,
  [GOALS_PROP.costCeiling]: number,
};

const JANUARY = {
  title: "Январь 2027 (11–31.01)",
  from: "2027-01-11",
  to: "2027-01-31",
  arrived: 40,
  bought: 10,
  revenue: 3000,
  ceiling: 75,
};

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

/** Базы, которые уже лежат на родительской странице: название → id. */
async function childDatabases(parentId: string): Promise<Map<string, string>> {
  const blocks = await collectAll({ op: "blocks.children.list", id: parentId }, (c, cursor) =>
    c.blocks.children.list({ block_id: parentId, start_cursor: cursor, page_size: 100 }),
  );
  const out = new Map<string, string>();
  for (const b of blocks) {
    if (isFullBlock(b) && b.type === "child_database") out.set(b.child_database.title, b.id);
  }
  return out;
}

async function existingFromEnv(envName: string): Promise<string | null> {
  const id = normalizeNotionId(process.env[envName]);
  if (!id) return null;
  try {
    await resolveDataSourceId(id);
    return id;
  } catch {
    console.warn(`  ${envName} задан, но база недоступна интеграции — создам или найду заново.`);
    return null;
  }
}

async function ensureDatabase(title: string, envName: string, properties: Record<string, unknown>, parentId: string, existing: Map<string, string>) {
  const fromEnv = await existingFromEnv(envName);
  if (fromEnv) {
    console.log(`✓ «${title}» уже есть (${envName})`);
    return fromEnv;
  }
  const found = existing.get(title);
  if (found) {
    console.log(`✓ «${title}» уже есть на странице`);
    return found;
  }
  const db = await notionCall({ op: "databases.create", id: parentId }, (c) =>
    c.databases.create({
      parent: { type: "page_id", page_id: parentId },
      title: [{ type: "text", text: { content: title } }],
      initial_data_source: { properties: properties as never },
    }),
  );
  console.log(`+ создана база «${title}»`);
  return db.id;
}

async function ensureJanuaryGoal(goalsDbId: string) {
  const dsId = await resolveDataSourceId(goalsDbId);
  const found = await notionCall({ op: "goals.find", id: dsId }, (c) =>
    c.dataSources.query({
      data_source_id: dsId,
      filter: { property: GOALS_PROP.from, date: { equals: JANUARY.from } } as never,
      page_size: 5,
    }),
  );
  if (found.results.some(isFullPage)) {
    console.log("✓ цель января 2027 уже заполнена");
    return;
  }
  await notionCall({ op: "goals.create", id: dsId }, (c) =>
    c.pages.create({
      parent: { data_source_id: dsId },
      properties: {
        [GOALS_PROP.period]: { title: [{ type: "text", text: { content: JANUARY.title } }] },
        [GOALS_PROP.from]: { date: { start: JANUARY.from } },
        [GOALS_PROP.to]: { date: { start: JANUARY.to } },
        [GOALS_PROP.arrivedGoal]: { number: JANUARY.arrived },
        [GOALS_PROP.boughtGoal]: { number: JANUARY.bought },
        [GOALS_PROP.revenueGoal]: { number: JANUARY.revenue },
        [GOALS_PROP.costCeiling]: { number: JANUARY.ceiling },
      } as never,
    }),
  );
  console.log("+ цель января 2027: пришли 40, купили 10, выручка 3000 ₾, потолок цены пришедшего 75 ₾");
}

async function main() {
  if (!process.env.NOTION_TOKEN) fail("NOTION_TOKEN не задан. Заполните .env по .env.example");
  const parentId = normalizeNotionId(process.env.NOTION_PARENT_PAGE_ID);
  if (!parentId) fail("NOTION_PARENT_PAGE_ID не задан. Вставьте в .env ссылку на страницу Notion, где создать базы, и дайте интеграции доступ к ней");

  console.log("Проверяю доступ к странице…");
  let existing: Map<string, string>;
  try {
    existing = await childDatabases(parentId);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "unauthorized") fail("Токен Notion не подходит. Скопируйте его заново в NOTION_TOKEN");
    if (code === "object_not_found" || code === "restricted_resource") {
      fail("Интеграция не видит страницу. В Notion откройте страницу → «•••» → Connections → добавьте интеграцию");
    }
    throw err;
  }

  const metricsId = await ensureDatabase(METRICS_TITLE, "NOTION_METRICS_DB_ID", METRICS_SCHEMA, parentId, existing);
  const goalsId = await ensureDatabase(GOALS_TITLE, "NOTION_GOALS_DB_ID", GOALS_SCHEMA, parentId, existing);
  await ensureJanuaryGoal(goalsId);

  console.log("\nДобавьте в .env (и в Vercel → Settings → Environment Variables):\n");
  console.log(`NOTION_METRICS_DB_ID=${metricsId}`);
  console.log(`NOTION_GOALS_DB_ID=${goalsId}`);
  console.log("");
}

main().catch((err) => {
  console.error("\n✗ Не получилось:", (err as Error).message);
  process.exit(1);
});
