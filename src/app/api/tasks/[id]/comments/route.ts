import { NextResponse } from "next/server";
import { api, jsonError, readJson } from "@/server/auth";
import { addComment, COMMENT_MAX, listComments } from "@/server/comments";
import { loadTaskFor } from "@/server/task-access";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>("/api/tasks/[id]/comments", async (person, _req, ctx) => {
  const { id } = await ctx.params;
  await loadTaskFor(person, id);
  return NextResponse.json({ comments: await listComments(id) });
});

export const POST = api<Ctx>("/api/tasks/[id]/comments", async (person, req, ctx) => {
  const { id } = await ctx.params;
  const body = await readJson<{ text?: unknown }>(req);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return jsonError("Пустой комментарий", 400);
  if (text.length > COMMENT_MAX) return jsonError(`Комментарий длиннее ${COMMENT_MAX} символов`, 400);
  await loadTaskFor(person, id);
  const comment = await addComment(id, person.name, text);
  return NextResponse.json({ comment }, { status: 201 });
});
