import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { requirePerm } from "@/lib/auth";
import { DonutChart, type Slice } from "@/components/donut-chart";
import { getFlows, listAllCategories, listCashboxes, type Breakdown } from "@/lib/data";
import { dateLabel, formatMoney, monthRange, shiftMonth, todayISO } from "@/lib/format";

type SP = { dan?: string; gacha?: string; kirim?: string | string[]; chiqim?: string | string[]; kassa?: string };

const INCOME_COLOR = "#10b981";
const EXPENSE_COLOR = "#e11d48";
// Bir rangning to'qdan ochga qarab tuslari; qolganlari "Boshqalar" ga yig'iladi
const INCOME_RAMP = ["#065f46", "#059669", "#34d399", "#6ee7b7", "#a7f3d0"];
const EXPENSE_RAMP = ["#881337", "#e11d48", "#fb7185", "#fda4af", "#fecdd3"];
const OTHER_COLOR = "#cbd5e1";
const num = (v: number) => formatMoney(v).replace(" so'm", "");

const isISO = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const ids = (v?: string | string[]) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

function toSlices(items: Breakdown[], ramp: string[]): Slice[] {
  const top = items.slice(0, ramp.length);
  const rest = items.slice(ramp.length).reduce((a, b) => a + b.total, 0);
  const slices = top.map((it, i) => ({ name: it.name, value: it.total, color: ramp[i] }));
  if (rest > 0) slices.push({ name: "Boshqalar", value: rest, color: OTHER_COLOR });
  return slices;
}

function Legend({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (total === 0) return <p className="py-3 text-center text-sm text-slate-400">Bu oraliqda yozuv yo&apos;q.</p>;
  return (
    <ul className="space-y-2.5">
      {slices.map((s) => (
        <li key={s.name} className="flex items-center gap-2.5 text-sm">
          <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: s.color }} />
          <span className="min-w-0 flex-1 truncate text-slate-700">{s.name}</span>
          <span className="tabular font-semibold whitespace-nowrap">{formatMoney(s.value)}</span>
          <span className="tabular w-11 text-right text-slate-500">{((s.value / total) * 100).toFixed(0)}%</span>
        </li>
      ))}
    </ul>
  );
}

function Chip({ name, value, label, checked, tone }: { name: string; value: number; label: string; checked: boolean; tone: "income" | "expense" }) {
  const on =
    tone === "income"
      ? "has-checked:border-income has-checked:bg-income has-checked:text-white"
      : "has-checked:border-expense has-checked:bg-expense has-checked:text-white";
  return (
    <label className={`cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition select-none hover:border-slate-300 has-focus-visible:ring-4 has-focus-visible:ring-navy-3/20 ${on}`}>
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="sr-only" />
      {label}
    </label>
  );
}

export default async function FlowsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm((p) => p.viewAll);
  const sp = await searchParams;
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  let from = isISO(sp.dan) ? sp.dan! : monthStart;
  let to = isISO(sp.gacha) ? sp.gacha! : today;
  if (from > to) [from, to] = [to, from];
  const incomeCats = ids(sp.kirim);
  const expenseCats = ids(sp.chiqim);
  const cashboxId = Number(sp.kassa) || undefined;

  const [data, categories, cashboxes] = await Promise.all([
    getFlows({ from, to, incomeCats, expenseCats, cashboxId }),
    listAllCategories(),
    listCashboxes(),
  ]);
  const incomeTypes = categories.filter((c) => c.kind === "income");
  const expenseTypes = categories.filter((c) => c.kind === "expense");

  // Tez tanlash: kategoriya va kassa filtrlari saqlanadi
  const presetHref = (dan: string, gacha: string) => {
    const q = new URLSearchParams({ dan, gacha });
    incomeCats.forEach((id) => q.append("kirim", String(id)));
    expenseCats.forEach((id) => q.append("chiqim", String(id)));
    if (cashboxId) q.set("kassa", String(cashboxId));
    return `/kirim-chiqim?${q.toString()}`;
  };
  const prev = monthRange(shiftMonth(today.slice(0, 7), -1));
  const prevEnd = new Date(Date.parse(prev.end) - 86400000).toISOString().slice(0, 10);
  const d30 = new Date(Date.parse(today) - 29 * 86400000).toISOString().slice(0, 10);
  const presets = [
    { label: "Bu oy", dan: monthStart, gacha: today },
    { label: "O'tgan oy", dan: prev.start, gacha: prevEnd },
    { label: "So'nggi 30 kun", dan: d30, gacha: today },
    { label: "Bu yil", dan: `${today.slice(0, 4)}-01-01`, gacha: today },
  ];

  const net = data.income - data.expense;
  const totalSlices: Slice[] = [
    { name: "Kirim", value: data.income, color: INCOME_COLOR },
    { name: "Chiqim", value: data.expense, color: EXPENSE_COLOR },
  ];
  const incomeSlices = toSlices(data.incomeByCategory, INCOME_RAMP);
  const expenseSlices = toSlices(data.expenseByCategory, EXPENSE_RAMP);
  const filtered = incomeCats.length > 0 || expenseCats.length > 0 || cashboxId;
  const box = cashboxes.find((k) => k.id === cashboxId);

  return (
    <div className="space-y-6">
      <PageHeader title="Kirim-chiqim" description="Jami kirim va chiqimlar aylana diagrammada: turlar, sana oralig'i va kassa bo'yicha." />

      <form action="/kirim-chiqim" method="get" className="card space-y-5 p-5">
        <div className="flex items-center gap-2 font-bold">
          <SlidersHorizontal size={17} className="text-navy-3" /> Filtrlar
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[180px_180px_220px_1fr] lg:items-end">
          <div>
            <label htmlFor="dan" className="label">Dan</label>
            <input id="dan" name="dan" type="date" defaultValue={from} max={today} className="input" />
          </div>
          <div>
            <label htmlFor="gacha" className="label">Gacha</label>
            <input id="gacha" name="gacha" type="date" defaultValue={to} className="input" />
          </div>
          <div>
            <label htmlFor="kassa" className="label">Kassa</label>
            <select id="kassa" name="kassa" defaultValue={cashboxId ?? ""} className="input">
              <option value="">Barcha kassalar</option>
              {cashboxes.map((k) => (
                <option key={k.id} value={k.id}>{k.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const active = p.dan === from && p.gacha === to;
              return (
                <Link
                  key={p.label}
                  href={presetHref(p.dan, p.gacha)}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    active ? "bg-navy text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {p.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <fieldset>
            <legend className="label">
              Kirim turlari <span className="font-normal text-slate-400">(hech biri tanlanmasa — hammasi)</span>
            </legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {incomeTypes.map((c) => (
                <Chip key={c.id} name="kirim" value={c.id} label={c.name} checked={incomeCats.includes(c.id)} tone="income" />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">
              Chiqim turlari <span className="font-normal text-slate-400">(hech biri tanlanmasa — hammasi)</span>
            </legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {expenseTypes.map((c) => (
                <Chip key={c.id} name="chiqim" value={c.id} label={c.name} checked={expenseCats.includes(c.id)} tone="expense" />
              ))}
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <button type="submit" className="btn-primary px-6">Ko&apos;rsatish</button>
          {(filtered || from !== monthStart || to !== today) && (
            <Link href="/kirim-chiqim" className="text-sm font-semibold text-slate-500 hover:text-navy">Tozalash</Link>
          )}
          <span className="ml-auto text-sm text-slate-500">
            {dateLabel(from)} — {dateLabel(to)}
            {box && <> · {box.name}</>}
          </span>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="font-bold">Jami kirim va chiqim</h2>
          <p className="mb-5 text-sm text-slate-500">
            {data.incomeCount} ta kirim · {data.expenseCount} ta chiqim
          </p>
          <DonutChart
            data={totalSlices}
            centerLabel={net >= 0 ? "Sof foyda" : "Sof zarar"}
            centerValue={num(net)}
            centerUnit="so'm"
          />
          <div className="mt-6">
            <Legend slices={totalSlices} />
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Kirim turlari</h2>
          <p className="mb-5 text-sm text-slate-500">Pul qaysi yo&apos;nalishlardan kirgan</p>
          <DonutChart data={incomeSlices} centerLabel="Jami kirim" centerValue={num(data.income)} centerUnit="so'm" />
          <div className="mt-6">
            <Legend slices={incomeSlices} />
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Chiqim turlari</h2>
          <p className="mb-5 text-sm text-slate-500">Pul qaysi yo&apos;nalishlarga sarflangan</p>
          <DonutChart data={expenseSlices} centerLabel="Jami chiqim" centerValue={num(data.expense)} centerUnit="so'm" />
          <div className="mt-6">
            <Legend slices={expenseSlices} />
          </div>
        </section>
      </div>
    </div>
  );
}
