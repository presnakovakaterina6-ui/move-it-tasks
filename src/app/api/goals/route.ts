import { NextResponse } from "next/server";
import { api, readJson } from "@/server/auth";
import { parseGoalInput } from "@/server/goal-input";
import { createGoal, listGoals } from "@/server/metrics";

export const GET = api("/api/goals", async () => NextResponse.json({ goals: await listGoals() }));

export const POST = api(
  "/api/goals",
  async (_person, req) => {
    const goal = await createGoal(parseGoalInput(await readJson<Record<string, unknown>>(req)));
    return NextResponse.json({ goal }, { status: 201 });
  },
  { admin: true },
);
