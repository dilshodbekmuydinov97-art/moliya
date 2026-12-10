import { PageHeader } from "@/components/page-header";
import { listCashboxes, listCategories, listPaymentTypes, listUsers, type Category } from "@/lib/data";
import { permsOf, requireUser } from "@/lib/auth";
import Link from "next/link";
import { BonusForm } from "@/components/bonus-form";
import { formatMoney } from "@/lib/format";
import { CashboxEdit, CashboxForm } from "@/components/cashbox-form";
import {
  addCategoryAction,
  addPaymentTypeAction,
  changePasswordAction,
  deleteCashboxAction,
  deleteCategoryAction,
  deletePaymentTypeAction,
} from "@/app/actions";
import { InlineForm } from "@/components/inline-form";
import { ConfirmDelete } from "@/components/confirm-delete";

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="font-bold">{title}</h2>
      <p className="mt-0.5 mb-4 text-sm text-slate-500">{description}</p>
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
      <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {items.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">Hali tur qo&apos;shilmagan</li>}
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-3 py-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${kind === "income" ? "bg-income" : "bg-expense"}`} />
            <span className="min-w-0 flex-1 text-sm">
              {c.name}
              {c.is_salary && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">xodim tanlanadi</span>}
              <span className="block text-xs text-slate-400">{usedHint(c.used)}</span>
            </span>
            {kind === "income" && <BonusForm id={c.id} value={c.bonus_percent} />}
            {!c.is_salary && <ConfirmDelete action={deleteCategoryAction} id={c.id} message={deleteMessage(c.name, c.used)} />}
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

function PasswordSection() {
  return (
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
  );
}

export default async function SettingsPage() {
  const me = await requireUser();
  const perms = permsOf(me);
  if (!perms.manageStaff) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sozlamalar" description="Hisobingiz sozlamalari." />
        <div className="max-w-lg"><PasswordSection /></div>
      </div>
    );
  }
  const [categories, paymentTypes, users, cashboxes] = await Promise.all([
    listCategories(),
    listPaymentTypes(),
    listUsers(),
    listCashboxes(),
  ]);
  const userOptions = users.map((u) => ({ id: u.id, name: u.name }));
  const incomeCats = categories.filter((c) => c.kind === "income");
  const expenseCats = categories.filter((c) => c.kind === "expense");

  return (
    <div className="space-y-6">
      <PageHeader title="Sozlamalar" description="Kirim, chiqim va tranzaksiya turlari, xodim bonuslari va kassalar." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Kirim turlari" description="Pul qaysi yo'nalishlardan kirishi. Bonus % — xodim shu turdagi kirim kiritsa, summaning shu foizi uning balansiga yoziladi (kassadan ayrilmaydi).">
          <CategoryList items={incomeCats} kind="income" />
        </Section>
        <Section title="Chiqim turlari" description="Pul qaysi yo'nalishlarga sarflanishi (masalan: Ijara, Ish haqi).">
          <CategoryList items={expenseCats} kind="expense" />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Tranzaksiya turlari" description="To'lov qanday amalga oshirilgani (masalan: Naqd, Plastik karta).">
          <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {paymentTypes.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">Hali tur qo&apos;shilmagan</li>}
            {paymentTypes.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex-1 text-sm">{p.name}</span>
                <span className="text-xs text-slate-400">{usedHint(p.used)}</span>
                {paymentTypes.length > 1 && (
                  <ConfirmDelete action={deletePaymentTypeAction} id={p.id} message={deleteMessage(p.name, p.used)} />
                )}
              </li>
            ))}
          </ul>
          <InlineForm action={addPaymentTypeAction} fields={[{ name: "name", placeholder: "Yangi tranzaksiya turi" }]} />
        </Section>

        <Section title="Xodimlar" description="Xodim qo'shish, fix oylik, bonuslar va ruxsatlar alohida bo'limda.">
          <p className="mb-4 text-sm text-slate-600">
            Tizimda {users.length} ta foydalanuvchi: {users.filter((u) => u.role === "staff").length} ta xodim.
          </p>
          <Link href="/xodimlar" className="btn-primary">Xodimlar bo&apos;limiga o&apos;tish</Link>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Kassalar" description="Har bir kassaning o'z qoldig'i bor. Kassir — kassa kimga biriktirilgani.">
          <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {cashboxes.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {k.name}
                    {k.is_main && <span className="ml-1.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-navy-3">tushum kassasi</span>}
                  </div>
                  <div className="text-xs text-slate-500">{k.owner_name ? `Kassir: ${k.owner_name}` : "Kassir biriktirilmagan"}</div>
                </div>
                <span className="tabular text-sm font-semibold">{formatMoney(k.balance)}</span>
                <CashboxEdit users={userOptions} cashbox={{ id: k.id, name: k.name, owner_id: k.owner_id }} />
                {k.is_main ? (
                  <span className="w-7" title="Umumiy kassani o'chirib bo'lmaydi" />
                ) : cashboxes.length > 1 && k.balance === 0 ? (
                  <ConfirmDelete action={deleteCashboxAction} id={k.id} message={`"${k.name}" o'chirilsinmi?`} />
                ) : cashboxes.length > 1 ? (
                  <span className="w-7" title="Qoldig'i bor kassani o'chirib bo'lmaydi. Avval pulni boshqa kassaga ko'chiring." />
                ) : null}
              </li>
            ))}
          </ul>
          <h3 className="mb-2 text-sm font-medium text-slate-700">Yangi kassa qo&apos;shish</h3>
          <CashboxForm users={userOptions} />
        </Section>

        <PasswordSection />
      </div>
    </div>
  );
}
