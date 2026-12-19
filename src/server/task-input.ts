/**
 * Проверка полей задачи из запроса. Ошибки — понятным текстом.
 */
import { isIsoDate } from "@/lib/dates";
import { UserFacingError } from "@/lib/errors";
import {
  DESCRIPTION_MAX,
  isTaskStatus,
  isTaskType,
  normalizeCode,
  TASK_TYPE,
  TITLE_MAX,
  type TaskStatus,
  type TaskType,
} from "@/lib/model";
import { team } from "./config";
import type { TaskInput, TaskPatch } from "./tasks";

function bad(message: string): UserFacingError {
  return new UserFacingError("bad_request", message, 400);
}

export function parseTitle(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) throw bad("Напишите название задачи");
  const t = v.trim().replace(/\s+/g, " ");
  if (t.length > TITLE_MAX) throw bad(`Название длиннее ${TITLE_MAX} символов`);
  return t;
}

export function parseCode(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== "string") throw bad("Не понял код задачи");
  const c = normalizeCode(v);
  if (c === undefined) throw bad("Код задачи — буква Т и номер, например Т14");
  return c;
}

export function parseType(v: unknown): TaskType {
  if (v == null || v === "") return TASK_TYPE.doIt;
  if (!isTaskType(v)) throw bad("Тип — «Сделать» или «Решить»");
  return v;
}

export function parseBlock(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== "string") throw bad("Не понял блок");
  const b = v.trim().replace(/\s+/g, " ");
  if (b.length > 80) throw bad("Название блока длиннее 80 символов");
  return b || null;
}

export function parseDescription(v: unknown): string {
  if (v == null) return "";
  if (typeof v !== "string") throw bad("Не понял описание");
  const d = v.replace(/\r\n/g, "\n").trim();
  if (d.length > DESCRIPTION_MAX) throw bad(`Описание длиннее ${DESCRIPTION_MAX} символов`);
  return d;
}

export function parseDue(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || !isIsoDate(v)) throw bad("Не понял дату срока");
  return v;
}

/** Ответственный — имя из TEAM; пусто — без ответственного. */
export function parseAssignee(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v !== "string") throw bad("Не понял, кого назначить");
  const p = team().find((x) => x.name === v);
  if (!p) throw bad("Такого человека нет в команде");
  return p.name;
}

export function parseStatus(v: unknown): TaskStatus | undefined {
  if (v == null || v === "") return undefined;
  if (!isTaskStatus(v)) throw bad("Такого статуса нет");
  return v;
}

export function parseTaskInput(body: Record<string, unknown>): TaskInput {
  return {
    code: parseCode(body.code),
    title: parseTitle(body.title),
    type: parseType(body.type),
    block: parseBlock(body.block),
    assignee: parseAssignee(body.assignee),
    due: parseDue(body.due),
    description: parseDescription(body.description),
    status: parseStatus(body.status),
  };
}

export function parseTaskPatch(body: Record<string, unknown>): TaskPatch {
  const patch: TaskPatch = {};
  if (body.code !== undefined) patch.code = parseCode(body.code);
  if (body.title !== undefined) patch.title = parseTitle(body.title);
  if (body.type !== undefined) patch.type = parseType(body.type);
  if (body.block !== undefined) patch.block = parseBlock(body.block);
  if (body.description !== undefined) patch.description = parseDescription(body.description);
  return patch;
}
