import { NextResponse } from "next/server";
import { isPersonActive } from "@/lib/team";
import { findPerson, todayLocal } from "@/server/config";
import { clientIp, lockRemaining, pinMatches, registerFail, registerSuccess } from "@/server/login";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/server/session";

export async function POST(req: Request) {
  const ip = clientIp(req);
  const wait = lockRemaining(ip);
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60_000);
    return NextResponse.json({ error: `Слишком много попыток. Попробуйте через ${minutes} мин.` }, { status: 429 });
  }
  let body: { name?: unknown; pin?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Запрос не разобрался. Обновите страницу" }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name : "";
  const pin = typeof body.pin === "string" ? body.pin : "";
  let person;
  try {
    person = findPerson(name);
  } catch (err) {
    console.error("[login] TEAM", (err as Error).message);
    return NextResponse.json({ error: "Список команды настроен с ошибкой. Напишите Ксении" }, { status: 500 });
  }
  const ok = person != null && isPersonActive(person, todayLocal()) && pinMatches(pin, person.pin);
  if (!ok || !person) {
    // Сравниваем PIN даже для несуществующего имени, чтобы время ответа не выдавало имена.
    if (!person) pinMatches(pin, "0000");
    registerFail(ip);
    return NextResponse.json({ error: "PIN не подошёл" }, { status: 401 });
  }
  registerSuccess(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(person.name), sessionCookieOptions);
  return res;
}
