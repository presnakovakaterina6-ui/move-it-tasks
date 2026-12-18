import { NextResponse } from "next/server";
import { isIsoDate, formatDM } from "@/lib/dates";
import { canEditFields } from "@/lib/permissions";
import { api, jsonError, readJson } from "@/server/auth";
import { addComment } from "@/server/comments";
import { team } from "@/server/config";
import { getTask, setAssignee, setDue } from "@/server/tasks";
import { loadTaskFor } from "@/server/task-access";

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
  const body = await readJson<{ due?: unknown; assignee?: unknown }>(req);
  const before = await getTask(id);
  let task = before;
  const notes: string[] = [];

  if (body.due !== undefined) {
    const due = body.due === null || body.due === "" ? null : body.due;
    if (due !== null && (typeof due !== "string" || !isIsoDate(due))) return jsonError("Не понял дату срока", 400);
    if (due !== before.due) {
      task = await setDue(id, due);
      notes.push(`срок ${before.due ? formatDM(before.due) : "без срока"} → ${due ? formatDM(due) : "без срока"}`);
    }
  }
  if (body.assignee !== undefined) {
    if (typeof body.assignee !== "string") return jsonError("Не понял, кого назначить", 400);
    const target = team().find((p) => p.notionName === body.assignee);
    if (!target) return jsonError("Такого человека нет в команде", 400);
    if (target.notionName !== before.assignee) {
      task = await setAssignee(id, target.notionName);
      notes.push(`ответственный ${before.assignee ?? "никто"} → ${target.notionName}`);
    }
  }
  // История изменений — комментарием в Notion: «Ксения: срок 24.12 → 28.12».
  for (const note of notes) await addComment(id, person.name, note);
  return NextResponse.json({ task });
});
