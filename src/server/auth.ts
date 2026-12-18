/**
 * Проверка сессии и роли — на сервере, для страниц и для API.
 */
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { classifyError, UserFacingError } from "@/lib/errors";
import type { Person } from "@/lib/team";
import { personFromToken, SESSION_COOKIE } from "./session";

export async function currentPerson(): Promise<Person | null> {
  const store = await cookies();
  return personFromToken(store.get(SESSION_COOKIE)?.value);
}

/** Для страниц: без сессии — на /login. */
export async function requirePerson(): Promise<Person> {
  const p = await currentPerson();
  if (!p) redirect("/login");
  return p;
}

/** Для страниц только admin: остальным — «не найдено». */
export async function requireAdmin(): Promise<Person> {
  const p = await requirePerson();
  if (p.role !== "admin") notFound();
  return p;
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

type Handler<C> = (person: Person, req: Request, ctx: C) => Promise<Response>;

/** Обёртка API-маршрута: проверяет сессию (и роль), ловит ошибки, пишет лог без токена и PIN. */
export function api<C>(route: string, handler: Handler<C>, opts: { admin?: boolean } = {}) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const person = await currentPerson();
    if (!person) return jsonError("Нужно войти заново", 401);
    if (opts.admin && person.role !== "admin") return jsonError("Это доступно только Ксении и Кате", 403);
    try {
      return await handler(person, req, ctx);
    } catch (err) {
      const isPage = route.includes("[id]");
      const e = classifyError(err, isPage ? "page" : "database");
      if (!(err instanceof UserFacingError)) {
        console.error("[api]", { route, method: req.method, kind: e.kind, code: e.code, message: (err as Error)?.message?.slice(0, 300) });
      }
      return jsonError(e.message, e.httpStatus, { kind: e.kind, health: person.role === "admin" && (e.kind === "unauthorized" || e.kind === "no_access" || e.kind === "validation") });
    }
  };
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new UserFacingError("bad_request", "Запрос не разобрался. Обновите страницу", 400);
  }
}
