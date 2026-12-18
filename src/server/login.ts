/**
 * Вход по PIN: сравнение за постоянное время и пауза после 5 неверных попыток с одного IP.
 */
import { createHash, timingSafeEqual } from "node:crypto";

const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

interface Attempts {
  fails: number;
  lockedUntil: number;
}

const attempts = new Map<string, Attempts>();

export function pinMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Сколько миллисекунд ещё ждать (0 — можно пробовать). */
export function lockRemaining(ip: string, now = Date.now()): number {
  const a = attempts.get(ip);
  if (!a) return 0;
  if (a.lockedUntil > now) return a.lockedUntil - now;
  if (a.lockedUntil && a.lockedUntil <= now) attempts.delete(ip);
  return 0;
}

export function registerFail(ip: string, now = Date.now()): void {
  const a = attempts.get(ip) ?? { fails: 0, lockedUntil: 0 };
  a.fails++;
  if (a.fails >= MAX_FAILS) {
    a.lockedUntil = now + LOCK_MS;
    a.fails = 0;
  }
  attempts.set(ip, a);
}

export function registerSuccess(ip: string): void {
  attempts.delete(ip);
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}
