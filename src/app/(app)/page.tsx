import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, HandCoins, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { getDashboard } from "@/lib/data";
import { requirePerm } from "@/lib/auth";
import { currentMonth, dateLabel, formatCompact, formatMoney, isValidMonth, monthLabel } from "@/lib/format";
import { MonthPicker } from "@/components/month-picker";
import { MonthlyChart } from "@/components/monthly-chart";
import { BreakdownList } from "@/components/breakdown";
import { PageHeader } from "@/components/page-header";
import { KindBadge, TxAmount } from "@/components/tx-amount";
import { CalendarWidget } from "@/components/calendar-widget";
import { getCalendar } from "@/lib/calendar";

function MoneyValue({ value, className = "" }: { value: number; className?: string }) {
  const [num] = formatMoney(value).split(" so'm");
  return (
    <div className={`tabular font-extrabold tracking-tight whitespace-nowrap ${className}`}>
      {num}
      <span className="ml-1 text-sm font-semibold opacity-60">so&apos;m</span>
    </div>
  );
}

function Change({ now, prev, goodWhenUp }: { now: number; prev: number; goodWhenUp: boolean }) {
  if (prev === 0) return <span className="text-xs text-slate-400">O&apos;tgan oyda yozuv yo&apos;q</span>;
  const pct = ((now - prev) / prev) * 100;
  const up = pct >= 0;
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="flex items-center gap-1 text-xs text-slate-500">
      <span className={`inline-flex items-center font-bold ${good ? "text-emerald-600" : "text-rose-600"}`}>
        <Icon size={14} strokeWidth={2.5} />
        {Math.abs(pct).toFixed(0)}%
      </span>
      o&apos;tgan oyga nisbatan
    </span>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
  children,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  tone: "income" | "expense" | "navy";
  children?: React.ReactNode;
}) {
  const chip =
    tone === "income" ? "bg-emerald-50 text-emerald-600" : tone === "expense" ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-navy-3";
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${chip}`}>
          <Icon size={18} strokeWidth={2} />
        </span>
      </div>
      <MoneyValue value={value} className="mt-3 text-[26px]" />
      <div className="mt-1.5 min-h-4">{children}</div>
    </div>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ oy?: string }> }) {
  const { oy } = await searchParams;
  const month = isValidMonth(oy) ? oy : currentMonth();
  const { user: me, perms } = await requirePerm((p) => p.viewAll);
  const [d, cal] = await Promise.all([getDashboard(month), perms.isManager ? getCalendar(month) : null]);
  const profit = d.income - d.expense;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`Xush kelibsiz, ${me.name} 👋`} title="Dashboard">
        <MonthPicker month={month} basePath="/" />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy via-navy-2 to-navy-3 p-7 text-white shadow-lg shadow-blue-950/20">
          <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute right-16 -bottom-20 h-44 w-44 rounded-full bg-white/5" />
          <div className="relative">
            <div className="text-sm text-blue-200">Kassa qoldig&apos;i</div>
            <MoneyValue value={d.balance} className="mt-2 text-4xl" />
            <div className="mt-1 text-xs text-blue-200/80">{monthLabel(month)} oxiriga, qarzlar bilan</div>
            <div className="mt-8 grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-blue-200">Sof foyda</div>
                <div className="tabular mt-0.5 font-bold">{profit >= 0 ? "+" : ""}{formatMoney(profit)}</div>
              </div>
              <div>
                <div className="text-xs text-blue-200">Qolgan qarz</div>
                <div className="tabular mt-0.5 font-bold">{formatMoney(d.debtOutstanding)}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:col-span-2">
          <Stat label="Oylik kirim" value={d.income} icon={TrendingUp} tone="income">
            <Change now={d.income} prev={d.prevIncome} goodWhenUp />
          </Stat>
          <Stat label="Oylik chiqim" value={d.expense} icon={TrendingDown} tone="expense">
            <Change now={d.expense} prev={d.prevExpense} goodWhenUp={false} />
          </Stat>
          <Stat label="Sof foyda" value={profit} icon={PiggyBank} tone="navy">
            <span className="text-xs text-slate-500">
              {d.income > 0 ? `Kirimning ${((profit / d.income) * 100).toFixed(0)}% qismi` : "Kirim − chiqim"}
            </span>
          </Stat>
          <Link href="/qarzlar" className="block rounded-2xl transition hover:-translate-y-0.5">
            <Stat label="Qolgan qarz" value={d.debtOutstanding} icon={HandCoins} tone="expense">
              <span className="text-xs text-slate-500">
                {d.debtBorrowed > 0 || d.debtRepaid > 0
                  ? `Bu oy: ${formatCompact(d.debtBorrowed)} olindi, ${formatCompact(d.debtRepaid)} qaytarildi`
                  : "Bu oy qarz harakati yo'q"}
              </span>
            </Stat>
          </Link>
        </div>
      </div>

      {cal && <CalendarWidget cal={cal} />}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Kirim va chiqim</h2>
              <p className="text-xs text-slate-500">So&apos;nggi 12 oy</p>
            </div>
            <div className="flex items-center gap-4 text-sm font-medium text-slate-600">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-income" />Kirim</span>
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-expense" />Chiqim</span>
            </div>
          </div>
          <MonthlyChart data={d.monthly} selected={month} />
        </section>

        <section className="card space-y-6 p-6">
          <div>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">Kirim yo&apos;nalishlari</h2>
              <span className="text-xs text-slate-500">{d.incomeCount} ta yozuv</span>
            </div>
            <BreakdownList items={d.incomeByCategory} tone="income" empty="Bu oyda kirim yo'q" />
          </div>
          <div>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">Chiqim yo&apos;nalishlari</h2>
              <span className="text-xs text-slate-500">{d.expenseCount} ta yozuv</span>
            </div>
            <BreakdownList items={d.expenseByCategory} tone="expense" empty="Bu oyda chiqim yo'q" />
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="card p-6 lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold">To&apos;lov usullari</h2>
          {d.byPaymentType.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">Bu oyda yozuv yo&apos;q</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="pb-2 font-semibold">Usul</th>
                  <th className="pb-2 text-right font-semibold">Kirim</th>
                  <th className="pb-2 text-right font-semibold">Chiqim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.byPaymentType.map((p) => (
                  <tr key={p.name}>
                    <td className="py-3 font-medium text-slate-700">{p.name}</td>
                    <td className="tabular py-3 text-right font-semibold text-income-ink">{formatMoney(p.income)}</td>
                    <td className="tabular py-3 text-right font-semibold text-expense-ink">{formatMoney(p.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-6 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">So&apos;nggi yozuvlar</h2>
            <Link href={`/kassa?oy=${month}`} className="text-sm font-semibold text-slate-500 hover:text-navy">
              Hammasi →
            </Link>
          </div>
          {d.recent.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Bu oyda yozuv yo&apos;q.{" "}
              <Link href="/kassa" className="font-semibold text-navy underline">Kassaga yozuv qo&apos;shing</Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.recent.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <KindBadge kind={t.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{t.note}</div>
                    <div className="text-xs text-slate-500">{t.category} · {dateLabel(t.date)}</div>
                  </div>
                  <TxAmount kind={t.kind} amount={t.amount} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
