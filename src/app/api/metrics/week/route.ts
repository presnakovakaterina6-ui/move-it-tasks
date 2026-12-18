import { NextResponse } from "next/server";
import { addDays, isIsoDate, mondayOf } from "@/lib/dates";
import { canEnterMetrics } from "@/lib/permissions";
import { api, jsonError, readJson } from "@/server/auth";
import { todayLocal } from "@/server/config";
import { upsertWeek } from "@/server/metrics";

const FIELDS = ["leads", "booked", "arrived", "bought", "revenue", "adSpend", "reach"] as const;

function toCount(v: unknown): number | null | "bad" {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(/\s/g, "")) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1e9) return "bad";
  return n;
}

export const PUT = api("/api/metrics/week", async (person, req) => {
  if (!canEnterMetrics(person)) return jsonError("Цифры вносят Люба, Ксения и Катя", 403);
  const body = await readJson<Record<string, unknown>>(req);
  const weekStart = typeof body.weekStart === "string" ? body.weekStart : "";
  if (!isIsoDate(weekStart) || mondayOf(weekStart) !== weekStart) return jsonError("Неделя должна начинаться с понедельника", 400);
  const lastWeek = addDays(mondayOf(todayLocal()), -7);
  if (person.role !== "admin" && weekStart !== lastWeek) return jsonError("Вносить можно цифры только за прошлую неделю", 403);
  if (weekStart > mondayOf(todayLocal())) return jsonError("Эта неделя ещё не наступила", 400);

  const values = {} as Record<(typeof FIELDS)[number], number | null>;
  for (const f of FIELDS) {
    const v = toCount(body[f]);
    if (v === "bad") return jsonError("Нужны целые неотрицательные числа", 400);
    values[f] = v;
  }
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 2000) : "";
  const week = await upsertWeek({ weekStart, ...values, comment }, person.name);
  return NextResponse.json({ week });
});
