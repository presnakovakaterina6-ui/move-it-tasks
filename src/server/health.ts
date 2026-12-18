/**
 * Проверка системы: токен, доступ к трём базам, имена и типы свойств, варианты «Статуса».
 * Каждая проверка — строка с понятным текстом, что поправить в Notion.
 */
import { classifyError } from "@/lib/errors";
import { plural } from "@/lib/format";
import {
  ALL_STATUSES,
  GOALS_PROP,
  GOALS_PROP_TYPES,
  METRICS_PROP,
  METRICS_PROP_TYPES,
  TASK_PROP,
  TASK_PROP_TYPES,
} from "@/lib/mapping";
import { invalidate } from "./cache";
import { dbEnvName, dbId, notionToken, sessionSecret, team, timezone, type DbKey } from "./config";
import { notionCall } from "./notion";
import { loadSchema, type DataSourceSchema } from "./schema";

export interface HealthCheck {
  ok: boolean;
  label: string;
  /** Что поправить, если не ок. */
  hint?: string;
}

const TYPE_RU: Record<string, string> = {
  title: "Название (title)",
  status: "Статус (status)",
  select: "Выбор (select)",
  multi_select: "Множественный выбор (multi-select)",
  people: "Люди (people)",
  date: "Дата (date)",
  rich_text: "Текст (text)",
  number: "Число (number)",
};

const DB_RU: Record<DbKey, string> = {
  tasks: "База задач",
  metrics: "База «Цифры недели»",
  goals: "База «Цели месяца»",
};

function checkProps(
  schema: DataSourceSchema,
  expected: Record<string, readonly string[] | string>,
  names: Record<string, string>,
): HealthCheck[] {
  const out: HealthCheck[] = [];
  for (const key of Object.keys(names)) {
    const name = names[key];
    const want = expected[key];
    const types = Array.isArray(want) ? want : [want as string];
    const p = schema.properties[name];
    if (!p) {
      out.push({ ok: false, label: `Свойство «${name}»`, hint: `Свойство «${name}» не найдено. Проверьте, что оно так и называется` });
    } else if (!types.includes(p.type)) {
      out.push({
        ok: false,
        label: `Свойство «${name}»`,
        hint: `У «${name}» тип ${TYPE_RU[p.type] ?? p.type}, а нужен ${types.map((t) => TYPE_RU[t] ?? t).join(" или ")}`,
      });
    } else {
      out.push({ ok: true, label: `Свойство «${name}» — ${TYPE_RU[p.type] ?? p.type}` });
    }
  }
  return out;
}

export async function runHealthChecks(): Promise<HealthCheck[]> {
  invalidate("schema:");
  const checks: HealthCheck[] = [];

  try {
    const t = team();
    checks.push({ ok: true, label: `Команда (TEAM): ${t.map((p) => p.name).join(", ")}` });
  } catch (err) {
    checks.push({ ok: false, label: "Команда (TEAM)", hint: (err as Error).message });
  }
  try {
    sessionSecret();
    checks.push({ ok: true, label: "SESSION_SECRET задан" });
  } catch (err) {
    checks.push({ ok: false, label: "SESSION_SECRET", hint: (err as Error).message });
  }
  checks.push({ ok: true, label: `Часовой пояс: ${timezone()}` });

  try {
    notionToken();
    const me = await notionCall({ op: "users.me" }, (c) => c.users.me({}));
    checks.push({ ok: true, label: `Токен Notion работает (интеграция «${me.name ?? "без имени"}»)` });
  } catch (err) {
    const e = classifyError(err);
    checks.push({
      ok: false,
      label: "Токен Notion",
      hint:
        e.kind === "unauthorized" || !process.env.NOTION_TOKEN
          ? "Токен не подходит или не задан. Создайте новый в Notion → Settings → Connections → Develop or manage integrations и обновите NOTION_TOKEN"
          : e.message,
    });
    return checks;
  }

  const plans: { key: DbKey; expected: Record<string, readonly string[] | string>; names: Record<string, string> }[] = [
    { key: "tasks", expected: TASK_PROP_TYPES, names: TASK_PROP },
    { key: "metrics", expected: METRICS_PROP_TYPES, names: METRICS_PROP },
    { key: "goals", expected: GOALS_PROP_TYPES, names: GOALS_PROP },
  ];

  for (const plan of plans) {
    let schema: DataSourceSchema;
    try {
      dbId(plan.key);
    } catch (err) {
      checks.push({ ok: false, label: DB_RU[plan.key], hint: `${(err as Error).message}. Скопируйте ссылку на базу в ${dbEnvName(plan.key)}` });
      continue;
    }
    try {
      schema = await loadSchema(plan.key);
      checks.push({ ok: true, label: `${DB_RU[plan.key]} доступна интеграции${schema.title ? ` («${schema.title}»)` : ""}` });
    } catch (err) {
      const e = classifyError(err);
      checks.push({
        ok: false,
        label: DB_RU[plan.key],
        hint:
          e.kind === "no_access"
            ? `Интеграции не дали доступ. В Notion откройте базу → «•••» справа сверху → Connections → добавьте интеграцию. Проверьте и ${dbEnvName(plan.key)}`
            : e.message,
      });
      continue;
    }
    checks.push(...checkProps(schema, plan.expected, plan.names));

    if (plan.key === "tasks") {
      const status = schema.properties[TASK_PROP.status];
      if (status?.type === "status") {
        const have = status.options;
        const missing = ALL_STATUSES.filter((s) => !have.includes(s));
        const extra = have.filter((s) => !(ALL_STATUSES as readonly string[]).includes(s));
        if (missing.length === 0 && extra.length === 0) {
          checks.push({ ok: true, label: `У «Статуса» ровно четыре варианта: ${ALL_STATUSES.join(", ")}` });
        } else {
          const parts: string[] = [];
          if (missing.length) parts.push(`не хватает: ${missing.map((s) => `«${s}»`).join(", ")}`);
          if (extra.length) parts.push(`лишние: ${extra.map((s) => `«${s}»`).join(", ")}`);
          checks.push({
            ok: false,
            label: "Варианты «Статуса»",
            hint: `Нужны ровно четыре варианта: ${ALL_STATUSES.join(", ")}. Сейчас ${parts.join("; ")}`,
          });
        }
      }
      const block = schema.properties[TASK_PROP.block];
      if (block?.type === "select") {
        checks.push({ ok: true, label: `Блоки: ${block.options.join(", ") || "пока нет"}` });
      }
    }
  }
  return checks;
}

/** Проверка при старте сервера — результат в лог. */
export async function logHealthOnStart(): Promise<void> {
  try {
    const checks = await runHealthChecks();
    const bad = checks.filter((c) => !c.ok);
    if (bad.length === 0) console.info(`[health] всё в порядке (${checks.length} ${plural(checks.length, "проверка", "проверки", "проверок")})`);
    else for (const c of bad) console.error(`[health] ${c.label}: ${c.hint}`);
  } catch (err) {
    console.error("[health] проверка не выполнилась", (err as Error).message);
  }
}
