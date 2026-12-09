import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { getDashboard } from "@/lib/data";
import { currentMonth, dateLabel, formatCompact, formatMoney, isValidMonth, monthLabel } from "@/lib/format";
import { MonthPicker } from "@/components/month-picker";
import { MonthlyChart } from "@/components/monthly-chart";
import { BreakdownList } from "@/components/breakdown";
import { KindBadge, TxAmount } from "@/components/tx-amount";

function Change({ now, prev, goodWhenUp }: { now: number; prev: number; goodWhenUp: boolean }) {
  if (prev === 0) return <span className="text-xs text-zinc-400">Oldingi oyda yozuv yo&apos;q</span>;
  const pct = ((now - prev) / prev) * 100;
  const up = pct >= 0;
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="flex items-center gap-1 text-xs text-zinc-500">
      <span className={`inline-flex items-center font-medium ${good ? "text-emerald-700" : "text-red-700"}`}>
        <Icon size={14} />
        {Math.abs(pct).toFixed(0)}%
      </span>
      o&apos;tgan oyga nisbatan
    </span>
  );
}

function MoneyValue({ value }: { value: number }) {
  const [num] = formatMoney(value).split(" so'm");
  return (
    <div className="tabular mt-2 text-2xl font-semibold tracking-tight whitespace-nowrap xl:text-xl 2xl:text-2xl">
      {num}
      <span className="ml-1 text-sm font-normal text-zinc-500">so&apos;m</span>
    </div>
  );
}

function Stat({ label, value, children, dot }: { label: string; value: number; children?: React.ReactNode; dot?: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
        {label}
      </div>
      <MoneyValue value={value} />
      <div className="mt-2 min-h-4">{children}</div>
    </div>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ oy?: string }> }) {
  const { oy } = await searchParams;
  const month = isValidMonth(oy) ? oy : currentMonth();
  const d = await getDashboard(month);
  const profit = d.income - d.expense;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">{monthLabel(month)} bo&apos;yicha moliyaviy ko&apos;rsatkichlar</p>
        </div>
        <MonthPicker month={month} basePath="/" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Oylik kirim" value={d.income} dot="bg-income">
          <Change now={d.income} prev={d.prevIncome} goodWhenUp />
        </Stat>
        <Stat label="Oylik chiqim" value={d.expense} dot="bg-expense">
          <Change now={d.expense} prev={d.prevExpense} goodWhenUp={false} />
        </Stat>
        <Stat label="Sof foyda" value={profit}>
          <span className="text-xs text-zinc-500">
            {d.income > 0 ? `Kirimning ${((profit / d.income) * 100).toFixed(0)}% qismi` : "Kirim − chiqim"}
          </span>
        </Stat>
        <Stat label="Kassa qoldig'i" value={d.balance}>
          <span className="text-xs text-zinc-500">Oy oxiriga, qarzlar bilan</span>
        </Stat>
        <Link href="/qarzlar" className="card block p-5 transition hover:border-zinc-300">
          <div className="text-sm text-zinc-500">Qolgan qarz</div>
          <MoneyValue value={d.debtOutstanding} />
          <div className="mt-2 text-xs text-zinc-500">
            {d.debtBorrowed > 0 || d.debtRepaid > 0
              ? `Bu oy: ${formatCompact(d.debtBorrowed)} olindi, ${formatCompact(d.debtRepaid)} qaytarildi`
              : "Bu oy qarz harakati yo'q"}
          </div>
        </Link>
      </div>

      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">So&apos;nggi 12 oy: kirim va chiqim</h2>
          <div className="flex items-center gap-4 text-sm text-zinc-600">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-income" />Kirim</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-expense" />Chiqim</span>
          </div>
        </div>
        <MonthlyChart data={d.monthly} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-semibold">Kirim yo&apos;nalishlari</h2>
            <span className="text-xs text-zinc-500">{d.incomeCount} ta yozuv</span>
          </div>
          <BreakdownList items={d.incomeByCategory} tone="income" empty="Bu oyda kirim yo'q" />
        </section>
        <section className="card p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-semibold">Chiqim yo&apos;nalishlari</h2>
            <span className="text-xs text-zinc-500">{d.expenseCount} ta yozuv</span>
          </div>
          <BreakdownList items={d.expenseByCategory} tone="expense" empty="Bu oyda chiqim yo'q" />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">To&apos;lov usullari bo&apos;yicha</h2>
          {d.byPaymentType.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">Bu oyda yozuv yo&apos;q</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-zinc-500">
                  <th className="pb-2 font-medium">Usul</th>
                  <th className="pb-2 text-right font-medium">Kirim</th>
                  <th className="pb-2 text-right font-medium">Chiqim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {d.byPaymentType.map((p) => (
                  <tr key={p.name}>
                    <td className="py-2.5 text-zinc-700">{p.name}</td>
                    <td className="tabular py-2.5 text-right">{formatMoney(p.income)}</td>
                    <td className="tabular py-2.5 text-right">{formatMoney(p.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">So&apos;nggi yozuvlar</h2>
            <Link href={`/kassa?oy=${month}`} className="text-sm text-zinc-500 hover:text-zinc-900">
              Hammasi →
            </Link>
          </div>
          {d.recent.length === 0 ? (
            <div className="py-8 text-center text-sm text-zinc-400">
              Bu oyda yozuv yo&apos;q.{" "}
              <Link href="/kassa" className="text-zinc-900 underline">Kassaga kirim yoki chiqim qo&apos;shing</Link>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {d.recent.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <KindBadge kind={t.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{t.note}</div>
                    <div className="text-xs text-zinc-500">{t.category} · {dateLabel(t.date)}</div>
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
