import { NextResponse } from "next/server";
import { api, readJson } from "@/server/auth";
import { parseGoalInput } from "@/server/goal-input";
import { deleteGoal, updateGoal } from "@/server/metrics";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = api<Ctx>(
  "/api/goals/[id]",
  async (_person, req, ctx) => {
    const { id } = await ctx.params;
    const goal = await updateGoal(id, parseGoalInput(await readJson<Record<string, unknown>>(req)));
    return NextResponse.json({ goal });
  },
  { admin: true },
);

export const DELETE = api<Ctx>(
  "/api/goals/[id]",
  async (_person, _req, ctx) => {
    const { id } = await ctx.params;
    await deleteGoal(id);
    return NextResponse.json({ ok: true });
  },
  { admin: true },
);
