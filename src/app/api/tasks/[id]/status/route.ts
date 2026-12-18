import { NextResponse } from "next/server";
import { isTaskStatus } from "@/lib/mapping";
import { canSetStatus, requiresReturnComment } from "@/lib/permissions";
import { api, jsonError, readJson } from "@/server/auth";
import { addComment, COMMENT_MAX } from "@/server/comments";
import { setStatus } from "@/server/tasks";
import { isOwnTask, loadTaskFor } from "@/server/task-access";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = api<Ctx>("/api/tasks/[id]/status", async (person, req, ctx) => {
  const { id } = await ctx.params;
  const body = await readJson<{ status?: unknown; comment?: unknown }>(req);
  if (!isTaskStatus(body.status)) return jsonError("Такого статуса нет", 400);
  const comment = typeof body.comment === "string" ? body.comment.trim() : "";
  if (comment.length > COMMENT_MAX) return jsonError(`Комментарий длиннее ${COMMENT_MAX} символов`, 400);

  const task = await loadTaskFor(person, id);
  const args = { role: person.role, isOwn: isOwnTask(person, task), from: task.status, to: body.status };
  const perm = canSetStatus(args);
  if (!perm.ok) return jsonError(perm.reason, 403);
  if (requiresReturnComment(args) && !comment) return jsonError("Напиши, почему возвращаешь задачу", 400);

  if (comment) await addComment(id, person.name, comment);
  const updated = task.status === body.status ? task : await setStatus(id, body.status);
  return NextResponse.json({ task: updated });
});
