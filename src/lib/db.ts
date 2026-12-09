import postgres from "postgres";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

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

  // Kassalar: har bir kassaning o'z qoldig'i bor, ular orasida pul ko'chirish mumkin
  await sql`
    CREATE TABLE IF NOT EXISTS cashboxes (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      archived BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS cash_transfers (
      id SERIAL PRIMARY KEY,
      from_id INTEGER NOT NULL REFERENCES cashboxes(id) ON DELETE RESTRICT,
      to_id INTEGER NOT NULL REFERENCES cashboxes(id) ON DELETE RESTRICT,
      amount BIGINT NOT NULL CHECK (amount > 0),
      date DATE NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CHECK (from_id <> to_id)
    )`;
  await sql`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS cashbox_id INTEGER REFERENCES cashboxes(id) ON DELETE RESTRICT`;
  await sql`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS counterparty TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE debts ADD COLUMN IF NOT EXISTS cashbox_id INTEGER REFERENCES cashboxes(id) ON DELETE RESTRICT`;
  await sql`ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS cashbox_id INTEGER REFERENCES cashboxes(id) ON DELETE RESTRICT`;
  await sql`CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, done_at TIMESTAMPTZ NOT NULL DEFAULT now())`;

  const [{ count: userCount }] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM users`;

  // Bir martalik: Muhammadqodirni foydalanuvchi sifatida qo'shish (kirish paroli yo'q,
  // amallarni boshqa foydalanuvchi bajaradi)
  const [mqDone] = await sql`SELECT 1 FROM app_meta WHERE key = 'seed_muhammadqodir'`;
  if (!mqDone && userCount > 0) {
    const [exists] = await sql`
      SELECT 1 FROM users WHERE username = 'muhammadqodir' OR name ILIKE '%qodir%'`;
    if (!exists) {
      const hash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
      await sql`
        INSERT INTO users (name, username, password_hash)
        VALUES ('Muhammadqodir', 'muhammadqodir', ${hash}) ON CONFLICT (username) DO NOTHING`;
    }
    await sql`INSERT INTO app_meta (key) VALUES ('seed_muhammadqodir') ON CONFLICT DO NOTHING`;
  }

  const [{ count: boxCount }] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM cashboxes`;
  if (boxCount === 0) {
    const [mq] = await sql<{ id: number }[]>`
      SELECT id FROM users WHERE name ILIKE '%qodir%' ORDER BY id LIMIT 1`;
    const [ds] = await sql<{ id: number }[]>`
      SELECT id FROM users WHERE name ILIKE '%dilshod%' ORDER BY id LIMIT 1`;
    const [first] = await sql<{ id: number }[]>`
      SELECT id FROM users WHERE id IS DISTINCT FROM ${mq?.id ?? null} ORDER BY id LIMIT 1`;
    await sql`
      INSERT INTO cashboxes (name, owner_id) VALUES
        ('Dilshodbek kassasi', ${ds?.id ?? first?.id ?? null}),
        ('Muhammadqodir kassasi', ${mq?.id ?? null})`;
  }
  // Kassasiz eski yozuvlar birinchi kassaga tegishli bo'ladi
  const [mainBox] = await sql<{ id: number }[]>`SELECT id FROM cashboxes ORDER BY archived, id LIMIT 1`;
  await sql`UPDATE transactions SET cashbox_id = ${mainBox.id} WHERE cashbox_id IS NULL`;
  await sql`UPDATE debts SET cashbox_id = ${mainBox.id} WHERE cashbox_id IS NULL`;
  await sql`UPDATE debt_payments SET cashbox_id = ${mainBox.id} WHERE cashbox_id IS NULL`;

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
