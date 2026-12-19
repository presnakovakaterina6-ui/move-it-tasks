import { NextResponse } from "next/server";
import { formatDM } from "@/lib/dates";
import { canEditFields } from "@/lib/permissions";
import { api, jsonError, readJson } from "@/server/auth";
import { addComment } from "@/server/comments";
import { deleteTask, getTask, setAssignee, setDue, updateTask } from "@/server/tasks";
import { loadTaskFor } from "@/server/task-access";
import { parseAssignee, parseDue, parseTaskPatch } from "@/server/task-input";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>("/api/tasks/[id]", async (person, _req, ctx) => {
  const { id } = await ctx.params;
  const task = await loadTaskFor(person, id);
  return NextResponse.json({ task });
});

export const PATCH = api<Ctx>("/api/tasks/[id]", async (person, req, ctx) => {
  const { id } = await ctx.params;
  const perm = canEditFields(person.role);
  if (!perm.ok) return jsonError(perm.reason, 403);
  const body = await readJson<Record<string, unknown>>(req);
  const before = await getTask(id);
  let task = before;
  const notes: string[] = [];

  if (body.due !== undefined) {
    const due = parseDue(body.due);
    if (due !== before.due) {
      task = await setDue(id, due);
      notes.push(`срок ${before.due ? formatDM(before.due) : "без срока"} → ${due ? formatDM(due) : "без срока"}`);
    }
  }
  if (body.assignee !== undefined) {
    const assignee = parseAssignee(body.assignee);
    if (assignee !== before.assignee) {
      task = await setAssignee(id, assignee);
      notes.push(`ответственный ${before.assignee ?? "никто"} → ${assignee ?? "никто"}`);
    }
  }
  const patch = parseTaskPatch(body);
  if (Object.keys(patch).length > 0) {
    task = await updateTask(id, patch);
    if (patch.title !== undefined && patch.title !== before.title) notes.push(`название «${before.title}» → «${patch.title}»`);
  }
  // История изменений — комментарием: «Ксения: срок 24.12 → 28.12».
  for (const note of notes) await addComment(id, person.name, note);
  return NextResponse.json({ task });
});

export const DELETE = api<Ctx>(
  "/api/tasks/[id]",
  async (_person, _req, ctx) => {
    const { id } = await ctx.params;
    await deleteTask(id);
    return NextResponse.json({ ok: true });
  },
  { admin: true },
);
