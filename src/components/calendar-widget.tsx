import Link from "next/link";
import { CalendarDays, Check } from "lucide-react";
import type { CalendarMonth } from "@/lib/calendar";
import { formatCompact, formatMoney, monthLabel, todayISO } from "@/lib/format";
import { dotDate } from "@/lib/kassa-params";
import { ownerColor } from "@/lib/owner-colors";

/** Dashboard uchun: oyning xarajat rejasi va kerakli tushum */
export function CalendarWidget({ cal }: { cal: CalendarMonth }) {
  const today = todayISO();
  const progress = cal.needed > 0 ? Math.min(100, Math.round((cal.incomeActual / cal.needed) * 100)) : 0;
  const next = cal.items.filter((i) => !i.payment).slice(0, 5);
  return (
    <section className="card p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <CalendarDays size={18} className="text-navy" /> Xarajatlar kalendari
        </h2>
        <Link href={`/kalendar?oy=${cal.month}`} className="text-sm font-semibold text-slate-500 hover:text-navy">
          Kalendarni ochish →
        </Link>
      </div>
      {cal.items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          {monthLabel(cal.month)} uchun xarajat rejasi yo&apos;q.{" "}
          <Link href={`/kalendar?oy=${cal.month}`} className="font-semibold text-navy underline">Qo&apos;shish</Link>
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div>
            <div className="text-xs text-slate-500">Oyga kerakli tushum</div>
            <div className="tabular mt-1 text-2xl font-extrabold">{formatMoney(cal.needed)}</div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-slate-500">
              <span>Tushdi: {formatCompact(cal.incomeActual)}</span>
              <span>{progress}%</span>
            </div>
            <div className="mt-3 text-sm">
              Yana kerak: <b className="tabular">{formatMoney(cal.neededLeft)}</b>
              {cal.daysLeft > 0 && cal.neededLeft > 0 && (
                <span className="text-slate-500"> · kuniga {formatCompact(cal.perDay)}</span>
              )}
            </div>
            <ul className="mt-4 space-y-1.5 text-sm">
              {cal.byOwner.map((o) => (
                <li key={String(o.owner_id)} className="flex justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className={`h-2.5 w-2.5 rounded-sm ${ownerColor(o.owner).dot}`} />
                    {o.owner}
                  </span>
                  <span className="tabular font-semibold">
                    {formatCompact(o.total)}
                    {o.remaining > 0 && <span className="font-normal text-amber-700"> · qoldi {formatCompact(o.remaining)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-2">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <span>Navbatdagi to&apos;lovlar</span>
              <span>
                Yopildi {formatCompact(cal.paid)} / {formatCompact(cal.total)}
              </span>
            </div>
            {next.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                <Check size={16} /> Bu oyning barcha xarajatlari yopildi
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {next.map((x) => {
                  const late = x.due < today;
                  return (
                    <li key={x.plan_id} className="flex items-center gap-3 py-2.5">
                      <span
                        className={`tabular w-14 shrink-0 rounded-lg px-2 py-1 text-center text-xs font-bold ${
                          late ? "bg-red-50 text-red-700" : x.status === "soon" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {dotDate(x.due).slice(0, 5)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{x.title}</div>
                        <div className="text-xs text-slate-500">
                          <span className={`mr-1 rounded px-1.5 py-px font-semibold ${ownerColor(x.owner).soft}`}>{x.owner}</span>
                          {x.type ? ` · ${x.type}` : ""}
                          {late && <span className="font-semibold text-red-600"> · muddati o&apos;tgan</span>}
                        </div>
                      </div>
                      <span className="tabular text-sm font-bold">{formatMoney(x.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
