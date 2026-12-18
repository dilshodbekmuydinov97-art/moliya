import { db } from "./db";
import { monthRange, todayISO } from "./format";

export type ExpenseOwner = { id: number; name: string };
export type ExpenseType = { id: number; name: string; used: number };

export type ExpenseStatus = "paid" | "overdue" | "soon" | "upcoming";

export type CalendarItem = {
  plan_id: number;
  title: string;
  /** Rejadagi summa */
  planned: number;
  /** Hisobga olinadigan summa: yopilgan bo'lsa to'langani, aks holda rejadagisi */
  amount: number;
  owner_id: number | null;
  owner: string | null;
  type_id: number | null;
  type: string | null;
  recurrence: "once" | "monthly";
  /** Shu oydagi to'lov sanasi */
  due: string;
  note: string;
  status: ExpenseStatus;
  payment: { id: number; amount: number; paid_on: string } | null;
};

export type OwnerSummary = { owner_id: number | null; owner: string; total: number; paid: number; remaining: number; count: number };

export type CalendarMonth = {
  month: string;
  items: CalendarItem[];
  total: number;
  paid: number;
  remaining: number;
  overdue: { count: number; amount: number };
  byOwner: OwnerSummary[];
  byType: { type: string; total: number; count: number }[];
  /** Tushum rejasi: shu oy xarajatlarini yopish uchun kerakli tushum */
  needed: number;
  incomeActual: number;
  neededLeft: number;
  daysLeft: number;
  perDay: number;
};

export type PlannedExpense = {
  id: number;
  title: string;
  amount: number;
  owner_id: number | null;
  type_id: number | null;
  recurrence: "once" | "monthly";
  due_date: string;
  end_month: string | null;
  note: string;
};

function lastDay(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Oyma-oy takrorlanadigan xarajatning shu oydagi sanasi (31-sana qisqa oyda oxirgi kunga tushadi). */
function dueInMonth(dueDate: string, recurrence: string, month: string) {
  if (recurrence === "once") return dueDate;
  const day = Math.min(Number(dueDate.slice(8, 10)), lastDay(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

export async function listExpenseOwners(): Promise<ExpenseOwner[]> {
  const sql = await db();
  return sql<ExpenseOwner[]>`SELECT id, name FROM expense_owners WHERE NOT archived ORDER BY id`;
}

export async function listExpenseTypes(): Promise<ExpenseType[]> {
  const sql = await db();
  return sql<ExpenseType[]>`
    SELECT t.id, t.name, (SELECT count(*)::int FROM planned_expenses p WHERE p.type_id = t.id) AS used
    FROM expense_types t WHERE NOT t.archived ORDER BY t.id`;
}

export async function getPlannedExpense(id: number): Promise<PlannedExpense | null> {
  const sql = await db();
  const [p] = await sql<PlannedExpense[]>`
    SELECT id, title, amount::float8 AS amount, owner_id, type_id, recurrence,
      to_char(due_date, 'YYYY-MM-DD') AS due_date, end_month, note
    FROM planned_expenses WHERE id = ${id}`;
  return p ?? null;
}

/** Bir oyning xarajatlari, holati va shu oy uchun kerakli tushum. */
export async function getCalendar(month: string): Promise<CalendarMonth> {
  const sql = await db();
  const { start, end } = monthRange(month);
  const [plans, payments, [inc]] = await Promise.all([
    sql<(PlannedExpense & { owner: string | null; type: string | null })[]>`
      SELECT p.id, p.title, p.amount::float8 AS amount, p.owner_id, o.name AS owner, p.type_id, t.name AS type,
        p.recurrence, to_char(p.due_date, 'YYYY-MM-DD') AS due_date, p.end_month, p.note
      FROM planned_expenses p
      LEFT JOIN expense_owners o ON o.id = p.owner_id
      LEFT JOIN expense_types t ON t.id = p.type_id
      WHERE (p.recurrence = 'once' AND p.due_date >= ${start} AND p.due_date < ${end})
         OR (p.recurrence = 'monthly' AND to_char(p.due_date, 'YYYY-MM') <= ${month}
             AND (p.end_month IS NULL OR p.end_month >= ${month}))`,
    sql<{ id: number; plan_id: number; amount: number; paid_on: string }[]>`
      SELECT id, plan_id, amount::float8 AS amount, to_char(paid_on, 'YYYY-MM-DD') AS paid_on
      FROM planned_expense_payments WHERE month = ${month}`,
    sql<{ total: number }[]>`
      SELECT coalesce(sum(amount), 0)::float8 AS total FROM transactions
      WHERE kind = 'income' AND date >= ${start} AND date < ${end}`,
  ]);

  const today = todayISO();
  const soonLimit = addDays(today, 3);
  const items: CalendarItem[] = plans.map((p) => {
    const due = dueInMonth(p.due_date, p.recurrence, month);
    const pay = payments.find((x) => x.plan_id === p.id);
    const status: ExpenseStatus = pay ? "paid" : due < today ? "overdue" : due <= soonLimit ? "soon" : "upcoming";
    return {
      plan_id: p.id,
      title: p.title,
      planned: p.amount,
      amount: pay ? pay.amount : p.amount,
      owner_id: p.owner_id,
      owner: p.owner,
      type_id: p.type_id,
      type: p.type,
      recurrence: p.recurrence,
      due,
      note: p.note,
      status,
      payment: pay ? { id: pay.id, amount: pay.amount, paid_on: pay.paid_on } : null,
    };
  });
  items.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));

  const total = items.reduce((s, i) => s + i.amount, 0);
  const paid = items.filter((i) => i.payment).reduce((s, i) => s + i.amount, 0);
  const overdueItems = items.filter((i) => i.status === "overdue");

  const owners = new Map<string, OwnerSummary>();
  for (const i of items) {
    const key = String(i.owner_id ?? "none");
    const o = owners.get(key) ?? { owner_id: i.owner_id, owner: i.owner ?? "Belgilanmagan", total: 0, paid: 0, remaining: 0, count: 0 };
    o.total += i.amount;
    o.count += 1;
    if (i.payment) o.paid += i.amount;
    else o.remaining += i.amount;
    owners.set(key, o);
  }
  const byOwner = [...owners.values()].sort((a, b) => b.total - a.total);

  const types = new Map<string, { type: string; total: number; count: number }>();
  for (const i of items) {
    const k = i.type ?? "Boshqa";
    const t = types.get(k) ?? { type: k, total: 0, count: 0 };
    t.total += i.amount;
    t.count += 1;
    types.set(k, t);
  }
  const byType = [...types.values()].sort((a, b) => b.total - a.total);

  const needed = total;
  const incomeActual = inc.total;
  const neededLeft = Math.max(0, needed - incomeActual);
  const curMonth = today.slice(0, 7);
  const daysLeft = month === curMonth ? lastDay(month) - Number(today.slice(8, 10)) + 1 : month > curMonth ? lastDay(month) : 0;
  const perDay = daysLeft > 0 ? Math.ceil(neededLeft / daysLeft) : 0;

  return {
    month,
    items,
    total,
    paid,
    remaining: total - paid,
    overdue: { count: overdueItems.length, amount: overdueItems.reduce((s, i) => s + i.amount, 0) },
    byOwner,
    byType,
    needed,
    incomeActual,
    neededLeft,
    daysLeft,
    perDay,
  };
}
