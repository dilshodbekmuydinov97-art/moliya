"use client";

import { useState } from "react";
import { savePlannedExpenseAction } from "@/app/actions";
import { useActionForm } from "./use-action-form";
import { MoneyInput } from "./money-input";

type Opt = { id: number; name: string };

export type PlanInitial = {
  id: number;
  title: string;
  amount: number;
  owner_id: number | null;
  type_id: number | null;
  recurrence: "once" | "monthly";
  due_date: string;
  note: string;
};

function Segmented({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex cursor-pointer items-center justify-center rounded-xl border px-1 py-2 text-center text-[13px] font-semibold break-all transition ${
            value === o.value ? "border-navy-3 bg-blue-50 text-navy-3" : "border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Rejalashtirilgan xarajat qo'shish yoki tahrirlash. */
export function PlanForm({
  owners,
  types,
  defaultDate,
  initial,
}: {
  owners: Opt[];
  types: Opt[];
  defaultDate: string;
  initial?: PlanInitial;
}) {
  const { state, pending, formProps } = useActionForm(savePlannedExpenseAction);
  const [recurrence, setRecurrence] = useState<string>(initial?.recurrence ?? "once");
  const [owner, setOwner] = useState<string>(String(initial?.owner_id ?? ""));
  return (
    <form {...formProps} className="space-y-3">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div>
        <span className="label">Kimga tegishli</span>
        <Segmented name="owner_id" value={owner} onChange={setOwner} options={owners.map((o) => ({ value: String(o.id), label: o.name }))} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="pe_type" className="label">Xarajat turi</label>
          <select id="pe_type" name="type_id" required defaultValue={initial?.type_id ?? ""} className="input">
            <option value="" disabled>Tanlang…</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pe_title" className="label">Nomi</label>
          <input id="pe_title" name="title" required maxLength={100} defaultValue={initial?.title} autoComplete="off" className="input" placeholder="Masalan: Ofis ijarasi" />
        </div>
        <div>
          <label htmlFor="pe_amount" className="label">Summa (so&apos;m)</label>
          <MoneyInput id="pe_amount" name="amount" defaultValue={initial?.amount} />
        </div>
        <div>
          <label htmlFor="pe_date" className="label">{recurrence === "monthly" ? "Birinchi to'lov sanasi" : "To'lov sanasi"}</label>
          <input id="pe_date" name="due_date" type="date" required defaultValue={initial?.due_date ?? defaultDate} className="input" />
        </div>
      </div>
      <div>
        <span className="label">Takrorlanishi</span>
        <Segmented
          name="recurrence"
          value={recurrence}
          onChange={setRecurrence}
          options={[
            { value: "once", label: "Bir martalik" },
            { value: "monthly", label: "Har oy" },
          ]}
        />
        {recurrence === "monthly" && <p className="mt-1.5 text-xs text-slate-500">Har oyning shu kunida kalendarda paydo bo&apos;ladi.</p>}
      </div>
      <div>
        <label htmlFor="pe_note" className="label">
          Izoh <span className="font-normal text-slate-400">(ixtiyoriy)</span>
        </label>
        <input id="pe_note" name="note" maxLength={500} defaultValue={initial?.note} autoComplete="off" className="input" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saqlanmoqda…" : initial ? "Saqlash" : "Kalendarga qo'shish"}
        </button>
        {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}
