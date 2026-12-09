import { PageHeader } from "@/components/page-header";
import { CalendarClock } from "lucide-react";
import { requirePerm } from "@/lib/auth";
import { listCashboxes, listDebts, listUsers, type Debt } from "@/lib/data";
import { dateLabel, formatMoney, todayISO } from "@/lib/format";
import { deleteDebtAction, deleteDebtPaymentAction } from "@/app/actions";
import { DebtForm, RepayForm } from "@/components/debt-forms";
import { ConfirmDelete } from "@/components/confirm-delete";

function DebtCard({ d, today, cashboxes }: { d: Debt; today: string; cashboxes: { id: number; name: string }[] }) {
  const paidPct = Math.min((d.paid / d.amount) * 100, 100);
  const closed = d.remaining <= 0;
  const overdue = !closed && d.due_date !== null && d.due_date < today;

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{d.lender}</h3>
            {closed ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">✓ To&apos;liq qaytarilgan</span>
            ) : overdue ? (
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">! Muddati o&apos;tgan</span>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            <b className="font-medium text-slate-700">{d.borrower}</b> nomidan · {dateLabel(d.date)}
            {d.cashbox && <> · {d.cashbox}ga tushgan</>}
          </p>
        </div>
        <div className="flex items-start gap-1">
          <div className="text-right">
            <div className="text-xs text-slate-500">Qolgan qarz</div>
            <div className="tabular text-lg font-bold">{formatMoney(d.remaining)}</div>
          </div>
          <ConfirmDelete
            action={deleteDebtAction}
            id={d.id}
            label="Qarzni o'chirish"
            message={`"${d.lender}" dan olingan ${formatMoney(d.amount)} qarz va uning barcha qaytarishlari o'chirilsinmi?`}
          />
        </div>
      </div>

      <p className="mt-3 text-sm break-words whitespace-pre-line text-slate-700">{d.note}</p>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-slate-500">
          <span className="tabular">Qaytarildi: {formatMoney(d.paid)}</span>
          <span className="tabular">Jami: {formatMoney(d.amount)}</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-income" style={{ width: `${paidPct}%` }} />
        </div>
      </div>

      {d.due_date && (
        <p className={`mt-3 flex items-center gap-1.5 text-xs ${overdue ? "text-red-700" : "text-slate-500"}`}>
          <CalendarClock size={14} /> Qaytarish muddati: {dateLabel(d.due_date)}
        </p>
      )}

      {d.payments.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <h4 className="mb-1 text-xs font-medium tracking-wide text-slate-500 uppercase">Qaytarishlar</h4>
          <ul className="divide-y divide-slate-100">
            {d.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-32 shrink-0 text-slate-500">{dateLabel(p.date)}</span>
                <span className="min-w-0 flex-1 truncate text-slate-600">
                  {p.note || "—"}
                  {p.cashbox && <span className="text-slate-400"> · {p.cashbox}dan</span>}
                  {p.user_name && <span className="text-slate-400"> · {p.user_name}</span>}
                </span>
                <span className="tabular font-medium">{formatMoney(p.amount)}</span>
                <ConfirmDelete
                  action={deleteDebtPaymentAction}
                  id={p.id}
                  label="Qaytarishni o'chirish"
                  message={`${dateLabel(p.date)} dagi ${formatMoney(p.amount)} qaytarish o'chirilsinmi?`}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {!closed && (
        <div className="mt-4">
          <RepayForm debtId={d.id} remaining={d.remaining} today={today} cashboxes={cashboxes} />
        </div>
      )}
    </article>
  );
}

export default async function DebtsPage() {
  const { user: me } = await requirePerm((p) => p.isManager);
  const [debts, users, boxes] = await Promise.all([listDebts(), listUsers(), listCashboxes()]);
  const cashboxes = boxes.map((k) => ({ id: k.id, name: k.name }));
  const today = todayISO();

  const active = debts.filter((d) => d.remaining > 0);
  const closed = debts.filter((d) => d.remaining <= 0);
  const totalRemaining = active.reduce((a, d) => a + d.remaining, 0);
  const byUser = users
    .map((u) => ({
      name: u.name,
      remaining: active.filter((d) => d.borrower_id === u.id).reduce((a, d) => a + d.remaining, 0),
    }))
    .filter((u) => u.remaining > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Qarzlar" description="Tushum yo'q paytda olingan qarzlar va ularning qaytarilishi." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy-2 to-navy-3 p-5 text-white shadow-lg shadow-blue-950/20">
          <div className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-white/10" />
          <div className="relative">
            <div className="text-sm text-blue-200">Jami qolgan qarz</div>
            <div className="tabular mt-2 text-2xl font-extrabold tracking-tight">{formatMoney(totalRemaining)}</div>
            <div className="mt-2 text-xs text-blue-200">{active.length} ta faol qarz</div>
          </div>
        </div>
        {byUser.map((u) => (
          <div key={u.name} className="card p-5">
            <div className="text-sm text-slate-500">{u.name} nomidan</div>
            <div className="tabular mt-2 text-2xl font-extrabold tracking-tight">{formatMoney(u.remaining)}</div>
            <div className="mt-2 text-xs text-slate-500">qaytarilishi kerak</div>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <section className="card p-5 lg:sticky lg:top-8">
          <h2 className="mb-4 font-bold">Qarz olish</h2>
          <DebtForm users={users} meId={me.id} today={today} cashboxes={cashboxes} />
        </section>

        <section className="space-y-4">
          <h2 className="font-bold">Faol qarzlar</h2>
          {active.length === 0 ? (
            <div className="card px-6 py-12 text-center text-sm text-slate-400">Qaytarilmagan qarz yo&apos;q.</div>
          ) : (
            active.map((d) => <DebtCard key={d.id} d={d} today={today} cashboxes={cashboxes} />)
          )}

          {closed.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer list-none py-2 text-sm font-medium text-slate-600 hover:text-slate-900">
                <span className="inline-block transition group-open:rotate-90">›</span> Qaytarilgan qarzlar ({closed.length})
              </summary>
              <div className="mt-2 space-y-4">
                {closed.map((d) => <DebtCard key={d.id} d={d} today={today} cashboxes={cashboxes} />)}
              </div>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}
