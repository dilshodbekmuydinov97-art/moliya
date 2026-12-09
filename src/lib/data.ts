import "server-only";
import { db } from "./db";
import { monthRange, shiftMonth } from "./format";

export type Kind = "income" | "expense";

export type Category = { id: number; name: string; kind: Kind; used: number };
export type PaymentType = { id: number; name: string; used: number };
export type UserRow = { id: number; name: string; username: string; created_at: string };

export type Transaction = {
  id: number;
  kind: Kind;
  amount: number;
  date: string;
  note: string;
  category_id: number;
  category: string;
  payment_type_id: number;
  payment_type: string;
  user_name: string | null;
};

export async function listCategories(): Promise<Category[]> {
  const sql = await db();
  return sql<Category[]>`
    SELECT c.id, c.name, c.kind,
      (SELECT count(*)::int FROM transactions t WHERE t.category_id = c.id) AS used
    FROM categories c
    WHERE NOT c.archived
    ORDER BY c.kind, c.name`;
}

export async function listPaymentTypes(): Promise<PaymentType[]> {
  const sql = await db();
  return sql<PaymentType[]>`
    SELECT p.id, p.name,
      (SELECT count(*)::int FROM transactions t WHERE t.payment_type_id = p.id) AS used
    FROM payment_types p
    WHERE NOT p.archived
    ORDER BY p.id`;
}

export async function listUsers(): Promise<UserRow[]> {
  const sql = await db();
  return sql<UserRow[]>`
    SELECT id, name, username, to_char(created_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS created_at
    FROM users ORDER BY id`;
}

export type TxFilter = { month: string; kind?: Kind; categoryId?: number; paymentTypeId?: number };

export async function listTransactions(f: TxFilter): Promise<Transaction[]> {
  const sql = await db();
  const { start, end } = monthRange(f.month);
  return sql<Transaction[]>`
    SELECT t.id, t.kind, t.amount::float8 AS amount, to_char(t.date, 'YYYY-MM-DD') AS date, t.note,
      t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN payment_types p ON p.id = t.payment_type_id
    LEFT JOIN users u ON u.id = t.user_id
    WHERE t.date >= ${start} AND t.date < ${end}
      ${f.kind ? sql`AND t.kind = ${f.kind}` : sql``}
      ${f.categoryId ? sql`AND t.category_id = ${f.categoryId}` : sql``}
      ${f.paymentTypeId ? sql`AND t.payment_type_id = ${f.paymentTypeId}` : sql``}
    ORDER BY t.date DESC, t.id DESC`;
}

export async function getTransaction(id: number): Promise<Transaction | null> {
  const sql = await db();
  const [row] = await sql<Transaction[]>`
    SELECT t.id, t.kind, t.amount::float8 AS amount, to_char(t.date, 'YYYY-MM-DD') AS date, t.note,
      t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN payment_types p ON p.id = t.payment_type_id
    LEFT JOIN users u ON u.id = t.user_id
    WHERE t.id = ${id}`;
  return row ?? null;
}

export type Breakdown = { name: string; total: number; count: number };

export type DashboardData = {
  income: number;
  expense: number;
  prevIncome: number;
  prevExpense: number;
  balance: number;
  incomeCount: number;
  expenseCount: number;
  monthly: { month: string; income: number; expense: number }[];
  incomeByCategory: Breakdown[];
  expenseByCategory: Breakdown[];
  byPaymentType: { name: string; income: number; expense: number }[];
  recent: Transaction[];
};

export async function getDashboard(month: string): Promise<DashboardData> {
  const sql = await db();
  const { start, end } = monthRange(month);
  const prev = monthRange(shiftMonth(month, -1));
  const firstOf12 = monthRange(shiftMonth(month, -11)).start;

  const [totals, prevTotals, balanceRows, monthlyRows, incomeByCategory, expenseByCategory, byPaymentType, recent] =
    await Promise.all([
      sql<{ income: number; expense: number; income_count: number; expense_count: number }[]>`
        SELECT
          coalesce(sum(amount) FILTER (WHERE kind = 'income'), 0)::float8 AS income,
          coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0)::float8 AS expense,
          count(*) FILTER (WHERE kind = 'income')::int AS income_count,
          count(*) FILTER (WHERE kind = 'expense')::int AS expense_count
        FROM transactions WHERE date >= ${start} AND date < ${end}`,
      sql<{ income: number; expense: number }[]>`
        SELECT
          coalesce(sum(amount) FILTER (WHERE kind = 'income'), 0)::float8 AS income,
          coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0)::float8 AS expense
        FROM transactions WHERE date >= ${prev.start} AND date < ${prev.end}`,
      sql<{ balance: number }[]>`
        SELECT coalesce(sum(CASE WHEN kind = 'income' THEN amount ELSE -amount END), 0)::float8 AS balance
        FROM transactions WHERE date < ${end}`,
      sql<{ month: string; income: number; expense: number }[]>`
        SELECT to_char(date_trunc('month', date), 'YYYY-MM') AS month,
          coalesce(sum(amount) FILTER (WHERE kind = 'income'), 0)::float8 AS income,
          coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0)::float8 AS expense
        FROM transactions WHERE date >= ${firstOf12} AND date < ${end}
        GROUP BY 1 ORDER BY 1`,
      sql<Breakdown[]>`
        SELECT c.name, sum(t.amount)::float8 AS total, count(*)::int AS count
        FROM transactions t JOIN categories c ON c.id = t.category_id
        WHERE t.kind = 'income' AND t.date >= ${start} AND t.date < ${end}
        GROUP BY c.name ORDER BY total DESC`,
      sql<Breakdown[]>`
        SELECT c.name, sum(t.amount)::float8 AS total, count(*)::int AS count
        FROM transactions t JOIN categories c ON c.id = t.category_id
        WHERE t.kind = 'expense' AND t.date >= ${start} AND t.date < ${end}
        GROUP BY c.name ORDER BY total DESC`,
      sql<{ name: string; income: number; expense: number }[]>`
        SELECT p.name,
          coalesce(sum(t.amount) FILTER (WHERE t.kind = 'income'), 0)::float8 AS income,
          coalesce(sum(t.amount) FILTER (WHERE t.kind = 'expense'), 0)::float8 AS expense
        FROM transactions t JOIN payment_types p ON p.id = t.payment_type_id
        WHERE t.date >= ${start} AND t.date < ${end}
        GROUP BY p.id, p.name ORDER BY p.id`,
      sql<Transaction[]>`
        SELECT t.id, t.kind, t.amount::float8 AS amount, to_char(t.date, 'YYYY-MM-DD') AS date, t.note,
          t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        JOIN payment_types p ON p.id = t.payment_type_id
        LEFT JOIN users u ON u.id = t.user_id
        WHERE t.date >= ${start} AND t.date < ${end}
        ORDER BY t.date DESC, t.id DESC LIMIT 6`,
    ]);

  // 12 oyni to'liq to'ldirish (bo'sh oylar 0 bilan)
  const byMonth = new Map(monthlyRows.map((r) => [r.month, r]));
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const m = shiftMonth(month, i - 11);
    const r = byMonth.get(m);
    return { month: m, income: r?.income ?? 0, expense: r?.expense ?? 0 };
  });

  return {
    income: totals[0].income,
    expense: totals[0].expense,
    incomeCount: totals[0].income_count,
    expenseCount: totals[0].expense_count,
    prevIncome: prevTotals[0].income,
    prevExpense: prevTotals[0].expense,
    balance: balanceRows[0].balance,
    monthly,
    incomeByCategory,
    expenseByCategory,
    byPaymentType,
    recent,
  };
}
