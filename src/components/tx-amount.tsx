import { formatMoney } from "@/lib/format";

export function TxAmount({ kind, amount }: { kind: "income" | "expense"; amount: number }) {
  return (
    <span className={`tabular font-medium ${kind === "income" ? "text-income-ink" : "text-expense-ink"}`}>
      {kind === "income" ? "+" : "−"}
      {formatMoney(amount)}
    </span>
  );
}

export function KindBadge({ kind }: { kind: "income" | "expense" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        kind === "income" ? "bg-emerald-50 text-income-ink" : "bg-rose-50 text-expense-ink"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${kind === "income" ? "bg-income" : "bg-expense"}`} />
      {kind === "income" ? "Kirim" : "Chiqim"}
    </span>
  );
}
