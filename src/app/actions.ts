"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import {
  cashboxAccess,
  createSession,
  destroySession,
  hasAnyUser,
  permsOf,
  requireUser,
  type Perms,
} from "@/lib/auth";
import { getStaffAccounts, listCashboxes } from "@/lib/data";
import { currentMonth, isValidMonth } from "@/lib/format";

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

const NO_ACCESS = "Bu amal uchun ruxsatingiz yo'q.";

/** Kirgan foydalanuvchi va ruxsatlari; shart bajarilmasa null. */
async function allowed(check: (p: Perms) => boolean) {
  const user = await requireUser();
  const perms = permsOf(user);
  return check(perms) ? { user, perms } : null;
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
    INSERT INTO users (name, username, password_hash, role, can_expense, view_all, view_total, manage_staff)
    VALUES (${name}, ${username}, ${hash}, 'owner', true, true, true, true)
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
    SELECT id, password_hash FROM users WHERE username = ${username} AND can_login`;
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
  let counterparty = str(fd, "counterparty");
  const employeeRaw = Number(str(fd, "employee_id")) || null;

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
  const [cat] = await sql<{ kind: string; bonus_percent: number; is_salary: boolean }[]>`
    SELECT kind, bonus_percent::float8 AS bonus_percent, is_salary FROM categories WHERE id = ${categoryId}`;
  if (!cat || cat.kind !== kind) return { error: "Tanlangan tur mos emas." } as const;
  const [pt] = await sql`SELECT 1 FROM payment_types WHERE id = ${paymentTypeId}`;
  if (!pt) return { error: "Tanlangan to'lov usuli topilmadi." } as const;
  if (!(await cashboxExists(cashboxId))) return { error: "Tanlangan kassa topilmadi." } as const;

  // "Oylik" chiqimida xodim tanlanadi
  let employeeId: number | null = null;
  if (cat.is_salary) {
    if (!employeeRaw) return { error: "Oylik qaysi xodimga berilayotganini tanlang." } as const;
    const [emp] = await sql<{ name: string }[]>`SELECT name FROM users WHERE id = ${employeeRaw} AND role = 'staff'`;
    if (!emp) return { error: "Xodim topilmadi." } as const;
    employeeId = employeeRaw;
    counterparty = emp.name;
  }

  return {
    data: { kind, amount, categoryId, paymentTypeId, date, note, cashboxId, counterparty, employeeId },
    category: cat,
  } as const;
}

export async function createTransactionAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const perms = permsOf(user);
  const r = await readTransaction(fd);
  if ("error" in r) return { error: r.error };
  const t = r.data;
  if (t.kind === "expense" && !perms.canExpense) return { error: "Sizga chiqim qilish ruxsati berilmagan." };
  const access = await cashboxAccess(user);
  if (!access.operable.includes(t.cashboxId)) return { error: "Bu kassaga yozish ruxsatingiz yo'q." };
  // Bonus faqat xodim kiritgan kirimga yoziladi (kassadan ayrilmaydi)
  const bonusPercent = t.kind === "income" && perms.isStaff ? r.category.bonus_percent : 0;
  const sql = await db();
  await sql`
    INSERT INTO transactions (kind, amount, category_id, payment_type_id, date, note, user_id, cashbox_id, counterparty,
      bonus_percent, employee_id)
    VALUES (${t.kind}, ${t.amount}, ${t.categoryId}, ${t.paymentTypeId}, ${t.date}, ${t.note}, ${user.id},
      ${t.cashboxId}, ${t.counterparty}, ${bonusPercent}, ${t.employeeId})`;
  refreshAll();
  return { ok: t.kind === "income" ? "Kirim saqlandi." : "Chiqim saqlandi." };
}

export async function updateTransactionAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.isManager))) return { error: NO_ACCESS };
  const id = Number(str(fd, "id"));
  if (!Number.isInteger(id)) return { error: "Yozuv topilmadi." };
  const r = await readTransaction(fd);
  if ("error" in r) return { error: r.error };
  const t = r.data;
  const sql = await db();
  const [old] = await sql<{ category_id: number; bonus_percent: number; role: string | null }[]>`
    SELECT t.category_id, t.bonus_percent::float8 AS bonus_percent, u.role
    FROM transactions t LEFT JOIN users u ON u.id = t.user_id WHERE t.id = ${id}`;
  if (!old) return { error: "Yozuv topilmadi." };
  // Tur o'zgarmasa eski bonus foizi saqlanadi; o'zgarsa yangi turning foizi olinadi
  const bonusPercent =
    t.kind !== "income" || old.role !== "staff"
      ? 0
      : old.category_id === t.categoryId
        ? old.bonus_percent
        : r.category.bonus_percent;
  await sql`
    UPDATE transactions SET kind = ${t.kind}, amount = ${t.amount}, category_id = ${t.categoryId},
      payment_type_id = ${t.paymentTypeId}, date = ${t.date}, note = ${t.note},
      cashbox_id = ${t.cashboxId}, counterparty = ${t.counterparty},
      bonus_percent = ${bonusPercent}, employee_id = ${t.employeeId}
    WHERE id = ${id}`;
  refreshAll();
  redirect(`/kassa?oy=${t.date.slice(0, 7)}`);
}

export async function deleteTransactionAction(fd: FormData) {
  if (!(await allowed((p) => p.isManager))) return;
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
  const perms = permsOf(me);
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
  const access = await cashboxAccess(me);
  if (!access.operable.includes(fromId)) return { error: "Bu kassadan ko'chirish ruxsatingiz yo'q." };
  const boxes = await listCashboxes();
  const from = boxes.find((b) => b.id === fromId);
  const to = boxes.find((b) => b.id === toId);
  if (!from || !to) return { error: "Kassa topilmadi." };

  const sql = await db();
  if (perms.isManager) {
    await sql`
      INSERT INTO cash_transfers (from_id, to_id, amount, date, note, created_by, status, approved_by, approved_at)
      VALUES (${fromId}, ${toId}, ${amount}, ${date}, ${note}, ${me.id}, 'approved', ${me.id}, now())`;
    refreshAll();
    return { ok: "Pul ko'chirildi." };
  }
  // Xodim: faqat asosiy kassalarga, tasdiqlangandan keyin o'tadi
  if (to.owner_role === "staff") return { error: "Faqat asosiy kassalarga ko'chirish mumkin." };
  const available = from.balance - from.pending_out;
  if (amount > available)
    return { error: `Kassada yetarli pul yo'q. Ko'chirish mumkin: ${formatMoney(Math.max(available, 0))}.` };
  await sql`
    INSERT INTO cash_transfers (from_id, to_id, amount, date, note, created_by, status)
    VALUES (${fromId}, ${toId}, ${amount}, ${date}, ${note}, ${me.id}, 'pending')`;
  refreshAll();
  return { ok: "Ko'chirish yuborildi. Tasdiqlangandan keyin pul o'tadi." };
}

/** O'tkazmani tasdiqlash/rad etish: egasi yoki qabul qiluvchi kassaning kassiri (sherik). */
async function decideTransfer(fd: FormData, status: "approved" | "rejected") {
  const me = await requireUser();
  const perms = permsOf(me);
  if (!perms.isManager) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [x] = await sql<{ to_owner: number | null }[]>`
    SELECT k.owner_id AS to_owner FROM cash_transfers x JOIN cashboxes k ON k.id = x.to_id
    WHERE x.id = ${id} AND x.status = 'pending'`;
  if (!x) return;
  if (!perms.isOwner && x.to_owner !== me.id) return;
  await sql`UPDATE cash_transfers SET status = ${status}, approved_by = ${me.id}, approved_at = now()
    WHERE id = ${id} AND status = 'pending'`;
  refreshAll();
}

export async function approveTransferAction(fd: FormData) {
  await decideTransfer(fd, "approved");
}

export async function rejectTransferAction(fd: FormData) {
  await decideTransfer(fd, "rejected");
}

/** Boshqaruvchi istalgan o'tkazmani, xodim faqat o'zining kutilayotganini o'chira oladi. */
export async function deleteTransferAction(fd: FormData) {
  const me = await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  if (permsOf(me).isManager) await sql`DELETE FROM cash_transfers WHERE id = ${id}`;
  else await sql`DELETE FROM cash_transfers WHERE id = ${id} AND created_by = ${me.id} AND status = 'pending'`;
  refreshAll();
}

export async function addCashboxAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.manageStaff))) return { error: NO_ACCESS };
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
  if (!(await allowed((p) => p.manageStaff))) return { error: NO_ACCESS };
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
  if (!(await allowed((p) => p.manageStaff))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [{ count }] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM cashboxes WHERE NOT archived`;
  if (count <= 1) return;
  const boxes = await listCashboxes();
  const box = boxes.find((b) => b.id === id);
  if (!box || box.is_main || box.balance !== 0) return;
  if (box.used > 0) await sql`UPDATE cashboxes SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM cashboxes WHERE id = ${id}`;
  refreshAll();
}

/* ---------------- Sozlamalar: turlar ---------------- */

export async function addCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.manageStaff))) return { error: NO_ACCESS };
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

export async function setBonusPercentAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.manageStaff))) return { error: NO_ACCESS };
  const id = Number(str(fd, "id"));
  const raw = str(fd, "bonus_percent").replace(",", ".");
  const pct = raw === "" ? 0 : Number(raw);
  if (!Number.isInteger(id)) return { error: "Tur topilmadi." };
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return { error: "Foiz 0 dan 100 gacha bo'lsin." };
  const sql = await db();
  await sql`UPDATE categories SET bonus_percent = ${Math.round(pct * 100) / 100} WHERE id = ${id} AND kind = 'income'`;
  refreshAll();
  return { ok: "Saqlandi." };
}

/** Ishlatilgan tur arxivlanadi (eski yozuvlar saqlanib qoladi), ishlatilmagani o'chiriladi. */
export async function deleteCategoryAction(fd: FormData) {
  if (!(await allowed((p) => p.manageStaff))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [used] = await sql`SELECT 1 FROM transactions WHERE category_id = ${id} LIMIT 1`;
  if (used) await sql`UPDATE categories SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM categories WHERE id = ${id}`;
  refreshAll();
}

export async function addPaymentTypeAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.manageStaff))) return { error: NO_ACCESS };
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
  if (!(await allowed((p) => p.manageStaff))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [used] = await sql`SELECT 1 FROM transactions WHERE payment_type_id = ${id} LIMIT 1`;
  if (used) await sql`UPDATE payment_types SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM payment_types WHERE id = ${id}`;
  refreshAll();
}

/* ---------------- Xodimlar va foydalanuvchilar ---------------- */

function validateUser(name: string, username: string, password: string): string | null {
  if (!name) return "Ismni kiriting.";
  if (name.length > 60) return "Ism juda uzun.";
  if (!/^[a-z0-9_.]{3,30}$/.test(username))
    return "Login 3–30 belgidan iborat bo'lsin: lotin harflari, raqam, _ yoki .";
  if (password.length < 6) return "Parol kamida 6 belgidan iborat bo'lsin.";
  return null;
}

const flag = (fd: FormData, k: string) => fd.get(k) === "on";

async function upsertSalary(userId: number, amount: number, fromMonth: string) {
  const sql = await db();
  await sql`
    INSERT INTO staff_salaries (user_id, amount, from_month) VALUES (${userId}, ${amount}, ${fromMonth})
    ON CONFLICT (user_id, from_month) DO UPDATE SET amount = EXCLUDED.amount`;
}

/** Xodimga kassa ochadi (yo'q bo'lsa). */
async function ensureStaffCashbox(userId: number, name: string) {
  const sql = await db();
  const [has] = await sql`SELECT 1 FROM cashboxes WHERE owner_id = ${userId} AND NOT archived`;
  if (!has) await sql`INSERT INTO cashboxes (name, owner_id) VALUES (${`${name} kassasi`}, ${userId})`;
}

export async function addUserAction(_: FormState, fd: FormData): Promise<FormState> {
  const ok = await allowed((p) => p.manageStaff);
  if (!ok) return { error: NO_ACCESS };
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const role = str(fd, "role") === "partner" ? "partner" : "staff";
  const phone = str(fd, "phone").slice(0, 40);
  const position = str(fd, "position").slice(0, 60);
  const hiredOn = str(fd, "hired_on") || new Date().toISOString().slice(0, 10);
  const fixRaw = str(fd, "fix");
  const fix = fixRaw ? parseAmount(fixRaw) : 0;
  const err = validateUser(name, username, password);
  if (err) return { error: err };
  if (role === "partner" && !ok.perms.isOwner) return { error: "Sherikni faqat tizim egasi qo'sha oladi." };
  if (!isValidDate(hiredOn)) return { error: "Ishga kirgan sanani to'g'ri kiriting." };
  if (fix === null) return { error: "Fix oylik summasini to'g'ri kiriting." };

  const sql = await db();
  const hash = await bcrypt.hash(password, 10);
  const full = role === "partner";
  const rows = await sql<{ id: number }[]>`
    INSERT INTO users (name, username, password_hash, role, phone, position, hired_on,
      can_expense, view_all, view_total, manage_staff)
    VALUES (${name}, ${username}, ${hash}, ${role}, ${phone}, ${position}, ${hiredOn}, ${full}, ${full}, ${full}, false)
    ON CONFLICT (username) DO NOTHING RETURNING id`;
  if (rows.length === 0) return { error: "Bu login band." };
  const id = rows[0].id;
  if (role === "staff") {
    await ensureStaffCashbox(id, name);
    await upsertSalary(id, fix, hiredOn.slice(0, 7));
  }
  refreshAll();
  return { ok: role === "staff" ? `${name} qo'shildi va unga kassa ochildi.` : `${name} qo'shildi.` };
}

export async function updateUserAction(_: FormState, fd: FormData): Promise<FormState> {
  const ok = await allowed((p) => p.manageStaff);
  if (!ok) return { error: NO_ACCESS };
  const { user: me, perms } = ok;
  const id = Number(str(fd, "id"));
  const sql = await db();
  const [target] = await sql<{ role: string }[]>`SELECT role FROM users WHERE id = ${id}`;
  if (!target) return { error: "Foydalanuvchi topilmadi." };
  if (target.role === "owner" && id !== me.id) return { error: NO_ACCESS };
  if (!perms.isOwner && target.role !== "staff") return { error: "Faqat xodimlarni tahrirlay olasiz." };

  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const phone = str(fd, "phone").slice(0, 40);
  const position = str(fd, "position").slice(0, 60);
  const hiredOn = str(fd, "hired_on");
  const err = validateUser(name, username, password || "xxxxxx");
  if (err) return { error: err };
  if (!isValidDate(hiredOn)) return { error: "Ishga kirgan sanani to'g'ri kiriting." };
  const [dup] = await sql`SELECT 1 FROM users WHERE username = ${username} AND id <> ${id}`;
  if (dup) return { error: "Bu login band." };

  let role = target.role;
  if (perms.isOwner && target.role !== "owner") role = str(fd, "role") === "partner" ? "partner" : "staff";

  await sql`UPDATE users SET name = ${name}, username = ${username}, phone = ${phone}, position = ${position},
    hired_on = ${hiredOn}, role = ${role} WHERE id = ${id}`;
  if (password) {
    const hash = await bcrypt.hash(password, 10);
    await sql`UPDATE users SET password_hash = ${hash}, can_login = true WHERE id = ${id}`;
  }
  // Ruxsatlar (egasiniki o'zgarmaydi; xodim qo'shish ruxsatini faqat egasi beradi)
  if (role !== "owner") {
    const manage = perms.isOwner ? flag(fd, "manage_staff") : undefined;
    await sql`UPDATE users SET can_expense = ${flag(fd, "can_expense")}, view_all = ${flag(fd, "view_all")},
      view_total = ${flag(fd, "view_total")} ${manage === undefined ? sql`` : sql`, manage_staff = ${manage}`}
      WHERE id = ${id}`;
  }
  if (role === "staff") await ensureStaffCashbox(id, name);
  refreshAll();
  return { ok: "Saqlandi." };
}

export async function setSalaryAction(_: FormState, fd: FormData): Promise<FormState> {
  const ok = await allowed((p) => p.manageStaff);
  if (!ok) return { error: NO_ACCESS };
  const id = Number(str(fd, "id"));
  const amountRaw = str(fd, "amount").replace(/[^\d]/g, "");
  const amount = amountRaw === "" ? null : Number(amountRaw);
  const fromMonth = str(fd, "from_month") || currentMonth();
  if (amount === null || !Number.isSafeInteger(amount)) return { error: "Summani kiriting." };
  if (!isValidMonth(fromMonth)) return { error: "Oyni to'g'ri tanlang." };
  const sql = await db();
  const [u] = await sql`SELECT 1 FROM users WHERE id = ${id} AND role = 'staff'`;
  if (!u) return { error: "Xodim topilmadi." };
  await upsertSalary(id, amount, fromMonth);
  refreshAll();
  return { ok: "Fix oylik saqlandi." };
}

export async function deleteSalaryAction(fd: FormData) {
  if (!(await allowed((p) => p.manageStaff))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM staff_salaries WHERE id = ${id}`;
  refreshAll();
}

export async function deleteUserAction(fd: FormData) {
  const ok = await allowed((p) => p.manageStaff);
  if (!ok) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id === ok.user.id) return;
  const sql = await db();
  const [t] = await sql<{ role: string }[]>`SELECT role FROM users WHERE id = ${id}`;
  if (!t || t.role === "owner") return;
  if (!ok.perms.isOwner && t.role !== "staff") return;
  // Nomida qarz bor foydalanuvchini o'chirib bo'lmaydi
  const [hasDebt] = await sql`SELECT 1 FROM debts WHERE borrower_id = ${id} LIMIT 1`;
  if (hasDebt) return;
  if (t.role === "staff") {
    const [acc] = await getStaffAccounts(id);
    const boxes = await listCashboxes();
    const own = boxes.filter((b) => b.owner_id === id);
    // Kassasida pul qolgan yoki hisobi yopilmagan xodimni o'chirib bo'lmaydi
    if (own.some((b) => b.balance !== 0 || b.pending_out !== 0) || (acc && acc.balance !== 0)) return;
    for (const b of own) {
      if (b.used > 0) await sql`UPDATE cashboxes SET archived = true WHERE id = ${b.id}`;
      else await sql`DELETE FROM cashboxes WHERE id = ${b.id}`;
    }
  }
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
  const ok = await allowed((p) => p.isManager);
  if (!ok) return { error: NO_ACCESS };
  const me = ok.user;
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
  const ok = await allowed((p) => p.isManager);
  if (!ok) return { error: NO_ACCESS };
  const me = ok.user;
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
  if (!(await allowed((p) => p.isManager))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM debts WHERE id = ${id}`;
  refreshAll();
}

export async function deleteDebtPaymentAction(fd: FormData) {
  if (!(await allowed((p) => p.isManager))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  await sql`DELETE FROM debt_payments WHERE id = ${id}`;
  refreshAll();
}

/* ---------------- Xarajatlar kalendari (faqat reja, kassaga yozilmaydi) ---------------- */

export async function addExpenseTypeAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowed((p) => p.isManager))) return { error: NO_ACCESS };
  const name = str(fd, "name");
  if (!name) return { error: "Nomini kiriting." };
  if (name.length > 60) return { error: "Nomi juda uzun." };
  const sql = await db();
  const [dup] = await sql`SELECT 1 FROM expense_types WHERE lower(name) = lower(${name}) AND NOT archived`;
  if (dup) return { error: "Bu tur ro'yxatda bor." };
  await sql`INSERT INTO expense_types (name) VALUES (${name})`;
  refreshAll();
  return { ok: "Tur qo'shildi." };
}

export async function deleteExpenseTypeAction(fd: FormData) {
  if (!(await allowed((p) => p.isManager))) return;
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [used] = await sql`SELECT 1 FROM planned_expenses WHERE type_id = ${id} LIMIT 1`;
  if (used) await sql`UPDATE expense_types SET archived = true WHERE id = ${id}`;
  else await sql`DELETE FROM expense_types WHERE id = ${id}`;
  refreshAll();
}

export async function savePlannedExpenseAction(_: FormState, fd: FormData): Promise<FormState> {
  const ok = await allowed((p) => p.isManager);
  if (!ok) return { error: NO_ACCESS };
  const id = Number(str(fd, "id")) || null;
  const title = str(fd, "title");
  const amount = parseAmount(str(fd, "amount"));
  const ownerId = Number(str(fd, "owner_id")) || null;
  const typeId = Number(str(fd, "type_id")) || null;
  const recurrence = str(fd, "recurrence") === "monthly" ? "monthly" : "once";
  const dueDate = str(fd, "due_date");
  const note = str(fd, "note");
  if (!title) return { error: "Xarajat nomini kiriting." };
  if (title.length > 100) return { error: "Nomi juda uzun." };
  if (amount === null) return { error: "Summani to'g'ri kiriting." };
  if (!isValidDate(dueDate)) return { error: "Sanani tanlang." };
  if (note.length > 500) return { error: "Izoh juda uzun." };
  if (!ownerId) return { error: "Kimga tegishli ekanini tanlang." };
  const sql = await db();
  const [o] = await sql`SELECT 1 FROM expense_owners WHERE id = ${ownerId}`;
  if (!o) return { error: "Kimga tegishli ekanini tanlang." };
  if (typeId) {
    const [t] = await sql`SELECT 1 FROM expense_types WHERE id = ${typeId}`;
    if (!t) return { error: "Xarajat turi topilmadi." };
  }
  if (id) {
    const [u] = await sql`
      UPDATE planned_expenses SET title = ${title}, amount = ${amount}, owner_id = ${ownerId}, type_id = ${typeId},
        recurrence = ${recurrence}, due_date = ${dueDate}, note = ${note}
      WHERE id = ${id} RETURNING id`;
    if (!u) return { error: "Xarajat topilmadi." };
  } else {
    await sql`
      INSERT INTO planned_expenses (title, amount, owner_id, type_id, recurrence, due_date, note, created_by)
      VALUES (${title}, ${amount}, ${ownerId}, ${typeId}, ${recurrence}, ${dueDate}, ${note}, ${ok.user.id})`;
  }
  refreshAll();
  return { ok: id ? "Saqlandi." : "Xarajat kalendarga qo'shildi." };
}

/** Ptichka: xarajatni shu oy uchun "yopildi" deb belgilash yoki belgini olib tashlash. */
export async function togglePlannedExpenseAction(fd: FormData) {
  const ok = await allowed((p) => p.isManager);
  if (!ok) return;
  const planId = Number(fd.get("plan_id"));
  const month = String(fd.get("month") ?? "");
  if (!Number.isInteger(planId) || !isValidMonth(month)) return;
  const sql = await db();
  const [removed] = await sql`DELETE FROM planned_expense_payments WHERE plan_id = ${planId} AND month = ${month} RETURNING id`;
  if (!removed) {
    const [plan] = await sql<{ amount: number }[]>`SELECT amount::float8 AS amount FROM planned_expenses WHERE id = ${planId}`;
    if (!plan) return;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date());
    await sql`
      INSERT INTO planned_expense_payments (plan_id, month, amount, paid_on, paid_by)
      VALUES (${planId}, ${month}, ${plan.amount}, ${today}, ${ok.user.id}) ON CONFLICT DO NOTHING`;
  }
  refreshAll();
}

/** Bir martalik xarajat o'chiriladi; har oylik xarajat tanlangan oydan boshlab to'xtatiladi. */
export async function stopPlannedExpenseAction(fd: FormData) {
  if (!(await allowed((p) => p.isManager))) return;
  const id = Number(fd.get("id"));
  const month = String(fd.get("month") ?? "");
  if (!Number.isInteger(id)) return;
  const sql = await db();
  const [p] = await sql<{ recurrence: string; start: string }[]>`
    SELECT recurrence, to_char(due_date, 'YYYY-MM') AS start FROM planned_expenses WHERE id = ${id}`;
  if (!p) return;
  if (p.recurrence === "once" || !isValidMonth(month) || month <= p.start) {
    await sql`DELETE FROM planned_expenses WHERE id = ${id}`;
  } else {
    const [y, m] = month.split("-").map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const endMonth = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
    await sql`UPDATE planned_expenses SET end_month = ${endMonth} WHERE id = ${id}`;
    await sql`DELETE FROM planned_expense_payments WHERE plan_id = ${id} AND month > ${endMonth}`;
  }
  refreshAll();
}
