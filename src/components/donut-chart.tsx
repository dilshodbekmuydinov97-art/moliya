"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatMoney } from "@/lib/format";

export type Slice = { name: string; value: number; color: string };

/** Aylana (donut) diagramma, o'rtasida asosiy raqam. */
export function DonutChart({
  data,
  centerLabel,
  centerValue,
  centerUnit,
  size = 220,
}: {
  data: Slice[];
  centerLabel: string;
  centerValue: string;
  centerUnit?: string;
  size?: number;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const shown = total > 0 ? data.filter((d) => d.value > 0) : [{ name: "—", value: 1, color: "#e2e8f0" }];
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={shown}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="100%"
            paddingAngle={shown.length > 1 ? 1.5 : 0}
            stroke="#fff"
            strokeWidth={2}
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
          >
            {shown.map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          {total > 0 && (
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0];
                const v = Number(p.value);
                return (
                  <div className="rounded-xl bg-navy px-3 py-2 text-xs text-white shadow-lg">
                    <div className="font-semibold">{p.name}</div>
                    <div className="tabular mt-0.5">
                      {formatMoney(v)} · {((v / total) * 100).toFixed(1)}%
                    </div>
                  </div>
                );
              }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        <div className="text-xs font-medium text-slate-500">{centerLabel}</div>
        <div className="tabular mt-0.5 text-lg leading-tight font-extrabold whitespace-nowrap">{centerValue}</div>
        {centerUnit && <div className="text-xs font-medium text-slate-500">{centerUnit}</div>}
      </div>
    </div>
  );
}
