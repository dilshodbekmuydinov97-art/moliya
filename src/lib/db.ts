import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

const globalForDb = globalThis as unknown as {
  sql?: Sql;
  schemaReady?: Promise<void>;
};

function createClient(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL topilmadi. .env.local faylida yoki Vercel sozlamalarida DATABASE_URL ni kiriting.",
    );
  }
  const isLocal = /localhost|127\.0\.0\.1/.test(url);
  return postgres(url, {
    ssl: isLocal ? false : "require",
    max: isLocal ? 5 : 1,
    prepare: false,
    idle_timeout: 20,
    onnotice: () => {},
  });
}

export function getSql(): Sql {
  if (!globalForDb.sql) globalForDb.sql = createClient();
  return globalForDb.sql;
}

async function createSchema(sql: postgres.TransactionSql) {
  // Bir vaqtda ishga tushgan serverlar jadvallarni ikki marta yaratmasligi uchun
  await sql`SELECT pg_advisory_xact_lock(7319001)`;
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
      archived BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS payment_types (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      archived BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
      amount BIGINT NOT NULL CHECK (amount > 0),
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      payment_type_id INTEGER NOT NULL REFERENCES payment_types(id) ON DELETE RESTRICT,
      date DATE NOT NULL,
      note TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions (date)`;

  // Qarzlar: kimdandir olingan qarz (foydalanuvchilardan birining nomidan) va uning qaytarilishi
  await sql`
    CREATE TABLE IF NOT EXISTS debts (
      id SERIAL PRIMARY KEY,
      lender TEXT NOT NULL,
      borrower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      amount BIGINT NOT NULL CHECK (amount > 0),
      date DATE NOT NULL,
      due_date DATE,
      note TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS debt_payments (
      id SERIAL PRIMARY KEY,
      debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
      amount BIGINT NOT NULL CHECK (amount > 0),
      date DATE NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  const [{ count: catCount }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM categories`;
  if (catCount === 0) {
    const defaults = [
      { name: "Sotuv", kind: "income" },
      { name: "Xizmatlar", kind: "income" },
      { name: "Boshqa kirim", kind: "income" },
      { name: "Ijara", kind: "expense" },
      { name: "Ish haqi", kind: "expense" },
      { name: "Reklama", kind: "expense" },
      { name: "Kommunal to'lovlar", kind: "expense" },
      { name: "Boshqa chiqim", kind: "expense" },
    ];
    await sql`INSERT INTO categories ${sql(defaults, "name", "kind")}`;
  }

  const [{ count: ptCount }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM payment_types`;
  if (ptCount === 0) {
    const defaults = [
      { name: "Naqd" },
      { name: "Plastik karta" },
      { name: "Bank o'tkazmasi" },
    ];
    await sql`INSERT INTO payment_types ${sql(defaults, "name")}`;
  }
}

/** Jadvallar mavjudligini tekshiradi (har bir server jarayonida bir marta). */
export async function db(): Promise<Sql> {
  const sql = getSql();
  if (!globalForDb.schemaReady) {
    globalForDb.schemaReady = sql
      .begin((tx) => createSchema(tx))
      .then(() => undefined)
      .catch((err) => {
      globalForDb.schemaReady = undefined;
      throw err;
    });
  }
  await globalForDb.schemaReady;
  return sql;
}
