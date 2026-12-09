import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";

const COOKIE = "moliya_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 kun

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET topilmadi yoki juda qisqa (kamida 16 belgi). .env.local yoki Vercel sozlamalarida kiriting.",
    );
  }
  return new TextEncoder().encode(secret);
}

export type SessionUser = { id: number; name: string; username: string };

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** Joriy foydalanuvchi (bazada hali mavjud bo'lsa), aks holda null. */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let uid: number;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    uid = Number(payload.uid);
    if (!Number.isInteger(uid)) return null;
  } catch {
    return null;
  }
  const sql = await db();
  const [user] = await sql<SessionUser[]>`
    SELECT id, name, username FROM users WHERE id = ${uid}`;
  return user ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function hasAnyUser(): Promise<boolean> {
  const sql = await db();
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM users`;
  return count > 0;
}
