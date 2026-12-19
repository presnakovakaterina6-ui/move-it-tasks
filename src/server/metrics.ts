/**
 * «Цифры недели» и «Цели месяца».
 */
import { formatWeekTitle } from "@/lib/dates";
import { UserFacingError } from "@/lib/errors";
import type { Goal, WeekMetrics } from "@/lib/metrics";
import { db, type Db } from "./db";

interface WeekRow {
  week_start: string;
  leads: number | null;
  booked: number | null;
  arrived: number | null;
  bought: number | null;
  revenue: number | null;
  ad_spend: number | null;
  reach: number | null;
  entered_by: string;
  comment: string;
}

const WEEK_COLUMNS =
  "to_char(week_start, 'YYYY-MM-DD') as week_start, leads, booked, arrived, bought, revenue, ad_spend, reach, entered_by, comment";

function toWeek(r: WeekRow): WeekMetrics {
  return {
    id: r.week_start,
    weekStart: r.week_start,
    title: formatWeekTitle(r.week_start),
    leads: r.leads,
    booked: r.booked,
    arrived: r.arrived,
    bought: r.bought,
    revenue: r.revenue,
    adSpend: r.ad_spend,
    reach: r.reach,
    enteredBy: r.entered_by,
    comment: r.comment,
  };
}

export async function listWeeks(conn?: Db): Promise<WeekMetrics[]> {
  const d = conn ?? (await db());
  const rows = await d.query<WeekRow>(`select ${WEEK_COLUMNS} from metric_weeks order by week_start`);
  return rows.map(toWeek);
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
export async function upsertWeek(input: WeekInput, enteredBy: string, conn?: Db): Promise<WeekMetrics> {
  const d = conn ?? (await db());
  const rows = await d.query<WeekRow>(
    `insert into metric_weeks (week_start, leads, booked, arrived, bought, revenue, ad_spend, reach, entered_by, comment)
     values ($1::date, $2::int, $3::int, $4::int, $5::int, $6::int, $7::int, $8::int, $9::text, $10::text)
     on conflict (week_start) do update set
       leads = excluded.leads, booked = excluded.booked, arrived = excluded.arrived, bought = excluded.bought,
       revenue = excluded.revenue, ad_spend = excluded.ad_spend, reach = excluded.reach,
       entered_by = excluded.entered_by, comment = excluded.comment, updated_at = now()
     returning ${WEEK_COLUMNS}`,
    [input.weekStart, input.leads, input.booked, input.arrived, input.bought, input.revenue, input.adSpend, input.reach, enteredBy, input.comment],
  );
  return toWeek(rows[0]);
}

interface GoalRow {
  id: string;
  title: string;
  date_from: string;
  date_to: string;
  arrived_goal: number | null;
  bought_goal: number | null;
  revenue_goal: number | null;
  cost_ceiling: number | null;
}

const GOAL_COLUMNS = `id::text as id, title, to_char(date_from, 'YYYY-MM-DD') as date_from, to_char(date_to, 'YYYY-MM-DD') as date_to,
  arrived_goal, bought_goal, revenue_goal, cost_ceiling`;

function toGoal(r: GoalRow): Goal {
  return {
    id: r.id,
    title: r.title,
    from: r.date_from,
    to: r.date_to,
    arrivedGoal: r.arrived_goal,
    boughtGoal: r.bought_goal,
    revenueGoal: r.revenue_goal,
    costCeiling: r.cost_ceiling,
  };
}

export async function listGoals(conn?: Db): Promise<Goal[]> {
  const d = conn ?? (await db());
  const rows = await d.query<GoalRow>(`select ${GOAL_COLUMNS} from goals order by date_from`);
  return rows.map(toGoal);
}

export type GoalInput = Omit<Goal, "id">;

export async function createGoal(g: GoalInput, conn?: Db): Promise<Goal> {
  const d = conn ?? (await db());
  const rows = await d.query<GoalRow>(
    `insert into goals (title, date_from, date_to, arrived_goal, bought_goal, revenue_goal, cost_ceiling)
     values ($1::text, $2::date, $3::date, $4::int, $5::int, $6::int, $7::int) returning ${GOAL_COLUMNS}`,
    [g.title, g.from, g.to, g.arrivedGoal, g.boughtGoal, g.revenueGoal, g.costCeiling],
  );
  return toGoal(rows[0]);
}

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function updateGoal(id: string, g: GoalInput, conn?: Db): Promise<Goal> {
  if (!UUID_RE.test(id)) throw new UserFacingError("not_found", "Такой цели нет", 404);
  const d = conn ?? (await db());
  const rows = await d.query<GoalRow>(
    `update goals set title = $2::text, date_from = $3::date, date_to = $4::date, arrived_goal = $5::int,
       bought_goal = $6::int, revenue_goal = $7::int, cost_ceiling = $8::int
     where id = $1::uuid returning ${GOAL_COLUMNS}`,
    [id, g.title, g.from, g.to, g.arrivedGoal, g.boughtGoal, g.revenueGoal, g.costCeiling],
  );
  if (!rows[0]) throw new UserFacingError("not_found", "Такой цели нет", 404);
  return toGoal(rows[0]);
}

export async function deleteGoal(id: string, conn?: Db): Promise<void> {
  if (!UUID_RE.test(id)) throw new UserFacingError("not_found", "Такой цели нет", 404);
  const d = conn ?? (await db());
  await d.query("delete from goals where id = $1::uuid", [id]);
}
