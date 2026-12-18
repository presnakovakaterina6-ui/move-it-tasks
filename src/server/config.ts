/**
 * Настройки из переменных окружения. Только для сервера: токен и PIN не попадают в браузер.
 */
import { extractNotionId } from "@notionhq/client";
import { DEFAULT_TZ, today } from "@/lib/dates";
import { isPersonActive, parseTeam, type Person } from "@/lib/team";

/** id из ссылки на базу или из самого id; null, если не похоже ни на то, ни на другое. */
export function normalizeNotionId(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  return extractNotionId(v);
}

export function timezone(): string {
  return process.env.APP_TIMEZONE?.trim() || DEFAULT_TZ;
}

export function todayLocal(now: Date = new Date()): string {
  return today(timezone(), now);
}

export function notionToken(): string {
  const t = process.env.NOTION_TOKEN?.trim();
  if (!t) throw new Error("NOTION_TOKEN не задан");
  return t;
}

export type DbKey = "tasks" | "metrics" | "goals";

const DB_ENV: Record<DbKey, string> = {
  tasks: "NOTION_TASKS_DB_ID",
  metrics: "NOTION_METRICS_DB_ID",
  goals: "NOTION_GOALS_DB_ID",
};

export function dbEnvName(key: DbKey): string {
  return DB_ENV[key];
}

export function dbId(key: DbKey): string {
  const name = DB_ENV[key];
  const id = normalizeNotionId(process.env[name]);
  if (!id) throw new Error(`${name} не задан или не похож на id/ссылку базы Notion`);
  return id;
}

export function sessionSecret(): Uint8Array {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET должен быть не короче 32 символов");
  return new TextEncoder().encode(s);
}

let teamCache: { raw: string | undefined; team: Person[] } | null = null;

export function team(): Person[] {
  const raw = process.env.TEAM;
  if (!teamCache || teamCache.raw !== raw) teamCache = { raw, team: parseTeam(raw) };
  return teamCache.team;
}

export function findPerson(name: string): Person | null {
  return team().find((p) => p.name === name) ?? null;
}

export function activeTeam(now: Date = new Date()): Person[] {
  const t = todayLocal(now);
  return team().filter((p) => isPersonActive(p, t));
}

/** Все имена, когда-либо бывшие в команде — для разбора автора комментария «Имя: текст». */
export function knownAuthorNames(): string[] {
  try {
    return team().map((p) => p.name);
  } catch {
    return [];
  }
}
