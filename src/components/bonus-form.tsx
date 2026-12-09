"use client";

import { setBonusPercentAction } from "@/app/actions";
import { useActionForm } from "./use-action-form";

/** Kirim turi uchun xodim bonusi foizi. */
export function BonusForm({ id, value }: { id: number; value: number }) {
  const { state, pending, formProps } = useActionForm(setBonusPercentAction);
  return (
    <form {...formProps} className="flex items-center gap-1.5" title="Xodim shu turdagi kirim kiritsa, summaning shu foizi uning balansiga bonus bo'lib yoziladi">
      <input type="hidden" name="id" value={id} />
      <span className="text-xs text-slate-400">Bonus</span>
      <input
        name="bonus_percent"
        inputMode="decimal"
        defaultValue={value || ""}
        placeholder="0"
        aria-label="Bonus foizi"
        className="input w-16 px-2 py-1 text-right text-sm tabular"
      />
      <span className="text-xs text-slate-500">%</span>
      <button type="submit" disabled={pending} className="rounded-lg px-2 py-1 text-xs font-semibold text-navy-3 hover:bg-slate-100">
        {pending ? "…" : state?.ok ? "✓" : "Saqlash"}
      </button>
      {state?.error && <span role="alert" className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
