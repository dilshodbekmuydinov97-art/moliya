import type { Kind, LedgerFilter, LedgerRow } from "./data";
import { currentMonth, isValidMonth } from "./format";

export type KassaSP = { oy?: string; tur?: string; yonalish?: string; usul?: string; kassa?: string; q?: string };

export function parseKassaParams(sp: KassaSP): LedgerFilter {
  const kind: Kind | undefined = sp.tur === "kirim" ? "income" : sp.tur === "chiqim" ? "expense" : undefined;
  return {
    month: isValidMonth(sp.oy) ? sp.oy : currentMonth(),
    kind,
    categoryId: Number(sp.yonalish) || undefined,
    paymentTypeId: Number(sp.usul) || undefined,
    cashboxId: Number(sp.kassa) || undefined,
    q: sp.q?.slice(0, 100) || undefined,
  };
}

/** Qatorning berilgan kassalar nuqtai nazaridan ishorali summasi (umumiy ko'rinishda ko'chirish 0). */
export function signedAmount(r: LedgerRow, ids?: number[]): number {
  switch (r.type) {
    case "income":
    case "debt_in":
      return r.amount;
    case "expense":
    case "debt_out":
      return -r.amount;
    case "transfer":
      if (!ids) return 0;
      {
        const inTo = r.to_cashbox_id !== null && ids.includes(r.to_cashbox_id);
        const inFrom = r.cashbox_id !== null && ids.includes(r.cashbox_id);
        if (inTo === inFrom) return 0;
        return inTo ? r.amount : -r.amount;
      }
  }
}

/** 2026-12-07 → 07.12.2026 */
export function dotDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
