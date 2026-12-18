import { NextResponse } from "next/server";
import { api } from "@/server/auth";
import { listGoals } from "@/server/metrics";

export const GET = api("/api/goals", async () => NextResponse.json({ goals: await listGoals() }));
