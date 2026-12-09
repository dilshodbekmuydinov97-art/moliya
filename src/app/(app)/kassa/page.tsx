import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Download, Landmark, Pencil, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { listCashboxes, listCategories, listLedger, listPaymentTypes, listUsers, type LedgerRow } from "@/lib/data";
import { formatMoney, todayISO } from "@/lib/format";
import { dotDate, parseKassaParams, signedAmount, type KassaSP } from "@/lib/kassa-params";
import { deleteTransactionAction, deleteTransferAction } from "@/app/actions";
import { MonthPicker } from "@/components/month-picker";
import { FilterBar } from "@/components/filter-bar";
import { SearchBox } from "@/components/search-box";
import { ConfirmDelete } from "@/components/confirm-delete";
import { KassaActions, type KassaFormData } from "@/components/kassa-actions";

function Amount({ value }: { value: number }) {
  const cls = value > 0 ? "text-income-ink" : value < 0 ? "text-expense-ink" : "text-slate-700";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return <span className={`tabular font-bold whitespace-nowrap ${cls}`}>{sign}{formatMoney(Math.abs(value)).replace(" so'm", "")}</span>;
}

function RowActions({ r }: { r: LedgerRow }) {
  if (r.type === "income" || r.type === "expense")
    return (
      <div className="flex justify-end">
        <Link href={`/kassa/${r.id}`} title="Tahrirlash" aria-label="Tahrirlash" className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
          <Pencil size={15} />
        </Link>
        <ConfirmDelete action={deleteTransactionAction} id={r.id} message={`Bu yozuvni o'chirasizmi?\n${r.note}\n${formatMoney(r.amount)}`} />
      </div>
    );
  if (r.type === "transfer")
    return (
      <div className="flex justify-end">
        <ConfirmDelete action={deleteTransferAction} id={r.id} message={`${r.cashbox} → ${r.to_cashbox}: ${formatMoney(r.amount)} ko'chirish o'chirilsinmi?`} />
      </div>
    );
  return (
    <div className="flex justify-end">
      <Link href="/qarzlar" className="rounded-md px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-navy">Qarzlar</Link>
    </div>
  );
}

export default async function KassaPage({ searchParams }: { searchParams: Promise<KassaSP> }) {
  const sp = await searchParams;
  const f = parseKassaParams(sp);

  const [categories, paymentTypes, cashboxes, users, rows] = await Promise.all([
    listCategories(),
    listPaymentTypes(),
    listCashboxes(),
    listUsers(),
    listLedger(f),
  ]);
  const selected = cashboxes.find((k) => k.id === f.cashboxId);
  const total = cashboxes.reduce((a, k) => a + k.balance, 0);

  const income = rows.filter((r) => r.type === "income").reduce((a, r) => a + r.amount, 0);
  const expense = rows.filter((r) => r.type === "expense").reduce((a, r) => a + r.amount, 0);

  const formData: KassaFormData = {
    categories,
    paymentTypes,
    cashboxes: cashboxes.map((k) => ({ id: k.id, name: k.name })),
    people: users.map((u) => u.name),
    today: todayISO(),
  };

  const params = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const all = { oy: sp.oy, tur: sp.tur, yonalish: sp.yonalish, usul: sp.usul, kassa: sp.kassa, q: sp.q, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) q.set(k, v);
    return q.toString();
  };
  const keepParams: Record<string, string> = {};
  for (const k of ["tur", "yonalish", "usul", "kassa", "q"] as const) if (sp[k]) keepParams[k] = sp[k]!;

  return (
    <div className="space-y-6">
      <PageHeader title="Kassa" description="Kassalar qoldig'i, kirim, chiqim va ko'chirishlar." />

      <div className="space-y-6">
        {/* Kassalar */}
        <aside className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Link
            href={`/kassa?${params({ kassa: undefined })}`}
            className={`relative flex flex-col justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy-2 to-navy-3 p-5 text-white shadow-lg shadow-blue-950/20 transition ${
              !selected ? "ring-4 ring-navy-3/30" : "opacity-90 hover:opacity-100"
            }`}
          >
            <div className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/10" />
            <div className="relative flex items-center gap-2 text-sm text-blue-200">
              <Landmark size={16} /> Umumiy kassa
            </div>
            <div className="tabular relative mt-2 text-3xl font-extrabold tracking-tight">
              {formatMoney(total).replace(" so'm", "")} <span className="text-base font-semibold text-blue-200">so&apos;m</span>
            </div>
            <div className="relative mt-1 text-xs text-blue-200">{cashboxes.length} ta kassa jami · {!selected ? "barcha yozuvlar ko'rsatilmoqda" : "hammasini ko'rish"}</div>
          </Link>

          {cashboxes.map((k) => {
            const active = selected?.id === k.id;
            return (
              <div
                key={k.id}
                className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#062b25] via-[#0a3d33] to-[#0d5c45] p-5 text-white shadow-lg shadow-emerald-950/20 transition ${
                  active ? "ring-4 ring-emerald-500/40" : ""
                }`}
              >
                <div className="pointer-events-none absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-white/5" />
                <div className="relative flex gap-4">
                  <Link href={`/kassa?${params({ kassa: String(k.id) })}`} className="min-w-0 flex-1">
                    <div className={`tabular text-2xl font-extrabold tracking-tight ${k.balance < 0 ? "text-rose-300" : ""}`}>
                      {k.balance < 0 ? "−" : ""}{formatMoney(Math.abs(k.balance)).replace(" so'm", "")}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 font-bold">
                      <Wallet size={15} className="shrink-0 text-emerald-300" />
                      <span className="truncate">{k.name}</span>
                    </div>
                    <div className="mt-1 text-xs text-emerald-100/70">
                      {k.owner_name ? `Kassir: ${k.owner_name}` : "Kassir biriktirilmagan"}
                    </div>
                    <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-200 hover:text-white">
                      {active ? "Tanlangan" : "Yozuvlarini ko'rish"} <ArrowRight size={13} />
                    </div>
                  </Link>
                  <div className="w-32 shrink-0">
                    <KassaActions cashbox={{ id: k.id, name: k.name }} data={formData} />
                  </div>
                </div>
              </div>
            );
          })}
        </aside>

        {/* Yozuvlar */}
        <section className="min-w-0 space-y-4">
          <div className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <MonthPicker month={f.month} basePath="/kassa" params={keepParams} />
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Suspense>
                  <SearchBox placeholder="Kim, tur yoki izoh bo'yicha" />
                </Suspense>
                <a href={`/kassa/excel?${params({ oy: f.month })}`} className="btn-ghost shrink-0 gap-1.5 py-2" download>
                  <Download size={16} /> Excel
                </a>
              </div>
            </div>
            <Suspense>
              <FilterBar categories={categories} paymentTypes={paymentTypes} />
            </Suspense>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card px-4 py-3">
              <div className="text-xs text-slate-500">Kirim{selected ? ` · ${selected.name}` : ""}</div>
              <div className="tabular mt-0.5 text-lg font-extrabold text-income-ink">{formatMoney(income)}</div>
            </div>
            <div className="card px-4 py-3">
              <div className="text-xs text-slate-500">Chiqim{selected ? ` · ${selected.name}` : ""}</div>
              <div className="tabular mt-0.5 text-lg font-extrabold text-expense-ink">{formatMoney(expense)}</div>
            </div>
            <div className="card px-4 py-3">
              <div className="text-xs text-slate-500">Farq</div>
              <div className="tabular mt-0.5 text-lg font-extrabold">{formatMoney(income - expense)}</div>
            </div>
          </div>

          <div className="card overflow-hidden">
            {rows.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-slate-400">Bu davrda yozuv topilmadi.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-bold tracking-wide text-slate-500 uppercase">
                      <th className="py-3.5 pr-2 pl-4 font-bold">№</th>
                      <th className="px-3 py-3.5 font-bold">Sana</th>
                      <th className="px-3 py-3.5 font-bold">Kim</th>
                      <th className="px-3 py-3.5 text-right font-bold">Miqdor</th>
                      <th className="px-3 py-3.5 font-bold">Turi</th>
                      <th className="px-3 py-3.5 font-bold">Kassa</th>
                      <th className="px-3 py-3.5 font-bold">To&apos;lov usuli</th>
                      <th className="px-3 py-3.5 font-bold">Izoh</th>
                      <th className="py-3.5 pr-3 pl-2"><span className="sr-only">Amallar</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, i) => (
                      <tr key={r.key} className="align-top transition hover:bg-slate-50/70">
                        <td className="py-3.5 pr-2 pl-4 text-slate-400 tabular">{i + 1}</td>
                        <td className="px-3 py-3.5 whitespace-nowrap tabular">
                          {dotDate(r.date)} <span className="text-slate-300">|</span> <span className="text-slate-500">{r.time}</span>
                        </td>
                        <td className="max-w-44 px-3 py-3.5 font-medium break-words">{r.who || <span className="text-slate-300">—</span>}</td>
                        <td className="px-3 py-3.5 text-right">
                          {r.type === "transfer" && !f.cashboxId ? (
                            <span className="tabular font-bold whitespace-nowrap text-slate-600">{formatMoney(r.amount).replace(" so'm", "")}</span>
                          ) : (
                            <Amount value={signedAmount(r, f.cashboxId)} />
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          {r.type === "transfer" || r.type === "debt_in" || r.type === "debt_out" ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-slate-600">{r.category}</span>
                          ) : (
                            r.category
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-slate-600">
                          {r.type === "transfer" ? (
                            <span className="whitespace-nowrap">{r.cashbox} → {r.to_cashbox}</span>
                          ) : (
                            r.cashbox
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-slate-600">{r.payment_type || <span className="text-slate-300">—</span>}</td>
                        <td className="max-w-72 min-w-52 px-3 py-3.5 break-words whitespace-pre-line text-slate-600">
                          {r.note || <span className="text-slate-300">—</span>}
                          {r.user_name && <span className="mt-0.5 block text-xs text-slate-400">Kiritdi: {r.user_name}</span>}
                        </td>
                        <td className="py-2.5 pr-3 pl-2"><RowActions r={r} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
