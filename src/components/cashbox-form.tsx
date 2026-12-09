"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { addCashboxAction, updateCashboxAction } from "@/app/actions";
import { useActionForm } from "./use-action-form";

type Option = { id: number; name: string };

/** Kassa qo'shish yoki (initial berilsa) nomi/kassirini o'zgartirish. */
export function CashboxForm({
  users,
  initial,
  onDone,
}: {
  users: Option[];
  initial?: { id: number; name: string; owner_id: number | null };
  onDone?: () => void;
}) {
  const { state, pending, formProps } = useActionForm(initial ? updateCashboxAction : addCashboxAction, {
    onSuccess: onDone,
  });
  return (
    <form {...formProps}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input name="name" required maxLength={60} defaultValue={initial?.name} placeholder="Kassa nomi" aria-label="Kassa nomi" className="input" />
        <select name="owner_id" defaultValue={initial?.owner_id ?? ""} aria-label="Kassir" className="input">
          <option value="">Kassir biriktirilmagan</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>Kassir: {u.name}</option>
          ))}
        </select>
        <button type="submit" disabled={pending} className="btn-primary shrink-0">
          {pending ? "…" : initial ? "Saqlash" : "Qo'shish"}
        </button>
      </div>
      {state?.error && <p role="alert" className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state?.ok && !initial && <p role="status" className="mt-2 text-sm text-emerald-700">{state.ok}</p>}
    </form>
  );
}

export function CashboxEdit({ users, cashbox }: { users: Option[]; cashbox: { id: number; name: string; owner_id: number | null } }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} title="Tahrirlash" aria-label="Tahrirlash" className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
        <Pencil size={15} />
      </button>
    );
  return (
    <div className="basis-full pt-2">
      <CashboxForm users={users} initial={cashbox} onDone={() => setOpen(false)} />
    </div>
  );
}
