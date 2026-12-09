"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatMoney, MONTHS, MONTHS_SHORT } from "@/lib/format";

type Row = { month: string; income: number; expense: number };

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { payload: Row }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null;
  const r = payload[0].payload;
  const [y, m] = label.split("-").map(Number);
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm shadow-lg">
      <div className="mb-1 font-medium">{MONTHS[m - 1]} {y}</div>
      <div className="flex items-center gap-2 text-zinc-600">
        <span className="h-2.5 w-2.5 rounded-sm bg-income" /> Kirim:
        <span className="tabular ml-auto pl-3 font-medium text-zinc-900">{formatMoney(r.income)}</span>
      </div>
      <div className="flex items-center gap-2 text-zinc-600">
        <span className="h-2.5 w-2.5 rounded-sm bg-expense" /> Chiqim:
        <span className="tabular ml-auto pl-3 font-medium text-zinc-900">{formatMoney(r.expense)}</span>
      </div>
      <div className="mt-1 border-t border-zinc-100 pt-1 text-zinc-600">
        Farq: <span className="tabular font-medium text-zinc-900">{formatMoney(r.income - r.expense)}</span>
      </div>
    </div>
  );
}

export function MonthlyChart({ data }: { data: Row[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#ececec" />
          <XAxis
            dataKey="month"
            tickFormatter={(m: string) => MONTHS_SHORT[Number(m.slice(5)) - 1]}
            tickLine={false}
            axisLine={{ stroke: "#d4d4d4" }}
            tick={{ fill: "#666", fontSize: 12 }}
          />
          <YAxis
            tickFormatter={formatCompact}
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: "#666", fontSize: 12 }}
          />
          <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
          <Bar dataKey="income" name="Kirim" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="expense" name="Chiqim" fill="var(--color-expense)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
