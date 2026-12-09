"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Minus, Plus, X } from "lucide-react";
import { createTransactionAction, createTransferAction } from "@/app/actions";
import { TransactionForm } from "./transaction-form";
import { useActionForm } from "./use-action-form";
import { MoneyInput } from "./money-input";

type Option = { id: number; name: string };
type Cat = Option & { kind: "income" | "expense" };
type Mode = "income" | "expense" | "transfer";

export type KassaFormData = {
  categories: Cat[];
  paymentTypes: Option[];
  cashboxes: Option[];
  people: string[];
  today: string;
};

function TransferForm({
  cashboxes,
  fromId,
  today,
  onSuccess,
  onCancel,
}: {
  cashboxes: Option[];
  fromId: number;
  today: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const { state, pending, formProps } = useActionForm(createTransferAction, { onSuccess });
  const firstOther = cashboxes.find((k) => k.id !== fromId)?.id ?? "";
  return (
    <form {...formProps} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="from_id" className="label">Qaysi kassadan</label>
          <select id="from_id" name="from_id" required defaultValue={fromId} className="input">
            {cashboxes.map((k) => (
              <option key={k.id} value={k.id}>{k.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="to_id" className="label">Qaysi kassaga</label>
          <select id="to_id" name="to_id" required defaultValue={firstOther} className="input">
            {cashboxes.map((k) => (
              <option key={k.id} value={k.id}>{k.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="transfer_amount" className="label">Summa (so&apos;m)</label>
        <MoneyInput id="transfer_amount" className="input tabular text-lg font-semibold" />
      </div>
      <div>
        <label htmlFor="transfer_date" className="label">Sana</label>
        <input id="transfer_date" name="date" type="date" required defaultValue={today} className="input" />
      </div>
      <div>
        <label htmlFor="transfer_note" className="label">
          Izoh <span className="font-normal text-slate-400">(ixtiyoriy)</span>
        </label>
        <input id="transfer_note" name="note" maxLength={1000} className="input" placeholder="Masalan: Ish haqi uchun" />
      </div>
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary flex-1 py-2.5">
          {pending ? "Saqlanmoqda…" : "Ko'chirish"}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost py-2.5">Bekor qilish</button>
      </div>
    </form>
  );
}

const TITLES: Record<Mode, string> = { income: "Kirim", expense: "Chiqim", transfer: "Pul ko'chirish" };

/** Kassa kartasidagi Kirim / Chiqim / Ko'chirish tugmalari va ularning oynasi. */
export function KassaActions({ cashbox, data }: { cashbox: Option; data: KassaFormData }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [openCount, setOpenCount] = useState(0);

  useEffect(() => {
    if (mode) dialog.current?.showModal();
  }, [mode, openCount]);

  const open = (m: Mode) => {
    setMode(m);
    setOpenCount((n) => n + 1);
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => open("income")} className="flex items-center justify-center gap-1.5 rounded-xl bg-income px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110">
          <Plus size={16} strokeWidth={2.5} /> Kirim
        </button>
        <button type="button" onClick={() => open("expense")} className="flex items-center justify-center gap-1.5 rounded-xl bg-expense px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110">
          <Minus size={16} strokeWidth={2.5} /> Chiqim
        </button>
        {data.cashboxes.length > 1 && (
          <button type="button" onClick={() => open("transfer")} className="flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/25">
            <ArrowLeftRight size={15} strokeWidth={2.5} /> Ko&apos;chirish
          </button>
        )}
      </div>

      <dialog
        ref={dialog}
        onClose={() => setMode(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
      >
        {mode && (
          <div className="p-5 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">{TITLES[mode]}</h2>
                <p className="text-sm text-slate-500">{cashbox.name}</p>
              </div>
              <button type="button" onClick={close} aria-label="Yopish" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
                <X size={18} />
              </button>
            </div>
            {mode === "transfer" ? (
              <TransferForm
                key={openCount}
                cashboxes={data.cashboxes}
                fromId={cashbox.id}
                today={data.today}
                onSuccess={close}
                onCancel={close}
              />
            ) : (
              <TransactionForm
                key={openCount}
                action={createTransactionAction}
                categories={data.categories}
                paymentTypes={data.paymentTypes}
                cashboxes={data.cashboxes}
                people={data.people}
                today={data.today}
                defaultKind={mode}
                defaultCashboxId={cashbox.id}
                onSuccess={close}
                onCancel={close}
              />
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
