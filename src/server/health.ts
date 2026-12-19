/**
 * Проверка системы: база данных, таблицы, команда, секрет сессии.
 * Каждая проверка — строка с понятным текстом, что поправить.
 */
import { classifyError } from "@/lib/errors";
import { plural } from "@/lib/format";
import { sessionSecret, team, timezone } from "./config";
import { databaseUrl, db } from "./db";

export interface HealthCheck {
  ok: boolean;
  label: string;
  /** Что поправить, если не ок. */
  hint?: string;
}

export async function runHealthChecks(): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = [];

  let names: string[] = [];
  try {
    const t = team();
    names = t.map((p) => p.name);
    checks.push({ ok: true, label: `Команда (TEAM): ${names.join(", ")}` });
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

  if (!databaseUrl()) {
    checks.push({
      ok: false,
      label: "База данных",
      hint: "DATABASE_URL не задан. В Vercel: проект → Storage → Create Database → Postgres (Neon) → Connect, затем Redeploy",
    });
    return checks;
  }

  try {
    const d = await db();
    const [counts] = await d.query<{ tasks: number; open: number; comments: number; weeks: number; goals: number }>(
      `select
         (select count(*)::int from tasks where deleted_at is null) as tasks,
         (select count(*)::int from tasks where deleted_at is null and status <> 'Готово') as open,
         (select count(*)::int from task_comments) as comments,
         (select count(*)::int from metric_weeks) as weeks,
         (select count(*)::int from goals) as goals`,
    );
    checks.push({ ok: true, label: "База данных отвечает, таблицы на месте" });
    checks.push({
      ok: true,
      label: `Задач: ${counts.tasks} (открытых ${counts.open}), комментариев: ${counts.comments}, недель с цифрами: ${counts.weeks}, целей: ${counts.goals}`,
    });
    if (counts.tasks === 0) {
      checks.push({ ok: true, label: "Задач пока нет — добавьте их кнопкой «+ Задача» или через «Импорт задач»" });
    }

    if (names.length > 0) {
      const strangers = await d.query<{ assignee: string; n: number }>(
        `select assignee, count(*)::int as n from tasks
         where deleted_at is null and status <> 'Готово' and assignee is not null and not (assignee = any($1::text[]))
         group by assignee order by assignee`,
        [names],
      );
      if (strangers.length === 0) {
        checks.push({ ok: true, label: "У всех открытых задач ответственный из команды" });
      } else {
        for (const s of strangers) {
          checks.push({
            ok: false,
            label: `«${s.assignee}» нет в команде`,
            hint: `На «${s.assignee}» ${s.n} ${plural(s.n, "открытая задача", "открытые задачи", "открытых задач")}. Переназначьте их или добавьте человека в TEAM`,
          });
        }
      }
    }
  } catch (err) {
    const e = classifyError(err);
    checks.push({
      ok: false,
      label: "База данных",
      hint:
        e.kind === "unavailable"
          ? "База не отвечает. Проверьте в Vercel → Storage, что база включена, и что DATABASE_URL — от неё"
          : `Не получилось открыть базу: ${(err as Error).message?.slice(0, 200)}`,
    });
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
