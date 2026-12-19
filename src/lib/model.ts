/**
 * Модель задач. Источник правды — собственная база дашборда (Postgres).
 */

export const STATUS = {
  notStarted: "Не начато",
  review: "Проверить",
  inProgress: "В работе",
  done: "Готово",
} as const;

export type TaskStatus = (typeof STATUS)[keyof typeof STATUS];

export const ALL_STATUSES: readonly TaskStatus[] = [STATUS.notStarted, STATUS.inProgress, STATUS.review, STATUS.done];

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (ALL_STATUSES as readonly string[]).includes(value);
}

export const TASK_TYPE = {
  doIt: "Сделать",
  decide: "Решить",
} as const;

export type TaskType = (typeof TASK_TYPE)[keyof typeof TASK_TYPE];

export function isTaskType(value: unknown): value is TaskType {
  return value === TASK_TYPE.doIt || value === TASK_TYPE.decide;
}

/** Стандартные блоки. Новые появляются сами, когда их пишут в задаче. */
export const DEFAULT_BLOCKS = [
  "Закреп и актуальное",
  "Реклама",
  "Цифры и цели",
  "Сторис",
  "Лента",
  "После пробного",
  "Активация абонементов",
  "Новый ассистент",
  "Без скидок",
  "Цены",
  "Февраль",
] as const;

export interface Task {
  id: string;
  /** «Т06» или null */
  code: string | null;
  title: string;
  status: TaskStatus;
  type: TaskType;
  block: string | null;
  /** имя человека из TEAM */
  assignee: string | null;
  /** «YYYY-MM-DD» */
  due: string | null;
  /** описание: зачем, признак готовности, что на входе, что блокирует */
  description: string;
  /** когда задачу закрыли («Готово»), ISO */
  doneAt: string | null;
  updatedAt: string;
}

export const TITLE_MAX = 300;
export const DESCRIPTION_MAX = 10_000;
export const COMMENT_MAX = 2000;

/* ---------- Код задачи ---------- */

/** Кириллическая «Т» и номер. Латинскую T тоже принимаем при вводе и превращаем в кириллическую. */
export const TASK_CODE_RE = /^(Т\d+)\s*·\s*/;

export function splitCode(fullTitle: string): { code: string | null; title: string } {
  const trimmed = fullTitle.trim();
  const m = TASK_CODE_RE.exec(trimmed);
  if (!m) return { code: null, title: trimmed };
  return { code: m[1], title: trimmed.slice(m[0].length).trim() };
}

/** «t6», «T06», «Т6» → «Т06». Пусто → null. Не код → undefined. */
export function normalizeCode(raw: string | null | undefined): string | null | undefined {
  if (raw == null) return null;
  const v = raw.trim();
  if (!v) return null;
  const m = /^[ТTтt]\s*(\d{1,4})$/.exec(v);
  if (!m) return undefined;
  return `Т${m[1].padStart(2, "0")}`;
}

/** Следующий свободный код: «Т14» после «Т13». */
export function nextCode(existing: readonly (string | null)[]): string {
  let max = 0;
  for (const c of existing) {
    const m = c ? /^Т(\d+)$/.exec(c) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Т${String(max + 1).padStart(2, "0")}`;
}

/** Коды задач после «Блокирует:» в описании. */
export function parseBlockers(text: string): string[] {
  const m = /Блокирует:\s*([^\n.]*)/.exec(text);
  if (!m) return [];
  return Array.from(m[1].matchAll(/Т\d+/g), (x) => x[0]);
}
