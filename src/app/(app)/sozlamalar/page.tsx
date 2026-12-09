import { listCategories, listPaymentTypes, listUsers, type Category } from "@/lib/data";
import { requireUser } from "@/lib/auth";
import { dateLabel } from "@/lib/format";
import {
  addCategoryAction,
  addPaymentTypeAction,
  addUserAction,
  changePasswordAction,
  deleteCategoryAction,
  deletePaymentTypeAction,
  deleteUserAction,
} from "@/app/actions";
import { InlineForm } from "@/components/inline-form";
import { ConfirmDelete } from "@/components/confirm-delete";

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-0.5 mb-4 text-sm text-zinc-500">{description}</p>
      {children}
    </section>
  );
}

function usedHint(n: number) {
  return n > 0 ? `${n} ta yozuvda ishlatilgan` : "Hali ishlatilmagan";
}

function deleteMessage(name: string, used: number) {
  return used > 0
    ? `"${name}" ro'yxatdan olib tashlansinmi?\nU ${used} ta yozuvda ishlatilgan: eski yozuvlar o'chmaydi, faqat yangi yozuvlarda tanlab bo'lmaydi.`
    : `"${name}" o'chirilsinmi?`;
}

function CategoryList({ items, kind }: { items: Category[]; kind: "income" | "expense" }) {
  return (
    <>
      <ul className="mb-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
        {items.length === 0 && <li className="px-3 py-3 text-sm text-zinc-400">Hali tur qo&apos;shilmagan</li>}
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-3 py-2">
            <span className={`h-2 w-2 rounded-full ${kind === "income" ? "bg-income" : "bg-expense"}`} />
            <span className="flex-1 text-sm">{c.name}</span>
            <span className="text-xs text-zinc-400">{usedHint(c.used)}</span>
            <ConfirmDelete action={deleteCategoryAction} id={c.id} message={deleteMessage(c.name, c.used)} />
          </li>
        ))}
      </ul>
      <InlineForm
        action={addCategoryAction}
        hidden={{ kind }}
        fields={[{ name: "name", placeholder: kind === "income" ? "Yangi kirim turi" : "Yangi chiqim turi" }]}
      />
    </>
  );
}

export default async function SettingsPage() {
  const me = await requireUser();
  const [categories, paymentTypes, users] = await Promise.all([listCategories(), listPaymentTypes(), listUsers()]);
  const incomeCats = categories.filter((c) => c.kind === "income");
  const expenseCats = categories.filter((c) => c.kind === "expense");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sozlamalar</h1>
        <p className="mt-1 text-sm text-zinc-500">Kirim, chiqim va tranzaksiya turlari hamda foydalanuvchilar.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Kirim turlari" description="Pul qaysi yo'nalishlardan kirishi (masalan: Sotuv, Xizmatlar).">
          <CategoryList items={incomeCats} kind="income" />
        </Section>
        <Section title="Chiqim turlari" description="Pul qaysi yo'nalishlarga sarflanishi (masalan: Ijara, Ish haqi).">
          <CategoryList items={expenseCats} kind="expense" />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Tranzaksiya turlari" description="To'lov qanday amalga oshirilgani (masalan: Naqd, Plastik karta).">
          <ul className="mb-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
            {paymentTypes.length === 0 && <li className="px-3 py-3 text-sm text-zinc-400">Hali tur qo&apos;shilmagan</li>}
            {paymentTypes.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex-1 text-sm">{p.name}</span>
                <span className="text-xs text-zinc-400">{usedHint(p.used)}</span>
                {paymentTypes.length > 1 && (
                  <ConfirmDelete action={deletePaymentTypeAction} id={p.id} message={deleteMessage(p.name, p.used)} />
                )}
              </li>
            ))}
          </ul>
          <InlineForm action={addPaymentTypeAction} fields={[{ name: "name", placeholder: "Yangi tranzaksiya turi" }]} />
        </Section>

        <Section title="Foydalanuvchilar" description="Tizimga kira oladigan odamlar. Har biri o'z login va paroli bilan kiradi.">
          <ul className="mb-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
            {users.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-semibold text-zinc-600">
                  {u.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {u.name} {u.id === me.id && <span className="font-normal text-zinc-400">(siz)</span>}
                  </div>
                  <div className="text-xs text-zinc-500">@{u.username} · {dateLabel(u.created_at)} dan</div>
                </div>
                {u.id !== me.id && u.debts > 0 && (
                  <span className="text-xs text-zinc-400" title="Nomida qarz bor foydalanuvchini o'chirib bo'lmaydi">Nomida qarz bor</span>
                )}
                {u.id !== me.id && u.debts === 0 && (
                  <ConfirmDelete
                    action={deleteUserAction}
                    id={u.id}
                    message={`${u.name} tizimdan o'chirilsinmi? U endi kira olmaydi. Uning kiritgan yozuvlari saqlanib qoladi.`}
                  />
                )}
              </li>
            ))}
          </ul>
          <h3 className="mb-2 text-sm font-medium text-zinc-700">Yangi foydalanuvchi qo&apos;shish</h3>
          <InlineForm
            action={addUserAction}
            stack
            fields={[
              { name: "name", placeholder: "Ismi" },
              { name: "username", placeholder: "Login (lotincha)" },
              { name: "password", placeholder: "Parol (kamida 6 belgi)", type: "password", autoComplete: "new-password" },
            ]}
          />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Parolni o'zgartirish" description="O'zingizning parolingizni yangilang.">
          <InlineForm
            action={changePasswordAction}
            stack
            submitLabel="Yangilash"
            fields={[
              { name: "current", placeholder: "Joriy parol", type: "password", autoComplete: "current-password" },
              { name: "next", placeholder: "Yangi parol", type: "password", autoComplete: "new-password" },
            ]}
          />
        </Section>
      </div>
    </div>
  );
}
