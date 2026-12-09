"use client";

import type { FormState } from "@/app/actions";
import { useActionForm } from "./use-action-form";

type Field = { name: string; placeholder: string; type?: string; autoComplete?: string };

/** Bir qatorli qo'shish formasi (sozlamalar uchun). */
export function InlineForm({
  action,
  fields,
  hidden = {},
  submitLabel = "Qo'shish",
  stack = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  fields: Field[];
  hidden?: Record<string, string>;
  submitLabel?: string;
  stack?: boolean;
}) {
  const { state, pending, formProps } = useActionForm(action);
  return (
    <form {...formProps}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className={stack ? "grid gap-2 sm:grid-cols-2" : "flex gap-2"}>
        {fields.map((f) => (
          <input
            key={f.name}
            name={f.name}
            type={f.type ?? "text"}
            placeholder={f.placeholder}
            autoComplete={f.autoComplete ?? "off"}
            aria-label={f.placeholder}
            required
            className="input"
          />
        ))}
        <button type="submit" disabled={pending} className="btn-primary shrink-0">
          {pending ? "…" : submitLabel}
        </button>
      </div>
      {state?.error && <p role="alert" className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p role="status" className="mt-2 text-sm text-emerald-700">{state.ok}</p>}
    </form>
  );
}
