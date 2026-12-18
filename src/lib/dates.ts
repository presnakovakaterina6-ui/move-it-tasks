/**
 * Даты в приложении — строки «YYYY-MM-DD» в поясе студии (по умолчанию Asia/Tbilisi).
 * Все «сегодня», «завтра», «просрочено» считаются от такой строки, а не от пояса сервера.
 */

export const DEFAULT_TZ = "Asia/Tbilisi";

export const WEEKDAYS_SHORT = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Календарная дата момента времени в заданном поясе. */
export function zonedDate(instant: Date, tz: string = DEFAULT_TZ): string {
  const parts = dateFormatter(tz).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Сегодня в поясе студии. */
export function today(tz: string = DEFAULT_TZ, now: Date = new Date()): string {
  return zonedDate(now, tz);
}

/**
 * Дата из Notion: либо «2026-12-24» (без времени), либо «2026-12-24T10:00:00.000+04:00».
 * Возвращает календарную дату в поясе студии.
 */
export function notionDateToLocal(start: string | null | undefined, tz: string = DEFAULT_TZ): string | null {
  if (!start) return null;
  if (ISO_DATE.test(start)) return start;
  const dt = new Date(start);
  if (Number.isNaN(dt.getTime())) return null;
  return zonedDate(dt, tz);
}

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const dt = toUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return fromUtc(dt);
}

/** a − b в днях. */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / 86_400_000);
}

/** 0 — понедельник, 6 — воскресенье. */
export function weekdayIndex(iso: string): number {
  return (toUtc(iso).getUTCDay() + 6) % 7;
}

export function mondayOf(iso: string): string {
  return addDays(iso, -weekdayIndex(iso));
}

export function sundayOf(iso: string): string {
  return addDays(mondayOf(iso), 6);
}

function dm(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

/** «24.12» */
export function formatDM(iso: string): string {
  return dm(iso);
}

/** «чт 24.12» */
export function formatDayShort(iso: string): string {
  return `${WEEKDAYS_SHORT[weekdayIndex(iso)]} ${dm(iso)}`;
}

/** «24.12.2026» */
export function formatDMY(iso: string): string {
  const [y] = iso.split("-");
  return `${dm(iso)}.${y}`;
}

/** Диапазон недели без года: «11–17.01» или «28.12–03.01». */
export function formatWeekShort(monday: string): string {
  const sunday = addDays(monday, 6);
  const [, m1, d1] = monday.split("-");
  const [, m2, d2] = sunday.split("-");
  if (m1 === m2) return `${d1}–${d2}.${m2}`;
  return `${d1}.${m1}–${d2}.${m2}`;
}

/** Название недели для базы «Цифры недели»: «11–17.01.2027». */
export function formatWeekTitle(monday: string): string {
  const sunday = addDays(monday, 6);
  const [y1, m1, d1] = monday.split("-");
  const [y2, m2, d2] = sunday.split("-");
  if (y1 !== y2) return `${d1}.${m1}.${y1}–${d2}.${m2}.${y2}`;
  if (m1 !== m2) return `${d1}.${m1}–${d2}.${m2}.${y2}`;
  return `${d1}–${d2}.${m2}.${y2}`;
}

/** Все понедельники недель, которые пересекаются с периодом [from, to]. */
export function weekStartsInRange(from: string, to: string): string[] {
  const result: string[] = [];
  if (from > to) return result;
  for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) result.push(m);
  return result;
}
