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

export type Role = "owner" | "partner" | "staff";

export type SessionUser = {
  id: number;
  name: string;
  username: string;
  role: Role;
  can_expense: boolean;
  view_all: boolean;
  view_total: boolean;
  manage_staff: boolean;
};

export type Perms = {
  isOwner: boolean;
  /** Egasi yoki sherik: yozuvlarni tahrirlash, o'tkazmalarni tasdiqlash */
  isManager: boolean;
  isStaff: boolean;
  canExpense: boolean;
  viewAll: boolean;
  viewTotal: boolean;
  manageStaff: boolean;
};

export function permsOf(u: SessionUser): Perms {
  const isOwner = u.role === "owner";
  return {
    isOwner,
    isManager: isOwner || u.role === "partner",
    isStaff: u.role === "staff",
    canExpense: isOwner || u.can_expense,
    viewAll: isOwner || u.view_all,
    viewTotal: isOwner || u.view_total,
    manageStaff: isOwner || u.manage_staff,
  };
}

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
    SELECT id, name, username, role, can_expense, view_all, view_total, manage_staff
    FROM users WHERE id = ${uid} AND can_login`;
  return user ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Kirgan foydalanuvchi va uning ruxsatlari; shart bajarilmasa ruxsat yo'q sahifaga yuboradi. */
export async function requirePerm(check?: (p: Perms) => boolean, fallback = "/kassa") {
  const user = await requireUser();
  const perms = permsOf(user);
  if (check && !check(perms)) redirect(fallback);
  return { user, perms };
}

/** Foydalanuvchi ko'ra oladigan va amal bajara oladigan kassalar. */
export async function cashboxAccess(user: SessionUser) {
  const p = permsOf(user);
  const sql = await db();
  const boxes = await sql<{ id: number; owner_id: number | null; is_main: boolean }[]>`
    SELECT id, owner_id, is_main FROM cashboxes WHERE NOT archived ORDER BY id`;
  const own = boxes.filter((b) => b.owner_id === user.id).map((b) => b.id);
  const all = boxes.map((b) => b.id);
  // Umumiy kassani "umumiy kassani ko'rish" ruxsati bor foydalanuvchi ham ko'radi
  const main = boxes.filter((b) => b.is_main && p.viewTotal && !own.includes(b.id)).map((b) => b.id);
  return {
    visible: p.viewAll ? all : [...main, ...own],
    operable: p.isManager ? all : own,
  };
}

export async function hasAnyUser(): Promise<boolean> {
  const sql = await db();
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM users`;
  return count > 0;
}
