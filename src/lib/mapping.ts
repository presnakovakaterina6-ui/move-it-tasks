/**
 * Маппинг свойств Notion → модель приложения.
 * Если в Notion переименовали поле — правка нужна только здесь.
 */
import { DEFAULT_TZ, notionDateToLocal } from "./dates";

/** База задач. */
export const TASK_PROP = {
  title: "Задача",
  status: "Статус",
  type: "Тип",
  block: "Блок",
  assignee: "Кто",
  due: "Срок",
  comment: "Комментарий",
} as const;

export const STATUS = {
  notStarted: "Не начато",
  review: "Проверить",
  inProgress: "В работе",
  done: "Готово",
} as const;

export type TaskStatus = (typeof STATUS)[keyof typeof STATUS];

export const ALL_STATUSES: readonly TaskStatus[] = [
  STATUS.notStarted,
  STATUS.inProgress,
  STATUS.review,
  STATUS.done,
];

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (ALL_STATUSES as readonly string[]).includes(value);
}

export const TASK_TYPE = {
  doIt: "Сделать",
  decide: "Решить",
} as const;

/** Ожидаемые типы свойств базы задач (для /health). */
export const TASK_PROP_TYPES: Record<keyof typeof TASK_PROP, readonly string[]> = {
  title: ["title"],
  status: ["status"],
  type: ["select"],
  block: ["select"],
  assignee: ["select", "multi_select", "people"],
  due: ["date"],
  comment: ["rich_text"],
};

/** База «Цифры недели». */
export const METRICS_PROP = {
  week: "Неделя",
  start: "Начало",
  leads: "Заявки в Direct",
  booked: "Записи на пробное",
  arrived: "Пришли на пробное",
  bought: "Купили абонемент",
  revenue: "Выручка с новых, ₾",
  adSpend: "Расход на рекламу, ₾",
  reach: "Охваты",
  enteredBy: "Кто внёс",
  comment: "Комментарий",
} as const;

export const METRICS_PROP_TYPES: Record<keyof typeof METRICS_PROP, string> = {
  week: "title",
  start: "date",
  leads: "number",
  booked: "number",
  arrived: "number",
  bought: "number",
  revenue: "number",
  adSpend: "number",
  reach: "number",
  enteredBy: "rich_text",
  comment: "rich_text",
};

/** База «Цели месяца». */
export const GOALS_PROP = {
  period: "Период",
  from: "С",
  to: "По",
  arrivedGoal: "Пришли на пробное, цель",
  boughtGoal: "Купили абонемент, цель",
  revenueGoal: "Выручка с новых, цель ₾",
  costCeiling: "Потолок цены пришедшего, ₾",
} as const;

export const GOALS_PROP_TYPES: Record<keyof typeof GOALS_PROP, string> = {
  period: "title",
  from: "date",
  to: "date",
  arrivedGoal: "number",
  boughtGoal: "number",
  revenueGoal: "number",
  costCeiling: "number",
};

export type AssigneeKind = "select" | "multi_select" | "people";

export interface Task {
  id: string;
  url: string;
  /** «Т06» или null */
  code: string | null;
  /** Название без кода */
  title: string;
  /** Название как в Notion */
  fullTitle: string;
  status: TaskStatus | null;
  /** Значение статуса как в Notion, даже если оно не из списка */
  statusRaw: string | null;
  type: string | null;
  block: string | null;
  assignee: string | null;
  /** id пользователя Notion, если «Кто» — свойство people */
  assigneeId: string | null;
  /** «YYYY-MM-DD» в поясе студии */
  due: string | null;
  comment: string;
  lastEdited: string;
}

/* ---------- Минимальные типы значений свойств Notion ---------- */

export interface RichTextLike {
  plain_text?: string;
}

export type PropertyValueLike =
  | { type: "title"; title: RichTextLike[] }
  | { type: "rich_text"; rich_text: RichTextLike[] }
  | { type: "status"; status: { name: string } | null }
  | { type: "select"; select: { name: string } | null }
  | { type: "multi_select"; multi_select: { name: string }[] }
  | { type: "people"; people: { id: string; name?: string | null; object?: string }[] }
  | { type: "date"; date: { start: string; end?: string | null } | null }
  | { type: "number"; number: number | null }
  | { type: string; [key: string]: unknown };

export interface PageLike {
  id: string;
  url?: string;
  last_edited_time?: string;
  properties: Record<string, PropertyValueLike>;
}

/* ---------- Чтение значений ---------- */

export function richTextToPlain(rt: RichTextLike[] | null | undefined): string {
  if (!rt) return "";
  return rt.map((r) => r.plain_text ?? "").join("");
}

function prop(page: PageLike, name: string): PropertyValueLike | undefined {
  return page.properties[name];
}

export function readText(page: PageLike, name: string): string {
  const p = prop(page, name);
  if (!p) return "";
  if (p.type === "title") return richTextToPlain((p as { title: RichTextLike[] }).title);
  if (p.type === "rich_text") return richTextToPlain((p as { rich_text: RichTextLike[] }).rich_text);
  return "";
}

export function readSelectName(page: PageLike, name: string): string | null {
  const p = prop(page, name);
  if (!p) return null;
  if (p.type === "select") return (p as { select: { name: string } | null }).select?.name ?? null;
  if (p.type === "status") return (p as { status: { name: string } | null }).status?.name ?? null;
  if (p.type === "multi_select") return (p as { multi_select: { name: string }[] }).multi_select[0]?.name ?? null;
  return null;
}

export function readNumber(page: PageLike, name: string): number | null {
  const p = prop(page, name);
  if (!p || p.type !== "number") return null;
  const n = (p as { number: number | null }).number;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export function readDate(page: PageLike, name: string, tz: string = DEFAULT_TZ): string | null {
  const p = prop(page, name);
  if (!p || p.type !== "date") return null;
  return notionDateToLocal((p as { date: { start: string } | null }).date?.start, tz);
}

/** «Кто» — select, multi_select или people. Возвращает имя и (для people) id. */
export function readAssignee(page: PageLike, name: string = TASK_PROP.assignee): { name: string | null; id: string | null } {
  const p = prop(page, name);
  if (!p) return { name: null, id: null };
  switch (p.type) {
    case "select": {
      const v = (p as { select: { name: string } | null }).select;
      return { name: v?.name ?? null, id: null };
    }
    case "multi_select": {
      const v = (p as { multi_select: { name: string }[] }).multi_select;
      return { name: v[0]?.name ?? null, id: null };
    }
    case "people": {
      const v = (p as { people: { id: string; name?: string | null }[] }).people;
      const first = v[0];
      return { name: first?.name ?? null, id: first?.id ?? null };
    }
    default:
      return { name: null, id: null };
  }
}

/* ---------- Код задачи ---------- */

/** Кириллическая «Т» и номер: «Т06 · Название». */
export const TASK_CODE_RE = /^(Т\d+)\s*·\s*/;

export function splitCode(fullTitle: string): { code: string | null; title: string } {
  const trimmed = fullTitle.trim();
  const m = TASK_CODE_RE.exec(trimmed);
  if (!m) return { code: null, title: trimmed };
  return { code: m[1], title: trimmed.slice(m[0].length).trim() };
}

/** Коды задач после «Блокирует:» в комментарии. */
export function parseBlockers(comment: string): string[] {
  const m = /Блокирует:\s*([^\n.]*)/.exec(comment);
  if (!m) return [];
  return Array.from(m[1].matchAll(/Т\d+/g), (x) => x[0]);
}

export function pageToTask(page: PageLike, tz: string = DEFAULT_TZ): Task {
  const fullTitle = readText(page, TASK_PROP.title);
  const { code, title } = splitCode(fullTitle);
  const statusRaw = readSelectName(page, TASK_PROP.status);
  const assignee = readAssignee(page, TASK_PROP.assignee);
  return {
    id: page.id,
    url: page.url ?? "",
    code,
    title: title || "Без названия",
    fullTitle,
    status: isTaskStatus(statusRaw) ? statusRaw : null,
    statusRaw,
    type: readSelectName(page, TASK_PROP.type),
    block: readSelectName(page, TASK_PROP.block),
    assignee: assignee.name,
    assigneeId: assignee.id,
    due: readDate(page, TASK_PROP.due, tz),
    comment: readText(page, TASK_PROP.comment),
    lastEdited: page.last_edited_time ?? "",
  };
}

/* ---------- Запись значений ---------- */

export function statusValue(status: TaskStatus) {
  return { status: { name: status } };
}

export function dateValue(iso: string | null) {
  return { date: iso ? { start: iso } : null };
}

export function assigneeValue(kind: AssigneeKind, name: string, userId: string | null) {
  switch (kind) {
    case "select":
      return { select: { name } };
    case "multi_select":
      return { multi_select: [{ name }] };
    case "people":
      if (!userId) throw new Error(`Не найден пользователь Notion с именем «${name}»`);
      return { people: [{ id: userId }] };
  }
}

/** Делит текст на куски ≤ 2000 символов — лимит Notion на один text-объект. */
export function toRichText(text: string): { type: "text"; text: { content: string } }[] {
  const chunks: { type: "text"; text: { content: string } }[] = [];
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 2000) {
    chunks.push({ type: "text", text: { content: chars.slice(i, i + 2000).join("") } });
  }
  if (chunks.length === 0) chunks.push({ type: "text", text: { content: "" } });
  return chunks;
}

/* ---------- Комментарии от дашборда ---------- */

/**
 * Комментарий от дашборда пишется от имени интеграции как «Люба: текст».
 * Разбираем префикс только для известных имён команды, чтобы «Готово: …» не стало автором.
 */
export function parseCommentAuthor(text: string, knownNames: readonly string[]): { author: string; body: string } | null {
  const m = /^([^:\n]{1,40}):\s?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const name = m[1].trim();
  if (!knownNames.includes(name)) return null;
  return { author: name, body: m[2] };
}

export function formatDashboardComment(author: string, body: string): string {
  return `${author}: ${body}`;
}
