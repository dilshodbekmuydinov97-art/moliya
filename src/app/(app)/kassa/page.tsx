import Link from "next/link";
import { Suspense } from "react";
import { Pencil } from "lucide-react";
import { listCategories, listPaymentTypes, listTransactions, type Kind, type Transaction } from "@/lib/data";
import { currentMonth, dateLabel, formatMoney, isValidMonth, todayISO } from "@/lib/format";
import { createTransactionAction, deleteTransactionAction } from "@/app/actions";
import { TransactionForm } from "@/components/transaction-form";
import { MonthPicker } from "@/components/month-picker";
import { FilterBar } from "@/components/filter-bar";
import { ConfirmDelete } from "@/components/confirm-delete";
import { KindBadge, TxAmount } from "@/components/tx-amount";

type SP = { oy?: string; tur?: string; yonalish?: string; usul?: string };

export default async function KassaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const month = isValidMonth(sp.oy) ? sp.oy : currentMonth();
  const kind: Kind | undefined = sp.tur === "kirim" ? "income" : sp.tur === "chiqim" ? "expense" : undefined;
  const categoryId = Number(sp.yonalish) || undefined;
  const paymentTypeId = Number(sp.usul) || undefined;

  const [categories, paymentTypes, txs] = await Promise.all([
    listCategories(),
    listPaymentTypes(),
    listTransactions({ month, kind, categoryId, paymentTypeId }),
  ]);

  const income = txs.filter((t) => t.kind === "income").reduce((a, t) => a + t.amount, 0);
  const expense = txs.filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);

  const days = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (!days.has(t.date)) days.set(t.date, []);
    days.get(t.date)!.push(t);
  }

  const keepParams: Record<string, string> = {};
  if (sp.tur) keepParams.tur = sp.tur;
  if (sp.yonalish) keepParams.yonalish = sp.yonalish;
  if (sp.usul) keepParams.usul = sp.usul;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kassa</h1>
        <p className="mt-1 text-sm text-zinc-500">Kundalik kirim va chiqimlarni kiriting.</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <section className="card p-5 lg:sticky lg:top-8">
          <h2 className="mb-4 font-semibold">Yangi yozuv</h2>
          <TransactionForm
            action={createTransactionAction}
            categories={categories}
            paymentTypes={paymentTypes}
            today={todayISO()}
          />
        </section>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MonthPicker month={month} basePath="/kassa" params={keepParams} />
            <Suspense>
              <FilterBar categories={categories} paymentTypes={paymentTypes} />
            </Suspense>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card flex items-baseline justify-between px-4 py-3 sm:block">
              <div className="text-xs text-zinc-500">Kirim</div>
              <div className="tabular mt-0.5 font-semibold text-income-ink">{formatMoney(income)}</div>
            </div>
            <div className="card flex items-baseline justify-between px-4 py-3 sm:block">
              <div className="text-xs text-zinc-500">Chiqim</div>
              <div className="tabular mt-0.5 font-semibold text-expense-ink">{formatMoney(expense)}</div>
            </div>
            <div className="card flex items-baseline justify-between px-4 py-3 sm:block">
              <div className="text-xs text-zinc-500">Farq</div>
              <div className="tabular mt-0.5 font-semibold">{formatMoney(income - expense)}</div>
            </div>
          </div>

          {txs.length === 0 ? (
            <div className="card px-6 py-14 text-center text-sm text-zinc-400">Bu davrda yozuv topilmadi.</div>
          ) : (
            <div className="space-y-4">
              {[...days.entries()].map(([date, list]) => {
                const dayIn = list.filter((t) => t.kind === "income").reduce((a, t) => a + t.amount, 0);
                const dayOut = list.filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);
                return (
                  <div key={date} className="card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-sm">
                      <span className="font-medium">{dateLabel(date)}</span>
                      <span className="tabular flex gap-4 text-xs text-zinc-500">
                        {dayIn > 0 && <span>Kirim: <b className="font-medium text-income-ink">{formatMoney(dayIn)}</b></span>}
                        {dayOut > 0 && <span>Chiqim: <b className="font-medium text-expense-ink">{formatMoney(dayOut)}</b></span>}
                      </span>
                    </div>
                    <ul className="divide-y divide-zinc-100">
                      {list.map((t) => (
                        <li key={t.id} className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-start sm:gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="shrink-0 pt-0.5"><KindBadge kind={t.kind} /></div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm break-words whitespace-pre-line">{t.note}</p>
                            <p className="mt-0.5 text-xs text-zinc-500">
                              {t.category} · {t.payment_type}
                              {t.user_name && <> · {t.user_name}</>}
                            </p>
                          </div>
                          </div>
                          <div className="flex shrink-0 items-center justify-end gap-1">
                            <span className="mr-auto pl-[68px] sm:mr-2 sm:pl-0"><TxAmount kind={t.kind} amount={t.amount} /></span>
                            <Link
                              href={`/kassa/${t.id}`}
                              title="Tahrirlash"
                              aria-label="Tahrirlash"
                              className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900"
                            >
                              <Pencil size={15} />
                            </Link>
                            <ConfirmDelete
                              action={deleteTransactionAction}
                              id={t.id}
                              message={`Bu yozuvni o'chirasizmi?\n${t.note}\n${formatMoney(t.amount)}`}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
