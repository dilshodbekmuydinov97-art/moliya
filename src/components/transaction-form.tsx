"use client";

import { useRef, useState } from "react";
import type { FormState } from "@/app/actions";
import { useActionForm } from "./use-action-form";

type Option = { id: number; name: string };
type Cat = Option & { kind: "income" | "expense"; is_salary?: boolean; bonus_percent?: number };
export type EmployeeOption = Option & { balance: number };

export type TxInitial = {
  id: number;
  kind: "income" | "expense";
  amount: number;
  category_id: number;
  payment_type_id: number;
  date: string;
  note: string;
  cashbox_id: number;
  counterparty: string;
  employee_id: number | null;
};

const fmt = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function TransactionForm({
  action,
  categories,
  paymentTypes,
  today,
  initial,
  onCancelHref,
  cashboxes,
  people = [],
  defaultKind = "income",
  defaultCashboxId,
  onSuccess,
  onCancel,
  employees = [],
  allowExpense = true,
  showBonus = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  categories: Cat[];
  paymentTypes: Option[];
  today: string;
  initial?: TxInitial;
  onCancelHref?: string;
  cashboxes: Option[];
  people?: string[];
  defaultKind?: "income" | "expense";
  defaultCashboxId?: number;
  onSuccess?: () => void;
  onCancel?: () => void;
  employees?: EmployeeOption[];
  allowExpense?: boolean;
  showBonus?: boolean;
}) {
  const { state, pending, formProps } = useActionForm(action, { onSuccess });
  const [kind, setKind] = useState<"income" | "expense">(initial?.kind ?? (allowExpense ? defaultKind : "income"));
  const cats = categories.filter((c) => c.kind === kind);
  const [catId, setCatId] = useState<string>(initial ? String(initial.category_id) : "");
  const cat = cats.find((c) => String(c.id) === catId);
  const isSalary = Boolean(cat?.is_salary);
  const [employeeId, setEmployeeId] = useState<string>(initial?.employee_id ? String(initial.employee_id) : "");
  const amountRef = useRef<HTMLInputElement>(null);
  const [amountText, setAmountText] = useState(initial ? fmt(String(initial.amount)) : "");
  const amountNum = Number(amountText.replace(/[^\d]/g, "")) || 0;

  const pickEmployee = (id: string) => {
    setEmployeeId(id);
    const e = employees.find((x) => String(x.id) === id);
    // Oylik summasi: fix + bonuslar − to'langan (xodim balansi)
    if (e && !initial) setAmountText(fmt(String(Math.max(e.balance, 0))));
  };

  return (
    <form {...formProps} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="kind" value={kind} />

      {allowExpense && (
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Turi">
        {(["income", "expense"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
              setCatId("");
            }}
            className={`flex items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition ${
              kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${k === "income" ? "bg-income" : "bg-expense"}`} />
            {k === "income" ? "Kirim" : "Chiqim"}
          </button>
        ))}
      </div>
      )}

      <div>
        <label htmlFor="amount" className="label">Summa (so&apos;m)</label>
        <input
          id="amount"
          name="amount"
          inputMode="numeric"
          autoComplete="off"
          required
          placeholder="0"
          ref={amountRef}
          value={amountText}
          onChange={(e) => setAmountText(fmt(e.currentTarget.value.replace(/[^\d]/g, "").replace(/^0+/, "")))}
          className="input tabular text-lg font-semibold"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="category_id" className="label">{kind === "income" ? "Kirim turi" : "Chiqim turi"}</label>
          <select
            id="category_id"
            name="category_id"
            required
            value={catId}
            onChange={(e) => setCatId(e.target.value)}
            className="input"
          >
            <option value="" disabled>Tanlang…</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="payment_type_id" className="label">To&apos;lov usuli</label>
          <select
            id="payment_type_id"
            name="payment_type_id"
            required
            defaultValue={initial?.payment_type_id ?? paymentTypes[0]?.id ?? ""}
            className="input"
          >
            {paymentTypes.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cashbox_id" className="label">Kassa</label>
          <select
            id="cashbox_id"
            name="cashbox_id"
            required
            defaultValue={initial?.cashbox_id ?? defaultCashboxId ?? cashboxes[0]?.id ?? ""}
            className="input"
          >
            {cashboxes.map((k) => (
              <option key={k.id} value={k.id}>{k.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="date" className="label">Sana</label>
          <input id="date" name="date" type="date" required defaultValue={initial?.date ?? today} max="2100-12-31" className="input" />
        </div>
      </div>

      {showBonus && kind === "income" && cat && (cat.bonus_percent ?? 0) > 0 && amountNum > 0 && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Bonusingiz: <b>{fmt(String(Math.round((amountNum * (cat.bonus_percent ?? 0)) / 100)))} so&apos;m</b> ({cat.bonus_percent}%)
        </p>
      )}

      {isSalary ? (
        <div>
          <label htmlFor="employee_id" className="label">Xodim</label>
          <select id="employee_id" name="employee_id" required value={employeeId} onChange={(e) => pickEmployee(e.target.value)} className="input">
            <option value="" disabled>Xodimni tanlang…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} — hisobida {fmt(String(Math.max(e.balance, 0)))} so&apos;m
              </option>
            ))}
          </select>
          {employees.length === 0 && <p className="mt-1 text-xs text-amber-700">Hali xodim qo&apos;shilmagan.</p>}
        </div>
      ) : (
      <div>
        <label htmlFor="counterparty" className="label">
          Kim <span className="font-normal text-slate-400">(ixtiyoriy)</span>
        </label>
        <input
          id="counterparty"
          name="counterparty"
          list="people-list"
          maxLength={100}
          autoComplete="off"
          defaultValue={initial?.counterparty}
          placeholder={kind === "income" ? "Masalan: mijoz ismi" : "Masalan: Muhammadqodir"}
          className="input"
        />
        <datalist id="people-list">
          {people.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      )}

      <div>
        <label htmlFor="note" className="label">Izoh</label>
        <textarea
          id="note"
          name="note"
          required
          rows={3}
          maxLength={1000}
          defaultValue={initial?.note}
          placeholder="Masalan: Mijozdan oldindan to'lov"
          className="input resize-none"
        />
      </div>

      {cats.length === 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Avval Sozlamalar bo&apos;limida {kind === "income" ? "kirim" : "chiqim"} turini qo&apos;shing.
        </p>
      )}
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.ok}</p>}

      <div className="flex gap-2">
        <button type="submit" disabled={pending || cats.length === 0} className="btn-primary flex-1 py-2.5">
          {pending ? "Saqlanmoqda…" : initial ? "O'zgarishlarni saqlash" : kind === "income" ? "Kirimni saqlash" : "Chiqimni saqlash"}
        </button>
        {onCancelHref && (
          <a href={onCancelHref} className="btn-ghost py-2.5">Bekor qilish</a>
        )}
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost py-2.5">Bekor qilish</button>
        )}
      </div>
    </form>
  );
}
