/**
 * Проверка полей цели месяца из запроса.
 */
import { isIsoDate } from "@/lib/dates";
import { UserFacingError } from "@/lib/errors";
import type { GoalInput } from "./metrics";

function bad(message: string): UserFacingError {
  return new UserFacingError("bad_request", message, 400);
}

function count(v: unknown, label: string): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(/\s/g, "")) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1e9) throw bad(`${label}: нужно целое неотрицательное число`);
  return n;
}

export function parseGoalInput(body: Record<string, unknown>): GoalInput {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) throw bad("Напишите название периода, например «Январь 2027»");
  if (title.length > 120) throw bad("Название длиннее 120 символов");
  const from = typeof body.from === "string" ? body.from : "";
  const to = typeof body.to === "string" ? body.to : "";
  if (!isIsoDate(from) || !isIsoDate(to)) throw bad("Укажите даты начала и конца периода");
  if (to < from) throw bad("Конец периода раньше начала");
  return {
    title,
    from,
    to,
    arrivedGoal: count(body.arrivedGoal, "Пришли на пробное"),
    boughtGoal: count(body.boughtGoal, "Купили абонемент"),
    revenueGoal: count(body.revenueGoal, "Выручка"),
    costCeiling: count(body.costCeiling, "Потолок цены пришедшего"),
  };
}
