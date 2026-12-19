/**
 * Разбор списка задач для импорта: markdown-таблица или CSV (в том числе выгрузка базы из Notion).
 * Колонки узнаются по заголовкам: Задача/Name, Статус/Status, Тип, Блок, Кто/Assignee, Срок/Due, Комментарий/Описание.
 * Чистые функции — без базы.
 */
import { isIsoDate, weekdayIndex, WEEKDAYS_SHORT } from "./dates";
import { splitCode, STATUS, TASK_TYPE, type TaskStatus, type TaskType } from "./model";

export interface ImportRow {
  line: number;
  /** название как в файле, с кодом */
  fullTitle: string;
  code: string | null;
  /** название без кода */
  title: string;
  status: TaskStatus;
  type: TaskType;
  block: string | null;
  assignee: string | null;
  due: string | null;
  description: string;
}

export interface ImportProblem {
  line: number;
  text: string;
  reason: string;
}

export interface ImportResult {
  format: "markdown" | "csv";
  rows: ImportRow[];
  errors: ImportProblem[];
  warnings: ImportProblem[];
}

export interface ImportOptions {
  /** год для сроков без года */
  year?: number;
  /** имена из TEAM: «Люба Иванова» из Notion станет «Люба» */
  team?: readonly string[];
}

/** Год по умолчанию для срока без года: декабрь — 2026, январь–ноябрь — 2027. */
export function defaultYearForMonth(month: number): number {
  return month === 12 ? 2026 : 2027;
}

function isEmptyCell(v: string): boolean {
  const t = v.trim();
  return t === "" || t === "—" || t === "-" || t === "–";
}

/* ---------- Колонки ---------- */

export type ColumnKey = "title" | "status" | "type" | "block" | "assignee" | "due" | "description";

const HEADER_ALIASES: Record<ColumnKey, string[]> = {
  title: ["задача", "задачи", "название", "name", "title", "task"],
  status: ["статус", "status", "состояние"],
  type: ["тип", "type", "вид"],
  block: ["блок", "block", "проект", "project", "раздел"],
  assignee: ["кто", "ответственный", "ответственная", "исполнитель", "assignee", "assign", "owner", "person"],
  due: ["срок", "дедлайн", "дата", "due", "due date", "deadline", "date"],
  description: ["комментарий", "комментарии", "описание", "comment", "comments", "description", "notes", "заметки"],
};

function normHeader(h: string): string {
  return h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

/** Номера колонок по заголовкам. null — если колонку с задачей не нашли. */
export function mapHeaders(cells: readonly string[]): Partial<Record<ColumnKey, number>> | null {
  const out: Partial<Record<ColumnKey, number>> = {};
  cells.forEach((cell, i) => {
    const h = normHeader(cell);
    for (const key of Object.keys(HEADER_ALIASES) as ColumnKey[]) {
      if (out[key] == null && HEADER_ALIASES[key].includes(h)) {
        out[key] = i;
        return;
      }
    }
  });
  return out.title != null ? out : null;
}

const POSITIONAL: Record<ColumnKey, number> = { title: 0, status: 1, type: 2, block: 3, assignee: 4, due: 5, description: 6 };

/* ---------- Значения ---------- */

const STATUS_ALIASES: Record<string, TaskStatus> = {
  "не начато": STATUS.notStarted,
  "не начата": STATUS.notStarted,
  "нужно сделать": STATUS.notStarted,
  "not started": STATUS.notStarted,
  "to do": STATUS.notStarted,
  todo: STATUS.notStarted,
  "в работе": STATUS.inProgress,
  "in progress": STATUS.inProgress,
  doing: STATUS.inProgress,
  проверить: STATUS.review,
  "на проверке": STATUS.review,
  review: STATUS.review,
  "in review": STATUS.review,
  готово: STATUS.done,
  сделано: STATUS.done,
  done: STATUS.done,
  complete: STATUS.done,
  completed: STATUS.done,
};

export function parseStatus(raw: string): TaskStatus | null {
  if (isEmptyCell(raw)) return STATUS.notStarted;
  return STATUS_ALIASES[raw.trim().toLowerCase().replace(/ё/g, "е")] ?? null;
}

export function parseType(raw: string): TaskType | null {
  if (isEmptyCell(raw)) return TASK_TYPE.doIt;
  const v = raw.trim().toLowerCase();
  if (v === "сделать" || v === "do") return TASK_TYPE.doIt;
  if (v === "решить" || v === "decide" || v === "решение") return TASK_TYPE.decide;
  return null;
}

/** «Люба Иванова» → «Люба», если в команде есть Люба. Несколько людей через запятую — берём первого. */
export function matchPerson(raw: string, team: readonly string[] | undefined): { name: string | null; warning?: string } {
  if (isEmptyCell(raw)) return { name: null };
  const first = raw.split(/[,;]/)[0].replace(/^@/, "").trim();
  if (!team || team.length === 0) return { name: first };
  const lower = first.toLowerCase();
  const exact = team.find((n) => n.toLowerCase() === lower);
  if (exact) return { name: exact };
  const word = lower.split(/\s+/)[0];
  const byWord = team.find((n) => n.toLowerCase() === word || n.toLowerCase().split(/\s+/)[0] === word);
  if (byWord) return { name: byWord };
  return { name: null, warning: `«${first}» нет в команде — задача будет без ответственного` };
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
  январь: 1, января: 1, янв: 1, февраль: 2, февраля: 2, фев: 2, март: 3, марта: 3, мар: 3, апрель: 4, апреля: 4, апр: 4,
  май: 5, мая: 5, июнь: 6, июня: 6, июн: 6, июль: 7, июля: 7, июл: 7, август: 8, августа: 8, авг: 8,
  сентябрь: 9, сентября: 9, сен: 9, сент: 9, октябрь: 10, октября: 10, окт: 10, ноябрь: 11, ноября: 11, ноя: 11,
  декабрь: 12, декабря: 12, дек: 12,
};

function ymd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Срок из таблицы или из выгрузки Notion:
 * «Пн 21.12», «21.12», «21.12.2026», «2026-12-21», «2026/12/21», «December 21, 2026», «21 декабря 2026 г.».
 * Диапазон «A → B» — берём конец. Время после даты отбрасываем.
 */
export function parseDue(raw: string, year?: number): { date: string | null; error?: string; warning?: string } {
  let v = raw.trim().replace(/^@/, "");
  if (isEmptyCell(v)) return { date: null };
  if (v.includes("→")) v = v.split("→").pop()!.trim();
  const original = raw.trim();
  const bad = { date: null, error: `Не понял срок «${original}». Подходит «Пн 21.12», «21.12.2026» или «2026-12-21»` };

  // ISO и «2026/12/21», в том числе с временем.
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(v);
  if (m) {
    const iso = ymd(Number(m[1]), Number(m[2]), Number(m[3]));
    return isIsoDate(iso) ? { date: iso } : { date: null, error: `Нет такой даты: «${original}»` };
  }

  // «Пн 21.12», «21.12», «21.12.2026», «21.12.26»
  m = /^(?:([А-Яа-яЁё]{2})\.?,?\s+)?(\d{1,2})\.(\d{1,2})(?:\.(\d{2}|\d{4}))?(?:\s+\d{1,2}:\d{2}.*)?$/.exec(v);
  if (m) {
    const [, wd, dStr, mStr, yStr] = m;
    const day = Number(dStr);
    const month = Number(mStr);
    let y = year ?? defaultYearForMonth(month);
    if (yStr) y = yStr.length === 2 ? 2000 + Number(yStr) : Number(yStr);
    const iso = ymd(y, month, day);
    if (!isIsoDate(iso)) return { date: null, error: `Нет такой даты: «${original}»` };
    if (wd) {
      const expected = WEEKDAYS_SHORT[weekdayIndex(iso)];
      if (wd.toLowerCase() !== expected) {
        return { date: iso, warning: `«${original}»: ${day}.${String(month).padStart(2, "0")}.${y} — это ${expected}, а не ${wd.toLowerCase()}` };
      }
    }
    return { date: iso };
  }

  // «December 21, 2026», «Dec 21 2026»
  m = /^([A-Za-z]+)\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?(?:\s+\d{1,2}:\d{2}.*)?$/.exec(v);
  if (m && MONTHS[m[1].toLowerCase()]) {
    const month = MONTHS[m[1].toLowerCase()];
    const y = m[3] ? Number(m[3]) : (year ?? defaultYearForMonth(month));
    const iso = ymd(y, month, Number(m[2]));
    return isIsoDate(iso) ? { date: iso } : { date: null, error: `Нет такой даты: «${original}»` };
  }

  // «21 декабря 2026 г.», «21 Dec 2026»
  m = /^(\d{1,2})\s+([A-Za-zА-Яа-яЁё]+)\.?(?:\s+(\d{4}))?(?:\s*г\.?)?(?:,?\s+\d{1,2}:\d{2}.*)?$/.exec(v);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const month = MONTHS[m[2].toLowerCase()];
    const y = m[3] ? Number(m[3]) : (year ?? defaultYearForMonth(month));
    const iso = ymd(y, month, Number(m[1]));
    return isIsoDate(iso) ? { date: iso } : { date: null, error: `Нет такой даты: «${original}»` };
  }
  return bad;
}

/* ---------- Таблицы ---------- */

function splitMarkdownRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  // Экранированная черта «\|» внутри ячейки не делит колонки.
  return s.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
}

function isSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/** Разбор CSV: кавычки, «""» внутри кавычек, переносы строк в ячейках. Разделитель — запятая, точка с запятой или табуляция. */
export function parseCsv(text: string): { cells: string[]; line: number }[] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map((d) => ({ d, n: firstLine.split(d).length }));
  const delim = counts.sort((a, b) => b.n - a.n)[0].d;

  const records: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      cell = "";
      inQuotes = true;
    } else if (ch === delim) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      cells.push(cell);
      if (cells.some((c) => c.trim() !== "")) records.push({ cells, line: recordLine });
      cells = [];
      cell = "";
      line++;
      recordLine = line;
    } else {
      cell += ch;
    }
  }
  cells.push(cell);
  if (cells.some((c) => c.trim() !== "")) records.push({ cells, line: recordLine });
  return records.map((r) => ({ ...r, cells: r.cells.map((c) => c.replace(/\r\n/g, "\n").trim()) }));
}

function detectFormat(text: string): "markdown" | "csv" {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const pipe = lines.filter((l) => l.trim().startsWith("|")).length;
  return pipe >= 1 && pipe >= lines.length / 4 ? "markdown" : "csv";
}

function rowFromCells(
  cells: string[],
  cols: Partial<Record<ColumnKey, number>>,
  line: number,
  opts: ImportOptions,
  out: ImportResult,
): void {
  const text = cells.join(" | ").slice(0, 200);
  const get = (k: ColumnKey) => {
    const i = cols[k];
    return i == null ? "" : (cells[i] ?? "");
  };
  const fullTitle = get("title").replace(/\s+/g, " ").trim();
  if (isEmptyCell(fullTitle)) {
    out.errors.push({ line, text, reason: "Пустое название задачи" });
    return;
  }
  const status = parseStatus(get("status"));
  if (!status) {
    out.errors.push({ line, text, reason: `Статус «${get("status")}» не из списка: Не начато, В работе, Проверить, Готово` });
    return;
  }
  const type = parseType(get("type"));
  if (!type) {
    out.errors.push({ line, text, reason: `Тип «${get("type")}» не из списка: Сделать, Решить` });
    return;
  }
  const due = parseDue(get("due"), opts.year);
  if (due.error) {
    out.errors.push({ line, text, reason: due.error });
    return;
  }
  if (due.warning) out.warnings.push({ line, text, reason: due.warning });
  const person = matchPerson(get("assignee"), opts.team);
  if (person.warning) out.warnings.push({ line, text, reason: person.warning });
  const { code, title } = splitCode(fullTitle);
  const block = get("block").trim();
  const description = get("description").replace(/<br\s*\/?>/gi, "\n").trim();
  out.rows.push({
    line,
    fullTitle,
    code,
    title: title || fullTitle,
    status,
    type,
    block: isEmptyCell(block) ? null : block,
    assignee: person.name,
    due: due.date,
    description: isEmptyCell(description) ? "" : description,
  });
}

function markDuplicates(out: ImportResult): void {
  const seen = new Map<string, number>();
  for (const r of out.rows) {
    if (!r.code) continue;
    const prev = seen.get(r.code);
    if (prev != null) out.warnings.push({ line: r.line, text: r.fullTitle, reason: `Код ${r.code} уже был в строке ${prev}; останется последняя` });
    seen.set(r.code, r.line);
  }
}

export function parseTasksMarkdown(md: string, opts: ImportOptions = {}): ImportResult {
  const out: ImportResult = { format: "markdown", rows: [], errors: [], warnings: [] };
  let cols: Partial<Record<ColumnKey, number>> | null = null;
  md.split(/\r?\n/).forEach((rawLine, idx) => {
    const line = idx + 1;
    const text = rawLine.trim();
    if (!text.startsWith("|")) return;
    const cells = splitMarkdownRow(text);
    if (isSeparator(cells)) return;
    const header = mapHeaders(cells);
    if (header && cells.length > 1 && header.status != null) {
      cols = header;
      return;
    }
    if (!cols && cells.length < 7) {
      out.errors.push({ line, text, reason: `Нужно 7 колонок, а здесь ${cells.length}` });
      return;
    }
    const use = cols ?? POSITIONAL;
    if (cols && cells.length < Object.keys(cols).length) {
      out.errors.push({ line, text, reason: `Не хватает колонок: ${cells.length} из ${Object.keys(cols).length}` });
      return;
    }
    // Без заголовка всё, что после шестой колонки, — комментарий (в нём может быть «|»).
    const fixed = cols ? cells : [...cells.slice(0, 6), cells.slice(6).join(" | ")];
    rowFromCells(fixed, use, line, opts, out);
  });
  markDuplicates(out);
  return out;
}

export function parseTasksCsv(text: string, opts: ImportOptions = {}): ImportResult {
  const out: ImportResult = { format: "csv", rows: [], errors: [], warnings: [] };
  const records = parseCsv(text);
  if (records.length === 0) return out;
  const cols = mapHeaders(records[0].cells);
  if (!cols) {
    out.errors.push({
      line: records[0].line,
      text: records[0].cells.join(", ").slice(0, 200),
      reason: "В первой строке нет колонки «Задача» (или Name). Это должна быть строка заголовков",
    });
    return out;
  }
  for (const r of records.slice(1)) rowFromCells(r.cells, cols, r.line, opts, out);
  markDuplicates(out);
  return out;
}

/** Определяет формат сам: таблица с «|» — markdown, иначе CSV. */
export function parseTasksText(text: string, opts: ImportOptions = {}): ImportResult {
  return detectFormat(text) === "markdown" ? parseTasksMarkdown(text, opts) : parseTasksCsv(text, opts);
}
