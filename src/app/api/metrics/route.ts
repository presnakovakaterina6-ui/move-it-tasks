import { NextResponse } from "next/server";
import { isIsoDate } from "@/lib/dates";
import { api } from "@/server/auth";
import { listWeeks } from "@/server/metrics";

export const GET = api("/api/metrics", async (_person, req) => {
  const params = new URL(req.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  let weeks = await listWeeks();
  if (from && isIsoDate(from)) weeks = weeks.filter((w) => w.weekStart >= from);
  if (to && isIsoDate(to)) weeks = weeks.filter((w) => w.weekStart <= to);
  return NextResponse.json({ weeks });
});
