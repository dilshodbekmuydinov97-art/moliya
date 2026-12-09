"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { createSession, destroySession, hasAnyUser, requireUser } from "@/lib/auth";
import { listCashboxes } from "@/lib/data";

export type FormState = { error?: string; ok?: string } | undefined;

function str(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

function parseAmount(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

function isValidDate(d: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
}

function refreshAll() {
  revalidatePath("/", "layout");
}

/* ---------------- Kirish / chiqish ---------------- */

export async function setupAction(_: FormState, fd: FormData): Promise<FormState> {
  if (await hasAnyUser()) return { error: "Tizimda foydalanuvchi allaqachon mavjud. Kirish sahifasidan foydalaning." };
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const err = validateUser(name, username, password);
  if (err) return { error: err };
  const sql = await db();
  const hash = await bcrypt.hash(password, 10);
  const [user] = await sql<{ id: number }[]>`
    INSERT INTO users (name, username, password_hash) VALUES (${name}, ${username}, ${hash})
    ON CONFLICT (username) DO NOTHING RETURNING id`;
  if (!user) return { error: "Bu login band." };
  await createSession(user.id);
  redirect("/");
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Login va parolni kiriting." };
  const sql = await db();
  const [user] = await sql<{ id: number; password_hash: string }[]>`
    SELECT id, password_hash FROM users WHERE username = ${username}`;
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) return { error: "Login yoki parol noto'g'ri." };
  await createSession(user.id);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/* ---------------- Tranzaksiyalar (kassa) ---------------- */

async function readTransaction(fd: FormData) {
  const kind = str(fd, "kind");
  const amount = parseAmount(str(fd, "amount"));
  const categoryId = Number(str(fd, "category_id"));
  const paymentTypeId = Number(str(fd, "payment_type_id"));
  const date = str(fd, "date");
  const note = str(fd, "note");
  const cashboxId = Number(str(fd, "cashbox_id"));
  const counterparty = str(fd, "counterparty");

  if (kind !== "income" && kind !== "expense") return { error: "Kirim yoki chiqimni tanlang." } as const;
  if (!Number.isInteger(cashboxId) || cashboxId <= 0) return { error: "Kassani tanlang." } as const;
  if (counterparty.length > 100) return { error: "\"Kim\" maydoni juda uzun." } as const;
  if (!amount) return { error: "Summani to'g'ri kiriting." } as const;
  if (!Number.isInteger(categoryId) || categoryId <= 0) return { error: "Turini tanlang." } as const;
  if (!Number.isInteger(paymentTypeId) || paymentTypeId <= 0) return { error: "To'lov usulini tanlang." } as const;
  if (!isValidDate(date)) return { error: "Sanani to'g'ri kiriting." } as const;
  if (!note) return { error: "Izoh yozish majburiy." } as const;
  if (note.length > 1000) return { error: "Izoh juda uzun (1000 belgigacha)." } as const;

  const sql = await db();
  const [cat] = await sql<{ kind: string }[]>`
    SELECT kind FROM categories WHERE id = ${categoryId}`;
  if (!cat || cat.kind !== kind) return { error: "Tanlangan tur mos emas." } as const;
  const [pt] = await sql`SELECT 1 FROM payment_types WHERE id = ${paymentTypeId}`;
  if (!pt) return { error: "Tanlangan to'lov usuli topilmadi." } as const;
  if (!(await cashboxExists(cashboxId))) return { error: "Tanlangan kassa topilmadi." } as const;

  return { data: { kind, amount, categoryId, paymentTypeId, date, note, cashboxId, counterparty } } as const;
}

export async function createTransactionAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const r = await readTransaction(fd);
  if ("error" in r) return { error: r.error };
  const t = r.data;
  const sql = await db();
  await sql`
    INSERT INTO transactions (kind, amount, category_id, payment_type_id, date, note, user_id, cashbox_id, counterparty)
    VALUES (${t.kind}, ${t.amount}, ${t.categoryId}, ${t.paymentTypeId}, ${t.date}, ${t.note}, ${user.id},
      ${t.cashboxId}, ${t.counterparty})`;
  refreshAll();
  return { ok: t.kind === "income" ? "Kirim saqlandi." : "Chiqim saqlandi." };
}

export async function updateTransactionAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return { error: "Yozuv topilmadi." };
  const r = await readTransaction(fd);
  if ("error" in r) return { error: r.error };
  const t = r.data;
  const sql = await db();
  await sql`
    UPDATE transactions SET kind = ${t.kind}, amount = ${t.amount}, category_id = ${t.categoryId},
      payment_type_id = ${t.paymentTypeId}, date = ${t.date}, note = ${t.note},
      cashbox_id = ${t.cashboxId}, counterparty = ${t.counterparty}
    WHERE id = ${id}`;
  refreshAll();
  redirect(`/kassa?oy=${t.date.slice(0, 7)}`);
}

export async function deleteTransactionAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM transactions WHERE id = ${id}`;
  refreshAll();
}

async function cashboxExists(id: number) {
  const sql = await db();
  const [row] = await sql`SELECT 1 FROM cashboxes WHERE id = ${id}`;
  return Boolean(row);
}

/* ---------------- Kassalar va ko'chirish ---------------- */

export async function createTransferAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  const fromId = Number(str(fd, "from_id"));
  const toId = Number(str(fd, "to_id"));
  const amount = parseAmount(str(fd, "amount"));
  const date = str(fd, "date");
  const note = str(fd, "note");
  if (!Number.isInteger(fromId) || !Number.isInteger(toId) || fromId <= 0 || toId <= 0)
    return { error: "Qaysi kassadan qaysi kassaga ekanini tanlang." };
  if (fromId === toId) return { error: "Bir kassaning o'ziga ko'chirib bo'lmaydi." };
  if (!amount) return { error: "Summani to'g'ri kiriting." };
  if (!isValidDate(date)) return { error: "Sanani to'g'ri kiriting." };
  if (note.length > 1000) return { error: "Izoh juda uzun." };
  if (!(await cashboxExists(fromId)) || !(await cashboxExists(toId))) return { error: "Kassa topilmadi." };
  const sql = await db();
  await sql`
    INSERT INTO cash_transfers (from_id, to_id, amount, date, note, created_by)
    VALUES (${fromId}, ${toId}, ${amount}, ${date}, ${note}, ${me.id})`;
  refreshAll();
  return { ok: "Pul ko'chirildi." };
}

export async function deleteTransferAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM cash_transfers WHERE id = ${id}`;
  refreshAll();
}

export async function addCashboxAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const name = str(fd, "name");
  const ownerId = Number(str(fd, "owner_id")) || null;
  if (!name) return { error: "Kassa nomini kiriting." };
  if (name.length > 60) return { error: "Nomi juda uzun." };
  const sql = await db();
  const [dup] = await sql`SELECT 1 FROM cashboxes WHERE lower(name) = lower(${name}) AND NOT archived`;
  if (dup) return { error: "Bunday kassa allaqachon bor." };
  if (ownerId) {
    const [u] = await sql`SELECT 1 FROM users WHERE id = ${ownerId}`;
    if (!u) return { error: "Kassir topilmadi." };
  }
  await sql`INSERT INTO cashboxes (name, owner_id) VALUES (${name}, ${ownerId})`;
  refreshAll();
  return { ok: "Kassa qo'shildi." };
}

export async function updateCashboxAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = Number(str(fd, "id"));
  const name = str(fd, "name");
  const ownerId = Number(str(fd, "owner_id")) || null;
  if (!Number.isInteger(id)) return { error: "Kassa topilmadi." };
  if (!name) return { error: "Kassa nomini kiriting." };
  if (name.length > 60) return { error: "Nomi juda uzun." };
  const sql = await db();
  await sql`UPDATE cashboxes SET name = ${name}, owner_id = ${ownerId} WHERE id = ${id}`;
  refreshAll();
  return { ok: "Saqlandi." };
}

/** Ishlatilmagan kassa o'chiriladi; ishlatilgani faqat qoldig'i 0 bo'lsa arxivlanadi. */
export async function deleteCashboxAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [{ count }] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM cashboxes WHERE NOT archived`;
  if (count <= 1) return;
  const boxes = await listCashboxes();
  const box = boxes.find((b) => b.id === id);
  if (!box || box.balance !== 0) return;
  if (box.used > 0) await sql`UPDATE cashboxes SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM cashboxes WHERE id = ${id}`;
  refreshAll();
}

/* ---------------- Sozlamalar: turlar ---------------- */

export async function addCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const name = str(fd, "name");
  const kind = str(fd, "kind");
  if (kind !== "income" && kind !== "expense") return { error: "Noto'g'ri tur." };
  if (!name) return { error: "Nomini kiriting." };
  if (name.length > 60) return { error: "Nomi juda uzun." };
  const sql = await db();
  const [dup] = await sql`
    SELECT 1 FROM categories WHERE lower(name) = lower(${name}) AND kind = ${kind} AND NOT archived`;
  if (dup) return { error: "Bunday nom allaqachon bor." };
  await sql`INSERT INTO categories (name, kind) VALUES (${name}, ${kind})`;
  refreshAll();
  return { ok: "Qo'shildi." };
}

/** Ishlatilgan tur arxivlanadi (eski yozuvlar saqlanib qoladi), ishlatilmagani o'chiriladi. */
export async function deleteCategoryAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [used] = await sql`SELECT 1 FROM transactions WHERE category_id = ${id} LIMIT 1`;
  if (used) await sql`UPDATE categories SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM categories WHERE id = ${id}`;
  refreshAll();
}

export async function addPaymentTypeAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const name = str(fd, "name");
  if (!name) return { error: "Nomini kiriting." };
  if (name.length > 60) return { error: "Nomi juda uzun." };
  const sql = await db();
  const [dup] = await sql`
    SELECT 1 FROM payment_types WHERE lower(name) = lower(${name}) AND NOT archived`;
  if (dup) return { error: "Bunday nom allaqachon bor." };
  await sql`INSERT INTO payment_types (name) VALUES (${name})`;
  refreshAll();
  return { ok: "Qo'shildi." };
}

export async function deletePaymentTypeAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [used] = await sql`SELECT 1 FROM transactions WHERE payment_type_id = ${id} LIMIT 1`;
  if (used) await sql`UPDATE payment_types SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM payment_types WHERE id = ${id}`;
  refreshAll();
}

/* ---------------- Sozlamalar: foydalanuvchilar ---------------- */

function validateUser(name: string, username: string, password: string): string | null {
  if (!name) return "Ismni kiriting.";
  if (!/^[a-z0-9_.]{3,30}$/.test(username))
    return "Login 3–30 belgidan iborat bo'lsin: lotin harflari, raqam, _ yoki .";
  if (password.length < 6) return "Parol kamida 6 belgidan iborat bo'lsin.";
  return null;
}

export async function addUserAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const err = validateUser(name, username, password);
  if (err) return { error: err };
  const sql = await db();
  const hash = await bcrypt.hash(password, 10);
  const rows = await sql`
    INSERT INTO users (name, username, password_hash) VALUES (${name}, ${username}, ${hash})
    ON CONFLICT (username) DO NOTHING RETURNING id`;
  if (rows.length === 0) return { error: "Bu login band." };
  refreshAll();
  return { ok: `${name} qo'shildi.` };
}

export async function deleteUserAction(fd: FormData) {
  const me = await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id === me.id) return;
  const sql = await db();
  // Nomida qarz bor foydalanuvchini o'chirib bo'lmaydi
  const [hasDebt] = await sql`SELECT 1 FROM debts WHERE borrower_id = ${id} LIMIT 1`;
  if (hasDebt) return;
  await sql`DELETE FROM users WHERE id = ${id}`;
  refreshAll();
}

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next.length < 6) return { error: "Yangi parol kamida 6 belgidan iborat bo'lsin." };
  const sql = await db();
  const [u] = await sql<{ password_hash: string }[]>`SELECT password_hash FROM users WHERE id = ${me.id}`;
  if (!u || !(await bcrypt.compare(current, u.password_hash))) return { error: "Joriy parol noto'g'ri." };
  const hash = await bcrypt.hash(next, 10);
  await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${me.id}`;
  return { ok: "Parol yangilandi." };
}

/* ---------------- Qarzlar ---------------- */

export async function addDebtAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  const lender = str(fd, "lender");
  const borrowerId = Number(str(fd, "borrower_id"));
  const amount = parseAmount(str(fd, "amount"));
  const date = str(fd, "date");
  const dueDate = str(fd, "due_date");
  const note = str(fd, "note");
  const cashboxId = Number(str(fd, "cashbox_id"));

  if (!Number.isInteger(cashboxId) || !(await cashboxExists(cashboxId))) return { error: "Qarz qaysi kassaga tushganini tanlang." };
  if (!lender) return { error: "Qarz kimdan olinganini yozing." };
  if (lender.length > 100) return { error: "Ism juda uzun." };
  if (!Number.isInteger(borrowerId) || borrowerId <= 0) return { error: "Qarz kimning nomidan olinayotganini tanlang." };
  if (!amount) return { error: "Summani to'g'ri kiriting." };
  if (!isValidDate(date)) return { error: "Sanani to'g'ri kiriting." };
  if (dueDate && !isValidDate(dueDate)) return { error: "Qaytarish muddatini to'g'ri kiriting." };
  if (dueDate && dueDate < date) return { error: "Qaytarish muddati qarz olingan sanadan oldin bo'lishi mumkin emas." };
  if (!note) return { error: "Izoh yozish majburiy." };
  if (note.length > 1000) return { error: "Izoh juda uzun (1000 belgigacha)." };

  const sql = await db();
  const [u] = await sql`SELECT 1 FROM users WHERE id = ${borrowerId}`;
  if (!u) return { error: "Tanlangan foydalanuvchi topilmadi." };
  await sql`
    INSERT INTO debts (lender, borrower_id, amount, date, due_date, note, created_by, cashbox_id)
    VALUES (${lender}, ${borrowerId}, ${amount}, ${date}, ${dueDate || null}, ${note}, ${me.id}, ${cashboxId})`;
  refreshAll();
  return { ok: "Qarz yozib qo'yildi." };
}

export async function addDebtPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  const debtId = Number(str(fd, "debt_id"));
  const amount = parseAmount(str(fd, "amount"));
  const date = str(fd, "date");
  const note = str(fd, "note");
  if (!Number.isInteger(debtId)) return { error: "Qarz topilmadi." };
  if (!amount) return { error: "Summani to'g'ri kiriting." };
  if (!isValidDate(date)) return { error: "Sanani to'g'ri kiriting." };
  if (note.length > 1000) return { error: "Izoh juda uzun." };
  const cashboxId = Number(str(fd, "cashbox_id"));
  if (!Number.isInteger(cashboxId) || !(await cashboxExists(cashboxId))) return { error: "Qaysi kassadan qaytarilganini tanlang." };

  const sql = await db();
  const result = await sql.begin(async (tx) => {
    const [d] = await tx<{ remaining: number; date: string }[]>`
      SELECT (d.amount - coalesce((SELECT sum(amount) FROM debt_payments WHERE debt_id = d.id), 0))::float8 AS remaining,
        to_char(d.date, 'YYYY-MM-DD') AS date
      FROM debts d WHERE d.id = ${debtId} FOR UPDATE`;
    if (!d) return { error: "Qarz topilmadi." };
    if (d.remaining <= 0) return { error: "Bu qarz to'liq qaytarilgan." };
    if (amount > d.remaining)
      return { error: `Qaytarilayotgan summa qolgan qarzdan (${formatMoney(d.remaining)}) ko'p.` };
    if (date < d.date) return { error: "Qaytarish sanasi qarz olingan sanadan oldin bo'lishi mumkin emas." };
    await tx`
      INSERT INTO debt_payments (debt_id, amount, date, note, created_by, cashbox_id)
      VALUES (${debtId}, ${amount}, ${date}, ${note}, ${me.id}, ${cashboxId})`;
    return { ok: amount === d.remaining ? "Qarz to'liq qaytarildi." : "Qaytarilgan summa yozildi." };
  });
  if (result.ok) refreshAll();
  return result;
}

export async function deleteDebtAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM debts WHERE id = ${id}`;
  refreshAll();
}

export async function deleteDebtPaymentAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM debt_payments WHERE id = ${id}`;
  refreshAll();
}
