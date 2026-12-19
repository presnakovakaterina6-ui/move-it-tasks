/**
 * Настройки из переменных окружения. Только для сервера: PIN и секреты не попадают в браузер.
 */
import { DEFAULT_TZ, today } from "@/lib/dates";
import { isPersonActive, parseTeam, type Person } from "@/lib/team";

export function timezone(): string {
  return process.env.APP_TIMEZONE?.trim() || DEFAULT_TZ;
}

export function todayLocal(now: Date = new Date()): string {
  return today(timezone(), now);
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
