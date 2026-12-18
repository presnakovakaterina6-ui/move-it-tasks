import { STATUS, type Task, type TaskStatus } from "@/lib/mapping";
import type { PublicPerson } from "@/lib/team";

export interface CardAction {
  key: string;
  label: string;
  to: TaskStatus;
  primary?: boolean;
  /** Перед сменой статуса нужно написать комментарий (admin возвращает чужую задачу). */
  needsComment?: boolean;
}

/** Какие кнопки показать на карточке — по роли и статусу. Сервер всё равно проверяет права сам. */
export function cardActions(task: Task, viewer: PublicPerson): CardAction[] {
  const isAdmin = viewer.role === "admin";
  const isOwn = task.assignee === viewer.notionName;
  if (!isAdmin && !isOwn) return [];

  if (task.status === STATUS.done) {
    return isAdmin ? [{ key: "reopen", label: "Вернуть в работу", to: STATUS.inProgress }] : [];
  }
  if (task.status === STATUS.review) {
    if (isAdmin) {
      return [
        { key: "done", label: "Готово", to: STATUS.done, primary: true },
        { key: "return", label: isOwn ? "Вернуть в работу" : "Вернуть", to: STATUS.inProgress, needsComment: !isOwn },
      ];
    }
    return [{ key: "back", label: "Вернуть в работу", to: STATUS.inProgress }];
  }
  const out: CardAction[] = [{ key: "made", label: "Сделано", to: STATUS.review, primary: true }];
  if (task.status !== STATUS.inProgress) out.push({ key: "progress", label: "В работе", to: STATUS.inProgress });
  if (isAdmin) out.push({ key: "done", label: "Готово", to: STATUS.done });
  return out;
}
