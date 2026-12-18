import { NextResponse, type NextRequest } from "next/server";
import { personFromToken, SESSION_COOKIE } from "./server/session";

/**
 * Быстрая проверка сессии до страницы. Окончательная проверка прав — в каждом маршруте на сервере.
 * Если человека отключили в TEAM (active=false или прошла activeUntil), cookie удаляется.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const person = await personFromToken(token);

  if (pathname === "/login") {
    if (person) return NextResponse.redirect(new URL("/", request.url));
    if (token) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    return NextResponse.next();
  }

  if (person) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    const res = NextResponse.json({ error: "Нужно войти заново" }, { status: 401 });
    if (token) res.cookies.delete(SESSION_COOKIE);
    return res;
  }
  const res = NextResponse.redirect(new URL("/login", request.url));
  if (token) res.cookies.delete(SESSION_COOKIE);
  return res;
}

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|icon|apple-icon|pwa-icon|manifest.webmanifest|robots.txt).*)",
  ],
};
