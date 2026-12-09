import "server-only";
import { db } from "./db";
import { monthRange, shiftMonth } from "./format";

export type Kind = "income" | "expense";

export type Category = { id: number; name: string; kind: Kind; used: number };
export type PaymentType = { id: number; name: string; used: number };
export type UserRow = { id: number; name: string; username: string; created_at: string; debts: number };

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
  cashbox_id: number;
  cashbox: string;
  counterparty: string;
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
    SELECT id, name, username, to_char(created_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS created_at,
      (SELECT count(*)::int FROM debts d WHERE d.borrower_id = users.id) AS debts
    FROM users ORDER BY id`;
}

export type TxFilter = { month: string; kind?: Kind; categoryId?: number; paymentTypeId?: number };

export async function listTransactions(f: TxFilter): Promise<Transaction[]> {
  const sql = await db();
  const { start, end } = monthRange(f.month);
  return sql<Transaction[]>`
    SELECT t.id, t.kind, t.amount::float8 AS amount, to_char(t.date, 'YYYY-MM-DD') AS date, t.note,
      t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name,
      t.cashbox_id, k.name AS cashbox, t.counterparty
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN payment_types p ON p.id = t.payment_type_id
    LEFT JOIN users u ON u.id = t.user_id
    LEFT JOIN cashboxes k ON k.id = t.cashbox_id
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
      t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name,
      t.cashbox_id, k.name AS cashbox, t.counterparty
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN payment_types p ON p.id = t.payment_type_id
    LEFT JOIN users u ON u.id = t.user_id
    LEFT JOIN cashboxes k ON k.id = t.cashbox_id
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
  debtOutstanding: number;
  debtBorrowed: number;
  debtRepaid: number;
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

  const [totals, prevTotals, balanceRows, monthlyRows, incomeByCategory, expenseByCategory, byPaymentType, recent, debt] =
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
          t.category_id, c.name AS category, t.payment_type_id, p.name AS payment_type, u.name AS user_name,
      t.cashbox_id, k.name AS cashbox, t.counterparty
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        JOIN payment_types p ON p.id = t.payment_type_id
        LEFT JOIN users u ON u.id = t.user_id
    LEFT JOIN cashboxes k ON k.id = t.cashbox_id
        WHERE t.date >= ${start} AND t.date < ${end}
        ORDER BY t.date DESC, t.id DESC LIMIT 6`,
      getDebtSummary(month),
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
    // Kassadagi pul = kirim − chiqim + olingan qarz − qaytarilgan qarz
    balance: balanceRows[0].balance + debt.outstanding,
    debtOutstanding: debt.outstanding,
    debtBorrowed: debt.borrowed,
    debtRepaid: debt.repaid,
    monthly,
    incomeByCategory,
    expenseByCategory,
    byPaymentType,
    recent,
  };
}

/* ---------------- Qarzlar ---------------- */

export type DebtPayment = { id: number; amount: number; date: string; note: string; user_name: string | null; cashbox: string | null };

export type Debt = {
  id: number;
  lender: string;
  borrower_id: number;
  borrower: string;
  amount: number;
  paid: number;
  remaining: number;
  date: string;
  due_date: string | null;
  note: string;
  created_by_name: string | null;
  cashbox: string | null;
  payments: DebtPayment[];
};

export async function listDebts(): Promise<Debt[]> {
  const sql = await db();
  const debts = await sql<Omit<Debt, "payments">[]>`
    SELECT d.id, d.lender, d.borrower_id, b.name AS borrower, d.amount::float8 AS amount,
      coalesce(p.paid, 0)::float8 AS paid, (d.amount - coalesce(p.paid, 0))::float8 AS remaining,
      to_char(d.date, 'YYYY-MM-DD') AS date, to_char(d.due_date, 'YYYY-MM-DD') AS due_date,
      d.note, c.name AS created_by_name, k.name AS cashbox
    FROM debts d
    LEFT JOIN cashboxes k ON k.id = d.cashbox_id
    JOIN users b ON b.id = d.borrower_id
    LEFT JOIN users c ON c.id = d.created_by
    LEFT JOIN (SELECT debt_id, sum(amount) AS paid FROM debt_payments GROUP BY debt_id) p ON p.debt_id = d.id
    ORDER BY (d.amount - coalesce(p.paid, 0)) = 0, d.date DESC, d.id DESC`;
  const payments = await sql<(DebtPayment & { debt_id: number })[]>`
    SELECT dp.id, dp.debt_id, dp.amount::float8 AS amount, to_char(dp.date, 'YYYY-MM-DD') AS date, dp.note,
      u.name AS user_name, k.name AS cashbox
    FROM debt_payments dp LEFT JOIN users u ON u.id = dp.created_by
    LEFT JOIN cashboxes k ON k.id = dp.cashbox_id
    ORDER BY dp.date, dp.id`;
  return debts.map((d) => ({ ...d, payments: payments.filter((p) => p.debt_id === d.id) }));
}

/** Oy oxiriga qadar qaytarilmagan qarz va oy ichidagi qarz harakati. */
export async function getDebtSummary(month: string) {
  const sql = await db();
  const { start, end } = monthRange(month);
  const [row] = await sql<{ outstanding: number; borrowed: number; repaid: number }[]>`
    SELECT
      (coalesce((SELECT sum(amount) FROM debts WHERE date < ${end}), 0)
        - coalesce((SELECT sum(amount) FROM debt_payments WHERE date < ${end}), 0))::float8 AS outstanding,
      coalesce((SELECT sum(amount) FROM debts WHERE date >= ${start} AND date < ${end}), 0)::float8 AS borrowed,
      coalesce((SELECT sum(amount) FROM debt_payments WHERE date >= ${start} AND date < ${end}), 0)::float8 AS repaid`;
  return row;
}

/* ---------------- Kassalar ---------------- */

export type Cashbox = {
  id: number;
  name: string;
  owner_id: number | null;
  owner_name: string | null;
  balance: number;
  used: number;
};

/** Kassalar va ularning hozirgi qoldig'i (kirim − chiqim ± ko'chirishlar ± qarzlar). */
export async function listCashboxes(): Promise<Cashbox[]> {
  const sql = await db();
  return sql<Cashbox[]>`
    SELECT k.id, k.name, k.owner_id, u.name AS owner_name,
      (coalesce((SELECT sum(CASE WHEN kind = 'income' THEN amount ELSE -amount END) FROM transactions WHERE cashbox_id = k.id), 0)
        + coalesce((SELECT sum(amount) FROM cash_transfers WHERE to_id = k.id), 0)
        - coalesce((SELECT sum(amount) FROM cash_transfers WHERE from_id = k.id), 0)
        + coalesce((SELECT sum(amount) FROM debts WHERE cashbox_id = k.id), 0)
        - coalesce((SELECT sum(amount) FROM debt_payments WHERE cashbox_id = k.id), 0))::float8 AS balance,
      ((SELECT count(*) FROM transactions WHERE cashbox_id = k.id)
        + (SELECT count(*) FROM cash_transfers WHERE k.id IN (from_id, to_id))
        + (SELECT count(*) FROM debts WHERE cashbox_id = k.id)
        + (SELECT count(*) FROM debt_payments WHERE cashbox_id = k.id))::int AS used
    FROM cashboxes k LEFT JOIN users u ON u.id = k.owner_id
    WHERE NOT k.archived
    ORDER BY k.id`;
}

/** Kassa jadvalidagi bitta qator: kirim/chiqim, ko'chirish yoki qarz harakati. */
export type LedgerRow = {
  key: string;
  type: "income" | "expense" | "transfer" | "debt_in" | "debt_out";
  id: number;
  date: string;
  time: string;
  who: string;
  amount: number;
  category: string;
  cashbox: string;
  cashbox_id: number | null;
  to_cashbox: string | null;
  to_cashbox_id: number | null;
  payment_type: string;
  note: string;
  user_name: string | null;
};

export type LedgerFilter = TxFilter & { cashboxId?: number; q?: string };

export async function listLedger(f: LedgerFilter): Promise<LedgerRow[]> {
  const sql = await db();
  const { start, end } = monthRange(f.month);
  const q = f.q?.trim() ? `%${f.q.trim().replace(/[\\%_]/g, (m) => "\\" + m)}%` : null;
  // Tur / yo'nalish / to'lov usuli bo'yicha filtr faqat kirim-chiqimlarga tegishli
  const onlyTx = Boolean(f.kind || f.categoryId || f.paymentTypeId);
  const box = f.cashboxId ?? null;

  return sql<LedgerRow[]>`
    SELECT * FROM (
      SELECT 'tx' || t.id AS key, t.kind AS type, t.id, t.date, t.created_at,
        t.counterparty AS who, t.amount, c.name AS category, k.name AS cashbox, t.cashbox_id,
        NULL::text AS to_cashbox, NULL::int AS to_cashbox_id, p.name AS payment_type, t.note, u.name AS user_name
      FROM transactions t
      JOIN categories c ON c.id = t.category_id
      JOIN payment_types p ON p.id = t.payment_type_id
      LEFT JOIN cashboxes k ON k.id = t.cashbox_id
      LEFT JOIN users u ON u.id = t.user_id
      WHERE t.date >= ${start} AND t.date < ${end}
        ${box ? sql`AND t.cashbox_id = ${box}` : sql``}
        ${f.kind ? sql`AND t.kind = ${f.kind}` : sql``}
        ${f.categoryId ? sql`AND t.category_id = ${f.categoryId}` : sql``}
        ${f.paymentTypeId ? sql`AND t.payment_type_id = ${f.paymentTypeId}` : sql``}
        ${q ? sql`AND (t.note ILIKE ${q} OR t.counterparty ILIKE ${q} OR c.name ILIKE ${q})` : sql``}
      ${onlyTx ? sql`` : sql`
      UNION ALL
      SELECT 'tr' || x.id, 'transfer', x.id, x.date, x.created_at,
        '', x.amount, 'Ko''chirish', a.name, x.from_id, b.name, x.to_id, '', x.note, u.name
      FROM cash_transfers x
      JOIN cashboxes a ON a.id = x.from_id
      JOIN cashboxes b ON b.id = x.to_id
      LEFT JOIN users u ON u.id = x.created_by
      WHERE x.date >= ${start} AND x.date < ${end}
        ${box ? sql`AND ${box} IN (x.from_id, x.to_id)` : sql``}
        ${q ? sql`AND (x.note ILIKE ${q} OR 'ko''chirish' ILIKE ${q})` : sql``}
      UNION ALL
      SELECT 'di' || d.id, 'debt_in', d.id, d.date, d.created_at,
        d.lender, d.amount, 'Qarz olindi', k.name, d.cashbox_id, NULL, NULL, '', d.note, u.name
      FROM debts d
      LEFT JOIN cashboxes k ON k.id = d.cashbox_id
      LEFT JOIN users u ON u.id = d.created_by
      WHERE d.date >= ${start} AND d.date < ${end}
        ${box ? sql`AND d.cashbox_id = ${box}` : sql``}
        ${q ? sql`AND (d.note ILIKE ${q} OR d.lender ILIKE ${q} OR 'qarz' ILIKE ${q})` : sql``}
      UNION ALL
      SELECT 'do' || dp.id, 'debt_out', dp.id, dp.date, dp.created_at,
        d.lender, dp.amount, 'Qarz qaytarildi', k.name, dp.cashbox_id, NULL, NULL, '', dp.note, u.name
      FROM debt_payments dp
      JOIN debts d ON d.id = dp.debt_id
      LEFT JOIN cashboxes k ON k.id = dp.cashbox_id
      LEFT JOIN users u ON u.id = dp.created_by
      WHERE dp.date >= ${start} AND dp.date < ${end}
        ${box ? sql`AND dp.cashbox_id = ${box}` : sql``}
        ${q ? sql`AND (dp.note ILIKE ${q} OR d.lender ILIKE ${q} OR 'qarz' ILIKE ${q})` : sql``}
      `}
    ) r
    ORDER BY r.date DESC, r.created_at DESC
  `.then((rows) =>
    rows.map((r) => {
      const raw = r as unknown as LedgerRow & { date: Date | string; created_at: Date; amount: string | number };
      return {
        ...r,
        amount: Number(raw.amount),
        date: typeof raw.date === "string" ? raw.date.slice(0, 10) : isoDate(raw.date),
        time: timeHM(raw.created_at),
      };
    }),
  );
}

function isoDate(d: Date) {
  // DATE ustuni UTC yarim tunda keladi
  return d.toISOString().slice(0, 10);
}

function timeHM(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

/* ---------------- Kirim-chiqim tahlili ---------------- */

export type FlowFilter = {
  from: string;
  to: string;
  incomeCats: number[];
  expenseCats: number[];
  cashboxId?: number;
};

export type FlowData = {
  income: number;
  expense: number;
  incomeCount: number;
  expenseCount: number;
  incomeByCategory: Breakdown[];
  expenseByCategory: Breakdown[];
};

/** Sana oralig'i (ikkala chet ham kiradi), tanlangan kirim/chiqim turlari va kassa bo'yicha. */
export async function getFlows(f: FlowFilter): Promise<FlowData> {
  const sql = await db();
  const rows = await sql<(Breakdown & { kind: Kind })[]>`
    SELECT t.kind, c.name, sum(t.amount)::float8 AS total, count(*)::int AS count
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.date >= ${f.from} AND t.date <= ${f.to}
      ${f.cashboxId ? sql`AND t.cashbox_id = ${f.cashboxId}` : sql``}
      AND (
        (t.kind = 'income' ${f.incomeCats.length ? sql`AND t.category_id IN ${sql(f.incomeCats)}` : sql``})
        OR (t.kind = 'expense' ${f.expenseCats.length ? sql`AND t.category_id IN ${sql(f.expenseCats)}` : sql``})
      )
    GROUP BY t.kind, c.id, c.name
    ORDER BY total DESC`;
  const inc = rows.filter((r) => r.kind === "income").map(({ name, total, count }) => ({ name, total, count }));
  const exp = rows.filter((r) => r.kind === "expense").map(({ name, total, count }) => ({ name, total, count }));
  const sum = (xs: Breakdown[], k: "total" | "count") => xs.reduce((a, x) => a + x[k], 0);
  return {
    income: sum(inc, "total"),
    expense: sum(exp, "total"),
    incomeCount: sum(inc, "count"),
    expenseCount: sum(exp, "count"),
    incomeByCategory: inc,
    expenseByCategory: exp,
  };
}

/** Kirim-chiqim sahifasi uchun barcha turlar (arxivlanganlari ham, eski yozuvlar uchun). */
export async function listAllCategories(): Promise<(Category & { archived: boolean })[]> {
  const sql = await db();
  return sql<(Category & { archived: boolean })[]>`
    SELECT c.id, c.name, c.kind, c.archived,
      (SELECT count(*)::int FROM transactions t WHERE t.category_id = c.id) AS used
    FROM categories c
    WHERE NOT c.archived OR EXISTS (SELECT 1 FROM transactions t WHERE t.category_id = c.id)
    ORDER BY c.kind, c.archived, c.name`;
}
