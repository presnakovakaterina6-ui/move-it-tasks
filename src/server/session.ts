/**
 * Сессия: подписанная httpOnly cookie (JWT через jose), срок 30 дней.
 * В токене только имя. Роль и доступ каждый раз берутся из TEAM — отключили человека в TEAM, и сессия перестаёт работать.
 */
import { jwtVerify, SignJWT } from "jose";
import { isPersonActive, type Person } from "@/lib/team";
import { findPerson, sessionSecret, todayLocal } from "./config";

export const SESSION_COOKIE = "moveit_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export async function createSessionToken(name: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(name)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(sessionSecret());
}

/** Человек из токена, если токен действителен и человек сейчас может входить. */
export async function personFromToken(token: string | undefined | null): Promise<Person | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const person = findPerson(payload.sub);
    if (!person || !isPersonActive(person, todayLocal())) return null;
    return person;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE,
};
