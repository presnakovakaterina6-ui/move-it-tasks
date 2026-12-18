/**
 * Команда из переменной окружения TEAM (JSON). Чистые функции — без доступа к process.env.
 */
import type { Role } from "./permissions";

export interface Person {
  name: string;
  pin: string;
  role: Role;
  /** Как человек записан в поле «Кто» в Notion. */
  notionName: string;
  canEnterMetrics: boolean;
  active: boolean;
  /** «YYYY-MM-DD» — последний день доступа (включительно, по Тбилиси). */
  activeUntil: string | null;
}

/** То, что можно отдавать в браузер: без PIN. */
export interface PublicPerson {
  name: string;
  role: Role;
  notionName: string;
  canEnterMetrics: boolean;
}

export function toPublic(p: Person): PublicPerson {
  return { name: p.name, role: p.role, notionName: p.notionName, canEnterMetrics: p.role === "admin" || p.canEnterMetrics };
}

export function parseTeam(raw: string | undefined): Person[] {
  if (!raw || !raw.trim()) throw new Error("Переменная TEAM пустая. Заполните её по образцу из .env.example");
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("TEAM — не JSON. Проверьте кавычки и запятые (образец в .env.example)");
  }
  if (!Array.isArray(data) || data.length === 0) throw new Error("TEAM должен быть списком людей: [ {...}, {...} ]");
  const names = new Set<string>();
  return data.map((item, i) => {
    const o = (item ?? {}) as Record<string, unknown>;
    const where = `TEAM, человек №${i + 1}`;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    if (!name) throw new Error(`${where}: нет имени (name)`);
    if (names.has(name)) throw new Error(`${where}: имя «${name}» повторяется`);
    names.add(name);
    const pin = typeof o.pin === "string" ? o.pin : typeof o.pin === "number" ? String(o.pin).padStart(4, "0") : "";
    if (!/^\d{4}$/.test(pin)) throw new Error(`${where} (${name}): PIN должен быть из 4 цифр`);
    const role = o.role === "admin" ? "admin" : o.role === "member" || o.role == null ? "member" : null;
    if (!role) throw new Error(`${where} (${name}): role — admin или member`);
    const activeUntil = typeof o.activeUntil === "string" && o.activeUntil ? o.activeUntil : null;
    if (activeUntil && !/^\d{4}-\d{2}-\d{2}$/.test(activeUntil)) {
      throw new Error(`${where} (${name}): activeUntil в формате ГГГГ-ММ-ДД, например 2026-12-31`);
    }
    return {
      name,
      pin,
      role,
      notionName: typeof o.notionName === "string" && o.notionName.trim() ? o.notionName.trim() : name,
      canEnterMetrics: o.canEnterMetrics === true,
      active: o.active !== false,
      activeUntil,
    } satisfies Person;
  });
}

/** Может ли человек войти сегодня (сегодня — по Тбилиси). */
export function isPersonActive(p: Person, today: string): boolean {
  if (!p.active) return false;
  if (p.activeUntil && today > p.activeUntil) return false;
  return true;
}
