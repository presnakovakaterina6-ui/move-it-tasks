import { NextResponse } from "next/server";
import { api } from "@/server/auth";
import { runHealthChecks } from "@/server/health";

export const GET = api(
  "/api/health",
  async () => {
    const checks = await runHealthChecks();
    return NextResponse.json({ ok: checks.every((c) => c.ok), checks });
  },
  { admin: true },
);
