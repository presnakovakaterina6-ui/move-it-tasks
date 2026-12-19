import { STATUS, type TaskStatus } from "./model";

export type Role = "admin" | "member";

export const MEMBER_ALLOWED_STATUSES: readonly TaskStatus[] = [STATUS.inProgress, STATUS.review];

export type Permission = { ok: true } | { ok: false; reason: string };

/**
 * Кто может менять статус.
 * member: только свои задачи, только «В работе» и «Проверить», и не трогает закрытые.
 * admin: любой статус у любой задачи.
 */
export function canSetStatus(args: {
  role: Role;
  isOwn: boolean;
  from: TaskStatus | null;
  to: TaskStatus;
}): Permission {
  if (args.role === "admin") return { ok: true };
  if (!args.isOwn) return { ok: false, reason: "Можно отмечать только свои задачи" };
  if (!MEMBER_ALLOWED_STATUSES.includes(args.to)) {
    return { ok: false, reason: "«Готово» ставят Ксения и Катя после проверки" };
  }
  if (args.from === STATUS.done) {
    return { ok: false, reason: "Задача уже закрыта. Вернуть её могут Ксения и Катя" };
  }
  return { ok: true };
}

/** Срок, ответственного, название и описание меняют только admin. */
export function canEditFields(role: Role): Permission {
  if (role === "admin") return { ok: true };
  return { ok: false, reason: "Задачи правят Ксения и Катя: срок, ответственного, название" };
}

/**
 * Вернуть задачу из «Проверить» в работу чужому человеку admin может только с комментарием, почему.
 */
export function requiresReturnComment(args: { role: Role; isOwn: boolean; from: TaskStatus | null; to: TaskStatus }): boolean {
  return args.role === "admin" && !args.isOwn && args.from === STATUS.review && args.to === STATUS.inProgress;
}

export function canEnterMetrics(person: { role: Role; canEnterMetrics?: boolean }): boolean {
  return person.role === "admin" || person.canEnterMetrics === true;
}
