"use client";

import { addUserAction, setSalaryAction, updateUserAction } from "@/app/actions";
import type { UserRow } from "@/lib/data";
import { useActionForm } from "./use-action-form";
import { MoneyInput } from "./money-input";

function Msg({ state }: { state: { ok?: string; error?: string } | undefined }) {
  if (state?.error) return <p role="alert" className="text-sm text-red-600">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-emerald-700">{state.ok}</p>;
  return null;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

/** Yangi xodim (yoki sherik) qo'shish. */
export function AddStaffForm({ canAddPartner, today }: { canAddPartner: boolean; today: string }) {
  const { state, pending, formProps } = useActionForm(addUserAction);
  return (
    <form {...formProps} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ism familiya">
          <input name="name" required autoComplete="off" className="input" placeholder="Masalan: Aziz Karimov" />
        </Field>
        <Field label="Lavozim">
          <input name="position" autoComplete="off" className="input" placeholder="Masalan: Sotuvchi" />
        </Field>
        <Field label="Login">
          <input name="username" required autoComplete="off" className="input" placeholder="aziz" />
        </Field>
        <Field label="Parol">
          <input name="password" type="password" required autoComplete="new-password" className="input" placeholder="Kamida 6 belgi" />
        </Field>
        <Field label="Telefon">
          <input name="phone" type="tel" autoComplete="off" className="input" placeholder="+998 90 123 45 67" />
        </Field>
        <Field label="Ishga kirgan sana">
          <input name="hired_on" type="date" defaultValue={today} className="input" />
        </Field>
        <Field label="Fix oylik (so'm)" hint="Har oy xodim balansiga yoziladi">
          <MoneyInput name="fix" placeholder="0" required={false} />
        </Field>
        {canAddPartner && (
          <Field label="Rol">
            <select name="role" className="input" defaultValue="staff">
              <option value="staff">Xodim — faqat o&apos;z kassasi</option>
              <option value="partner">Sherik — hamma kassalar</option>
            </select>
          </Field>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saqlanmoqda…" : "Xodim qo'shish"}
        </button>
        <Msg state={state} />
      </div>
    </form>
  );
}

const PERMS: { name: "can_expense" | "view_all" | "view_total" | "manage_staff"; label: string; hint: string }[] = [
  { name: "can_expense", label: "Chiqim qilish", hint: "O'chiq bo'lsa faqat kirim kirita oladi" },
  { name: "view_all", label: "Boshqa kassalarni ko'rish", hint: "Hamma kassalar, dashboard va kirim-chiqim hisobotlari" },
  { name: "view_total", label: "Umumiy kassani ko'rish", hint: "Barcha kassalardagi jami qoldiq" },
  { name: "manage_staff", label: "Xodim qo'shish va tahrirlash", hint: "Sozlamalar, turlar, bonus foizlari va kassalar" },
];

/** Xodim ma'lumotlari va ruxsatlarini tahrirlash. */
export function EditStaffForm({ user, isOwner, self }: { user: UserRow; isOwner: boolean; self: boolean }) {
  const { state, pending, formProps } = useActionForm(updateUserAction);
  const ownerRow = user.role === "owner";
  return (
    <form {...formProps} className="space-y-5">
      <input type="hidden" name="id" value={user.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ism familiya">
          <input name="name" required defaultValue={user.name} autoComplete="off" className="input" />
        </Field>
        <Field label="Lavozim">
          <input name="position" defaultValue={user.position} autoComplete="off" className="input" />
        </Field>
        <Field label="Login">
          <input name="username" required defaultValue={user.username} autoComplete="off" className="input" />
        </Field>
        <Field label="Yangi parol" hint={user.can_login ? "O'zgartirmasangiz bo'sh qoldiring" : "Parol bersangiz, tizimga kira oladi"}>
          <input name="password" type="password" autoComplete="new-password" className="input" placeholder="••••••" />
        </Field>
        <Field label="Telefon">
          <input name="phone" type="tel" defaultValue={user.phone} autoComplete="off" className="input" />
        </Field>
        <Field label="Ishga kirgan sana">
          <input name="hired_on" type="date" required defaultValue={user.hired_on} className="input" />
        </Field>
        {isOwner && !ownerRow && (
          <Field label="Rol">
            <select name="role" className="input" defaultValue={user.role}>
              <option value="staff">Xodim — o&apos;z kassasi</option>
              <option value="partner">Sherik — hamma kassalar</option>
            </select>
          </Field>
        )}
      </div>

      {!ownerRow && (
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">Ruxsatlar</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {PERMS.filter((p) => p.name !== "manage_staff" || isOwner).map((p) => (
              <label key={p.name} className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-slate-50">
                <input
                  type="checkbox"
                  name={p.name}
                  defaultChecked={user[p.name]}
                  className="mt-0.5 h-4 w-4 accent-navy-3"
                />
                <span>
                  <span className="block text-sm font-medium">{p.label}</span>
                  <span className="block text-xs text-slate-500">{p.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {ownerRow && self && (
        <p className="text-sm text-slate-500">Siz tizim egasisiz — barcha ruxsatlar doim yoqilgan.</p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saqlanmoqda…" : "Saqlash"}
        </button>
        <Msg state={state} />
      </div>
    </form>
  );
}

/** Fix oylik: summa va qaysi oydan amal qilishi. */
export function SalaryForm({ id, current, month }: { id: number; current: number; month: string }) {
  const { state, pending, formProps } = useActionForm(setSalaryAction);
  return (
    <form {...formProps} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <MoneyInput name="amount" defaultValue={current} placeholder="Fix summa" />
        <input name="from_month" type="month" defaultValue={month} aria-label="Qaysi oydan" className="input" />
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "…" : "O'rnatish"}
        </button>
      </div>
      <Msg state={state} />
    </form>
  );
}
