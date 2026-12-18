import { NextResponse } from "next/server";
import { api, jsonError } from "@/server/auth";
import { listTasks } from "@/server/tasks";

export const GET = api("/api/tasks", async (person, req) => {
  const scope = new URL(req.url).searchParams.get("scope") ?? "mine";
  if (scope === "all") {
    if (person.role !== "admin") return jsonError("Все задачи видят только Ксения и Катя", 403);
    return NextResponse.json({ tasks: await listTasks() });
  }
  return NextResponse.json({ tasks: await listTasks(person.notionName) });
});
