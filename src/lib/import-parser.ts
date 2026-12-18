/**
 * Разбор markdown-таблицы задач для импорта в Notion.
 * Колонки: Задача | Статус | Тип | Блок | Кто | Срок | Комментарий
 */
import { isIsoDate, weekdayIndex, WEEKDAYS_SHORT } from "./dates";
import { isTaskStatus, splitCode, TASK_TYPE, type TaskStatus } from "./mapping";

export interface ImportRow {
  line: number;
  fullTitle: string;
  code: string | null;
  status: TaskStatus;
  type: string;
  block: string | null;
  assignee: string | null;
  due: string | null;
  comment: string;
}

export interface ImportProblem {
  line: number;
  text: string;
  reason: string;
}

export interface ImportResult {
  rows: ImportRow[];
  errors: ImportProblem[];
  warnings: ImportProblem[];
}

/** Год по умолчанию для срока без года: декабрь — 2026, январь–ноябрь — 2027. */
export function defaultYearForMonth(month: number): number {
  return month === 12 ? 2026 : 2027;
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  // Экранированная черта «\|» внутри ячейки не делит колонки.
  return s.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
}

function isSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function isEmptyCell(v: string): boolean {
  return v === "" || v === "—" || v === "-" || v === "–";
}

/**
 * «Пн 21.12», «21.12», «21.12.2026», «2026-12-21» → «2026-12-21».
 * Возвращает дату и предупреждение, если день недели не совпал.
 */
export function parseDue(raw: string, year?: number): { date: string | null; error?: string; warning?: string } {
  const v = raw.trim();
  if (isEmptyCell(v)) return { date: null };
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return isIsoDate(v) ? { date: v } : { date: null, error: `Нет такой даты: «${v}»` };
  }
  const m = /^(?:([А-Яа-яЁё]{2})\.?\s+)?(\d{1,2})\.(\d{1,2})(?:\.(\d{2}|\d{4}))?$/.exec(v);
  if (!m) return { date: null, error: `Не понял срок «${v}». Нужен вид «Пн 21.12»` };
  const [, wd, dStr, mStr, yStr] = m;
  const day = Number(dStr);
  const month = Number(mStr);
  let y = year ?? defaultYearForMonth(month);
  if (yStr) y = yStr.length === 2 ? 2000 + Number(yStr) : Number(yStr);
  const iso = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!isIsoDate(iso)) return { date: null, error: `Нет такой даты: «${v}»` };
  if (wd) {
    const expected = WEEKDAYS_SHORT[weekdayIndex(iso)];
    if (wd.toLowerCase() !== expected) {
      return { date: iso, warning: `«${v}»: ${day}.${String(month).padStart(2, "0")}.${y} — это ${expected}, а не ${wd.toLowerCase()}` };
    }
  }
  return { date: iso };
}

export function parseTasksMarkdown(md: string, opts: { year?: number } = {}): ImportResult {
  const rows: ImportRow[] = [];
  const errors: ImportProblem[] = [];
  const warnings: ImportProblem[] = [];
  const lines = md.split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const line = idx + 1;
    const text = rawLine.trim();
    if (!text.startsWith("|")) return;
    const cells = splitRow(text);
    if (isSeparator(cells)) return;
    if (cells[0] === "Задача") return; // заголовок
    if (cells.length < 7) {
      errors.push({ line, text, reason: `Нужно 7 колонок, а здесь ${cells.length}` });
      return;
    }
    const [title, statusRaw, typeRaw, block, who, dueRaw, ...rest] = cells;
    const comment = rest.join(" | ").replace(/<br\s*\/?>/gi, "\n");
    if (isEmptyCell(title)) {
      errors.push({ line, text, reason: "Пустое название задачи" });
      return;
    }
    const status = isEmptyCell(statusRaw) ? "Не начато" : statusRaw;
    if (!isTaskStatus(status)) {
      errors.push({ line, text, reason: `Статус «${statusRaw}» не из списка: Не начато, В работе, Проверить, Готово` });
      return;
    }
    const type = isEmptyCell(typeRaw) ? TASK_TYPE.doIt : typeRaw;
    if (type !== TASK_TYPE.doIt && type !== TASK_TYPE.decide) {
      errors.push({ line, text, reason: `Тип «${typeRaw}» не из списка: Сделать, Решить` });
      return;
    }
    const due = parseDue(dueRaw, opts.year);
    if (due.error) {
      errors.push({ line, text, reason: due.error });
      return;
    }
    if (due.warning) warnings.push({ line, text, reason: due.warning });
    const { code } = splitCode(title);
    rows.push({
      line,
      fullTitle: title,
      code,
      status,
      type,
      block: isEmptyCell(block) ? null : block,
      assignee: isEmptyCell(who) ? null : who,
      due: due.date,
      comment: isEmptyCell(comment) ? "" : comment,
    });
  });
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (!r.code) continue;
    const prev = seen.get(r.code);
    if (prev != null) warnings.push({ line: r.line, text: r.fullTitle, reason: `Код ${r.code} уже был в строке ${prev}; останется последняя` });
    seen.set(r.code, r.line);
  }
  return { rows, errors, warnings };
}
