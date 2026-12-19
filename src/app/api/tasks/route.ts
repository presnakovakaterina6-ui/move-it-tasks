import { NextResponse } from "next/server";
import { api, jsonError, readJson } from "@/server/auth";
import { addComment } from "@/server/comments";
import { createTask, listTasks } from "@/server/tasks";
import { parseTaskInput } from "@/server/task-input";

export const GET = api("/api/tasks", async (person, req) => {
  const scope = new URL(req.url).searchParams.get("scope") ?? "mine";
  if (scope === "all") {
    if (person.role !== "admin") return jsonError("Все задачи видят только Ксения и Катя", 403);
    return NextResponse.json({ tasks: await listTasks() });
  }
  return NextResponse.json({ tasks: await listTasks(person.name) });
});

export const POST = api(
  "/api/tasks",
  async (person, req) => {
    const input = parseTaskInput(await readJson<Record<string, unknown>>(req));
    const task = await createTask(input);
    await addComment(task.id, person.name, "задача создана");
    return NextResponse.json({ task }, { status: 201 });
  },
  { admin: true },
);
