"use client";

import { useState } from "react";
import { addDebtAction, addDebtPaymentAction } from "@/app/actions";
import { useActionForm } from "./use-action-form";
import { MoneyInput } from "./money-input";

function Messages({ state }: { state: { error?: string; ok?: string } | undefined }) {
  return (
    <>
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.ok}</p>}
    </>
  );
}

type Option = { id: number; name: string };

function CashboxSelect({ id, label, cashboxes }: { id: string; label: string; cashboxes: Option[] }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} name="cashbox_id" required defaultValue={cashboxes[0]?.id} className="input">
        {cashboxes.map((k) => (
          <option key={k.id} value={k.id}>{k.name}</option>
        ))}
      </select>
    </div>
  );
}

export function DebtForm({ users, meId, today, cashboxes }: { users: Option[]; meId: number; today: string; cashboxes: Option[] }) {
  const { state, pending, formProps } = useActionForm(addDebtAction);
  return (
    <form {...formProps} className="space-y-4">
      <div>
        <label htmlFor="borrower_id" className="label">Kimning nomidan olinmoqda</label>
        <select id="borrower_id" name="borrower_id" required defaultValue={meId} className="input">
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="lender" className="label">Kimdan olindi</label>
        <input id="lender" name="lender" required maxLength={100} placeholder="Masalan: Akmal aka" className="input" />
      </div>
      <div>
        <label htmlFor="debt_amount" className="label">Summa (so&apos;m)</label>
        <MoneyInput id="debt_amount" className="input tabular text-lg font-semibold" />
      </div>
      <CashboxSelect id="debt_cashbox" label="Pul qaysi kassaga tushdi" cashboxes={cashboxes} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="debt_date" className="label">Olingan sana</label>
          <input id="debt_date" name="date" type="date" required defaultValue={today} className="input" />
        </div>
        <div>
          <label htmlFor="due_date" className="label">Qaytarish muddati <span className="font-normal text-slate-400">(ixtiyoriy)</span></label>
          <input id="due_date" name="due_date" type="date" className="input" />
        </div>
      </div>
      <div>
        <label htmlFor="debt_note" className="label">Izoh</label>
        <textarea id="debt_note" name="note" required rows={2} maxLength={1000} placeholder="Masalan: Ijara to'lovi uchun" className="input resize-none" />
      </div>
      <Messages state={state} />
      <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? "Saqlanmoqda…" : "Qarzni yozish"}
      </button>
    </form>
  );
}

export function RepayForm({ debtId, remaining, today, cashboxes }: { debtId: number; remaining: number; today: string; cashboxes: Option[] }) {
  const [open, setOpen] = useState(false);
  const { state, pending, formProps } = useActionForm(addDebtPaymentAction);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost py-1.5">
        Qarzni qaytarish
      </button>
    );

  return (
    <form {...formProps} className="w-full space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <input type="hidden" name="debt_id" value={debtId} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label className="label" htmlFor={`repay_${debtId}`}>Qaytarilayotgan summa</label>
          <MoneyInput id={`repay_${debtId}`} defaultValue={remaining} />
        </div>
        <div>
          <label className="label" htmlFor={`repay_date_${debtId}`}>Sana</label>
          <input id={`repay_date_${debtId}`} name="date" type="date" required defaultValue={today} className="input" />
        </div>
      </div>
      <CashboxSelect id={`repay_box_${debtId}`} label="Qaysi kassadan qaytarildi" cashboxes={cashboxes} />
      <input name="note" maxLength={1000} placeholder="Izoh (ixtiyoriy)" aria-label="Izoh" className="input" />
      <Messages state={state} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saqlanmoqda…" : "Saqlash"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost">
          Yopish
        </button>
      </div>
    </form>
  );
}
