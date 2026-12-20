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

  // Rollar va ruxsatlar: owner (egasi, hammasi), partner (sherik), staff (xodim)
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'staff'`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS hired_on DATE NOT NULL DEFAULT CURRENT_DATE`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_expense BOOLEAN NOT NULL DEFAULT false`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS view_all BOOLEAN NOT NULL DEFAULT false`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS view_total BOOLEAN NOT NULL DEFAULT false`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS manage_staff BOOLEAN NOT NULL DEFAULT false`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_login BOOLEAN NOT NULL DEFAULT true`;
  // Xodimning belgilangan (fix) oyligi: qaysi oydan boshlab qancha
  await sql`
    CREATE TABLE IF NOT EXISTS staff_salaries (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount BIGINT NOT NULL CHECK (amount >= 0),
      from_month TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (user_id, from_month)
    )`;
  await sql`ALTER TABLE categories ADD COLUMN IF NOT EXISTS bonus_percent NUMERIC(5,2) NOT NULL DEFAULT 0`;
  await sql`ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_salary BOOLEAN NOT NULL DEFAULT false`;
  // Kirim kiritilgan paytdagi bonus foizi (keyin foiz o'zgarsa ham eski hisob o'zgarmaydi)
  await sql`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS bonus_percent NUMERIC(5,2) NOT NULL DEFAULT 0`;
  // Oylik to'lovi qaysi xodimga
  await sql`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS employee_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE cash_transfers ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved'`;
  await sql`ALTER TABLE cash_transfers ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE cash_transfers ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ`;
  // Umumiy kassa: tushum shu yerga kiritiladi, ta'sischilar olgan pul chiqim bo'lib yoziladi
  await sql`ALTER TABLE cashboxes ADD COLUMN IF NOT EXISTS is_main BOOLEAN NOT NULL DEFAULT false`;

  // Xarajatlar kalendari: rejalashtirilgan xarajatlar, kimga tegishliligi va yopilishi
  await sql`
    CREATE TABLE IF NOT EXISTS expense_owners (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      archived BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS expense_types (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      archived BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS planned_expenses (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      amount BIGINT NOT NULL CHECK (amount > 0),
      owner_id INTEGER REFERENCES expense_owners(id) ON DELETE SET NULL,
      type_id INTEGER REFERENCES expense_types(id) ON DELETE SET NULL,
      recurrence TEXT NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once', 'monthly')),
      due_date DATE NOT NULL,
      end_month TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS planned_expense_payments (
      id SERIAL PRIMARY KEY,
      plan_id INTEGER NOT NULL REFERENCES planned_expenses(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      amount BIGINT NOT NULL,
      paid_on DATE NOT NULL,
      paid_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (plan_id, month)
    )`;
  const [calSeed] = await sql`SELECT 1 FROM app_meta WHERE key = 'calendar_seed_v1'`;
  if (!calSeed) {
    await sql`INSERT INTO expense_types (name) VALUES ('Ijara'), ('Oylik'), ('Kredit to''lovlari'), ('Qarzlar')`;
    await sql`INSERT INTO expense_owners (name) VALUES ('Dilshodbek'), ('Muhammadqodir'), ('Umumiy')`;
    await sql`INSERT INTO app_meta (key) VALUES ('calendar_seed_v1') ON CONFLICT DO NOTHING`;
  }

  const [{ count: userCount }] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM users`;
  if (userCount === 0) {
    // Yangi baza: eski ma'lumotlar uchun bir martalik o'tkazmalar kerak emas
    await sql`INSERT INTO app_meta (key) VALUES ('seed_muhammadqodir'), ('roles_v1') ON CONFLICT DO NOTHING`;
  }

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

  // Bir martalik: mavjud foydalanuvchilarga rol berish (egasi + sheriklar)
  const [rolesDone] = await sql`SELECT 1 FROM app_meta WHERE key = 'roles_v1'`;
  if (!rolesDone && userCount > 0) {
    const [owner] = await sql<{ id: number }[]>`
      SELECT id FROM users ORDER BY (name ILIKE '%dilshod%') DESC, id LIMIT 1`;
    await sql`UPDATE users SET role = 'owner', can_expense = true, view_all = true, view_total = true, manage_staff = true
      WHERE id = ${owner.id}`;
    await sql`UPDATE users SET role = 'partner', can_expense = true, view_all = true, view_total = true
      WHERE id <> ${owner.id}`;
    await sql`UPDATE users SET can_login = false WHERE username = 'muhammadqodir'`;
    await sql`INSERT INTO app_meta (key) VALUES ('roles_v1') ON CONFLICT DO NOTHING`;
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

  // Umumiy kassa alohida kassa bo'ladi. Bir martalik: shu paytgacha Dilshodbek kassasida
  // turgan pul (barcha yozuvlari bilan) umumiy kassaga tegishli deb o'tkaziladi.
  const [mainExists] = await sql`SELECT 1 FROM cashboxes WHERE is_main`;
  if (!mainExists) {
    const [owner] = await sql<{ id: number }[]>`SELECT id FROM users WHERE role = 'owner' ORDER BY id LIMIT 1`;
    const [main] = await sql<{ id: number }[]>`
      INSERT INTO cashboxes (name, owner_id, is_main) VALUES ('Umumiy kassa', ${owner?.id ?? null}, true) RETURNING id`;
    const [moved] = await sql`SELECT 1 FROM app_meta WHERE key = 'main_box_v1'`;
    if (!moved && userCount > 0 && owner) {
      const [ds] = await sql<{ id: number }[]>`
        SELECT k.id FROM cashboxes k
        WHERE NOT k.archived AND NOT k.is_main AND k.owner_id = ${owner.id}
        ORDER BY (k.name ILIKE '%dilshod%') DESC, k.id LIMIT 1`;
      if (ds) {
        await sql`UPDATE transactions SET cashbox_id = ${main.id} WHERE cashbox_id = ${ds.id}`;
        await sql`UPDATE debts SET cashbox_id = ${main.id} WHERE cashbox_id = ${ds.id}`;
        await sql`UPDATE debt_payments SET cashbox_id = ${main.id} WHERE cashbox_id = ${ds.id}`;
        await sql`UPDATE cash_transfers SET from_id = ${main.id} WHERE from_id = ${ds.id}`;
        await sql`UPDATE cash_transfers SET to_id = ${main.id} WHERE to_id = ${ds.id}`;
      }
    }
    await sql`INSERT INTO app_meta (key) VALUES ('main_box_v1') ON CONFLICT DO NOTHING`;
  }
  // "Oylik" chiqim turi (tanlanganda xodim ro'yxati chiqadi)
  const [salaryCat] = await sql`SELECT 1 FROM categories WHERE is_salary`;
  if (!salaryCat) {
    await sql`INSERT INTO categories (name, kind, is_salary) VALUES ('Oylik', 'expense', true)`;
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

  await removeFounderCashboxes(sql);
}

/**
 * Bir martalik: Dilshodbek va Muhammadqodir (ega va sherik) kassalari yopiladi.
 * Ularga o'tgan har bir pul Umumiy kassadan "Dilshodbek" / "Muhammadqodir" turidagi chiqim bo'ladi,
 * ulardan qaytgan yoki ular to'lagan pul esa shu nomdagi kirim bo'ladi.
 * Umumiy kassaning qoldig'i o'zgarmaydi — u kassada haqiqatda bor pulni ko'rsatadi.
 */
async function removeFounderCashboxes(sql: postgres.TransactionSql) {
  const [done] = await sql`SELECT 1 FROM app_meta WHERE key = 'founder_boxes_v1'`;
  if (done) return;
  const [main] = await sql<{ id: number }[]>`SELECT id FROM cashboxes WHERE is_main ORDER BY id LIMIT 1`;
  if (!main) return;
  const boxes = await sql<{ id: number; name: string; owner_name: string | null }[]>`
    SELECT k.id, k.name, u.name AS owner_name
    FROM cashboxes k LEFT JOIN users u ON u.id = k.owner_id
    WHERE NOT k.is_main AND (k.owner_id IS NULL OR u.role IN ('owner', 'partner'))
    ORDER BY k.id`;
  const [pt] = await sql<{ id: number }[]>`
    SELECT id FROM payment_types ORDER BY (name ILIKE 'naqd%') DESC, archived, id LIMIT 1`;

  const catCache = new Map<string, number>();
  const category = async (name: string, kind: "income" | "expense") => {
    const key = `${kind}:${name}`;
    const cached = catCache.get(key);
    if (cached) return cached;
    const [found] = await sql<{ id: number }[]>`
      SELECT id FROM categories WHERE kind = ${kind} AND lower(name) = lower(${name}) ORDER BY archived, id LIMIT 1`;
    const id = found?.id ?? (await sql<{ id: number }[]>`
      INSERT INTO categories (name, kind) VALUES (${name}, ${kind}) RETURNING id`)[0].id;
    await sql`UPDATE categories SET archived = false WHERE id = ${id}`;
    catCache.set(key, id);
    return id;
  };
  // Umumiy kassada ta'sischi nomidan yozuv
  const record = async (
    founder: string, kind: "income" | "expense", amount: number, date: string,
    note: string, userId: number | null, createdAt: Date,
  ) => {
    const cat = await category(founder, kind);
    await sql`
      INSERT INTO transactions (kind, amount, category_id, payment_type_id, date, note, user_id, cashbox_id, created_at)
      VALUES (${kind}, ${amount}, ${cat}, ${pt.id}, ${date}, ${note}, ${userId}, ${main.id}, ${createdAt})`;
  };

  for (const box of boxes) {
    const founder = box.name.replace(/\s*kassasi\s*$/i, "").trim() || box.owner_name || box.name;
    const label = (note: string, fallback: string) => (note.trim() ? note.trim() : fallback);

    // 1) Ko'chirishlar
    const transfers = await sql<{ id: number; from_id: number; to_id: number; amount: number; date: string; note: string; created_by: number | null; created_at: Date; status: string }[]>`
      SELECT id, from_id, to_id, amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date, note, created_by, created_at, status
      FROM cash_transfers WHERE ${box.id} IN (from_id, to_id) ORDER BY id`;
    for (const t of transfers) {
      if (t.status === "approved") {
        if (t.to_id === box.id) await record(founder, "expense", t.amount, t.date, label(t.note, `${founder}ga berildi`), t.created_by, t.created_at);
        if (t.from_id === box.id) await record(founder, "income", t.amount, t.date, label(t.note, `${founder} kassaga qaytardi`), t.created_by, t.created_at);
      }
      const from = t.from_id === box.id ? main.id : t.from_id;
      const to = t.to_id === box.id ? main.id : t.to_id;
      if (from === to) await sql`DELETE FROM cash_transfers WHERE id = ${t.id}`;
      else await sql`UPDATE cash_transfers SET from_id = ${from}, to_id = ${to} WHERE id = ${t.id}`;
    }

    // 2) Shu kassaga yozilgan kirim/chiqimlar Umumiy kassaga o'tadi va ta'sischi nomidan yopiladi
    const txs = await sql<{ id: number; kind: "income" | "expense"; amount: number; date: string; note: string; user_id: number | null; created_at: Date }[]>`
      SELECT id, kind, amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date, note, user_id, created_at
      FROM transactions WHERE cashbox_id = ${box.id} ORDER BY id`;
    for (const t of txs) {
      await sql`UPDATE transactions SET cashbox_id = ${main.id} WHERE id = ${t.id}`;
      if (t.kind === "income") await record(founder, "expense", t.amount, t.date, `${founder}da qolgan kirim: ${t.note}`, t.user_id, t.created_at);
      else await record(founder, "income", t.amount, t.date, `${founder} o'z hisobidan to'ladi: ${t.note}`, t.user_id, t.created_at);
    }

    // 3) Qarzlar: shu kassaga olingan qarz — ta'sischiga berilgan pul, shu kassadan qaytarilgani — ta'sischi to'lagan pul
    const debts = await sql<{ id: number; amount: number; date: string; note: string; lender: string; created_by: number | null; created_at: Date }[]>`
      SELECT id, amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date, note, lender, created_by, created_at
      FROM debts WHERE cashbox_id = ${box.id} ORDER BY id`;
    for (const d of debts) {
      await sql`UPDATE debts SET cashbox_id = ${main.id} WHERE id = ${d.id}`;
      await record(founder, "expense", d.amount, d.date, `${founder}ga tushgan qarz (${d.lender}): ${d.note}`, d.created_by, d.created_at);
    }
    const pays = await sql<{ id: number; amount: number; date: string; note: string; created_by: number | null; created_at: Date }[]>`
      SELECT id, amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date, note, created_by, created_at
      FROM debt_payments WHERE cashbox_id = ${box.id} ORDER BY id`;
    for (const d of pays) {
      await sql`UPDATE debt_payments SET cashbox_id = ${main.id} WHERE id = ${d.id}`;
      await record(founder, "income", d.amount, d.date, label(d.note, `${founder} qarzni o'z hisobidan qaytardi`), d.created_by, d.created_at);
    }

    await sql`DELETE FROM cashboxes WHERE id = ${box.id}`;
  }
  await sql`INSERT INTO app_meta (key) VALUES ('founder_boxes_v1') ON CONFLICT DO NOTHING`;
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
