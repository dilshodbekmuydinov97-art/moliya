import { formatMoney } from "@/lib/format";

/** Yo'nalishlar bo'yicha gorizontal ustunlar (bitta seriya, bitta rang). */
export function BreakdownList({
  items,
  tone,
  empty,
}: {
  items: { name: string; total: number; count: number }[];
  tone: "income" | "expense";
  empty: string;
}) {
  if (items.length === 0) return <p className="py-8 text-center text-sm text-slate-400">{empty}</p>;
  const sum = items.reduce((a, b) => a + b.total, 0);
  const max = items[0].total;
  return (
    <ul className="space-y-3.5">
      {items.map((it) => {
        const pct = sum > 0 ? (it.total / sum) * 100 : 0;
        return (
          <li key={it.name} title={`${it.name}: ${formatMoney(it.total)} · ${it.count} ta yozuv`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-slate-700">{it.name}</span>
              <span className="tabular shrink-0 font-medium">
                {formatMoney(it.total)}
                <span className="ml-2 inline-block w-11 text-right font-normal text-slate-500">{pct.toFixed(0)}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div
                className={`h-2 rounded-full ${tone === "income" ? "bg-income" : "bg-expense"}`}
                style={{ width: `${Math.max((it.total / max) * 100, 2)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
