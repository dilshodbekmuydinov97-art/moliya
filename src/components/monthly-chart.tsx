"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatMoney, MONTHS, MONTHS_SHORT } from "@/lib/format";

type Row = { month: string; income: number; expense: number };

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { payload: Row }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null;
  const r = payload[0].payload;
  const [y, m] = label.split("-").map(Number);
  return (
    <div className="rounded-xl bg-navy px-3.5 py-2.5 text-sm text-white shadow-xl">
      <div className="mb-1.5 font-bold">{MONTHS[m - 1]} {y}</div>
      <div className="flex items-center gap-2 text-slate-300">
        <span className="h-2.5 w-2.5 rounded-full bg-income" /> Kirim
        <span className="tabular ml-auto pl-4 font-semibold text-white">{formatMoney(r.income)}</span>
      </div>
      <div className="flex items-center gap-2 text-slate-300">
        <span className="h-2.5 w-2.5 rounded-full bg-expense" /> Chiqim
        <span className="tabular ml-auto pl-4 font-semibold text-white">{formatMoney(r.expense)}</span>
      </div>
      <div className="mt-1.5 border-t border-white/10 pt-1.5 text-slate-300">
        Farq: <span className="tabular font-semibold text-white">{formatMoney(r.income - r.expense)}</span>
      </div>
    </div>
  );
}

/** Tanlangan oy to'liq rangda, qolganlari xiraroq. */
export function MonthlyChart({ data, selected }: { data: Row[]; selected: string }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={3} barCategoryGap="28%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 4" />
          <XAxis
            dataKey="month"
            tickFormatter={(m: string) => MONTHS_SHORT[Number(m.slice(5)) - 1]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#64748b", fontSize: 12 }}
          />
          <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} width={56} tick={{ fill: "#64748b", fontSize: 12 }} />
          <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(15,23,42,0.04)", radius: 8 }} />
          <Bar dataKey="income" name="Kirim" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={14}>
            {data.map((r) => (
              <Cell key={r.month} fillOpacity={r.month === selected ? 1 : 0.4} />
            ))}
          </Bar>
          <Bar dataKey="expense" name="Chiqim" fill="var(--color-expense)" radius={[4, 4, 0, 0]} maxBarSize={14}>
            {data.map((r) => (
              <Cell key={r.month} fillOpacity={r.month === selected ? 1 : 0.4} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
