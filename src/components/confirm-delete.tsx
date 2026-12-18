"use client";

import { Trash2 } from "lucide-react";

/** O'chirishdan oldin tasdiq so'raydigan kichik tugma. */
export function ConfirmDelete({
  action,
  id,
  message,
  label = "O'chirish",
  extra = {},
}: {
  action: (fd: FormData) => Promise<void>;
  id: number;
  message: string;
  label?: string;
  /** Qo'shimcha yashirin maydonlar */
  extra?: Record<string, string>;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {Object.entries(extra).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button
        type="submit"
        title={label}
        aria-label={label}
        className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
      >
        <Trash2 size={16} />
      </button>
    </form>
  );
}
