/**
 * Базы «Цифры недели» и «Цели месяца».
 */
import { isFullPage, type PageObjectResponse } from "@notionhq/client";
import { formatWeekTitle } from "@/lib/dates";
import { GOALS_PROP, METRICS_PROP, readDate, readNumber, readText, toRichText, type PageLike } from "@/lib/mapping";
import type { Goal, WeekMetrics } from "@/lib/metrics";
import { cached, invalidate } from "./cache";
import { timezone } from "./config";
import { collectAll, notionCall } from "./notion";
import { loadSchema } from "./schema";

function pageToWeek(page: PageObjectResponse): WeekMetrics | null {
  const p = page as unknown as PageLike;
  const tz = timezone();
  const weekStart = readDate(p, METRICS_PROP.start, tz);
  if (!weekStart) return null;
  return {
    id: page.id,
    weekStart,
    title: readText(p, METRICS_PROP.week),
    leads: readNumber(p, METRICS_PROP.leads),
    booked: readNumber(p, METRICS_PROP.booked),
    arrived: readNumber(p, METRICS_PROP.arrived),
    bought: readNumber(p, METRICS_PROP.bought),
    revenue: readNumber(p, METRICS_PROP.revenue),
    adSpend: readNumber(p, METRICS_PROP.adSpend),
    reach: readNumber(p, METRICS_PROP.reach),
    enteredBy: readText(p, METRICS_PROP.enteredBy),
    comment: readText(p, METRICS_PROP.comment),
  };
}

function pageToGoal(page: PageObjectResponse): Goal | null {
  const p = page as unknown as PageLike;
  const tz = timezone();
  const from = readDate(p, GOALS_PROP.from, tz);
  const to = readDate(p, GOALS_PROP.to, tz);
  if (!from || !to) return null;
  return {
    id: page.id,
    title: readText(p, GOALS_PROP.period),
    from,
    to,
    arrivedGoal: readNumber(p, GOALS_PROP.arrivedGoal),
    boughtGoal: readNumber(p, GOALS_PROP.boughtGoal),
    revenueGoal: readNumber(p, GOALS_PROP.revenueGoal),
    costCeiling: readNumber(p, GOALS_PROP.costCeiling),
  };
}

/** Все недели (их немного — одна строка в неделю), отсортированы по началу. */
export async function listWeeks(): Promise<WeekMetrics[]> {
  return cached("metrics:weeks", async () => {
    const schema = await loadSchema("metrics");
    const pages = await collectAll({ op: "metrics.query", id: schema.dataSourceId }, (c, cursor) =>
      c.dataSources.query({ data_source_id: schema.dataSourceId, start_cursor: cursor, page_size: 100 }),
    );
    const weeks = pages
      .filter(isFullPage)
      .map(pageToWeek)
      .filter((w): w is WeekMetrics => w != null)
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    // Если по ошибке две строки на одну неделю — берём последнюю.
    const byStart = new Map<string, WeekMetrics>();
    for (const w of weeks) byStart.set(w.weekStart, w);
    return [...byStart.values()];
  });
}

export async function listGoals(): Promise<Goal[]> {
  return cached("metrics:goals", async () => {
    const schema = await loadSchema("goals");
    const pages = await collectAll({ op: "goals.query", id: schema.dataSourceId }, (c, cursor) =>
      c.dataSources.query({ data_source_id: schema.dataSourceId, start_cursor: cursor, page_size: 100 }),
    );
    return pages
      .filter(isFullPage)
      .map(pageToGoal)
      .filter((g): g is Goal => g != null)
      .sort((a, b) => a.from.localeCompare(b.from));
  });
}

export interface WeekInput {
  weekStart: string;
  leads: number | null;
  booked: number | null;
  arrived: number | null;
  bought: number | null;
  revenue: number | null;
  adSpend: number | null;
  reach: number | null;
  comment: string;
}

/** Создать или обновить строку недели. */
export async function upsertWeek(input: WeekInput, enteredBy: string): Promise<WeekMetrics> {
  const schema = await loadSchema("metrics");
  const existing = await notionCall({ op: "metrics.find", id: schema.dataSourceId }, (c) =>
    c.dataSources.query({
      data_source_id: schema.dataSourceId,
      filter: { property: METRICS_PROP.start, date: { equals: input.weekStart } } as never,
      page_size: 10,
    }),
  );
  const num = (n: number | null) => ({ number: n });
  const properties = {
    [METRICS_PROP.week]: { title: toRichText(formatWeekTitle(input.weekStart)) },
    [METRICS_PROP.start]: { date: { start: input.weekStart } },
    [METRICS_PROP.leads]: num(input.leads),
    [METRICS_PROP.booked]: num(input.booked),
    [METRICS_PROP.arrived]: num(input.arrived),
    [METRICS_PROP.bought]: num(input.bought),
    [METRICS_PROP.revenue]: num(input.revenue),
    [METRICS_PROP.adSpend]: num(input.adSpend),
    [METRICS_PROP.reach]: num(input.reach),
    [METRICS_PROP.enteredBy]: { rich_text: toRichText(enteredBy) },
    [METRICS_PROP.comment]: { rich_text: input.comment ? toRichText(input.comment) : [] },
  };
  const found = existing.results.find(isFullPage);
  const page = found
    ? await notionCall({ op: "metrics.update", id: found.id }, (c) => c.pages.update({ page_id: found.id, properties: properties as never }))
    : await notionCall({ op: "metrics.create", id: schema.dataSourceId }, (c) =>
        c.pages.create({ parent: { data_source_id: schema.dataSourceId }, properties: properties as never }),
      );
  invalidate("metrics:");
  const week = isFullPage(page) ? pageToWeek(page) : null;
  if (!week) throw new Error("Notion не вернул сохранённую строку");
  return week;
}
