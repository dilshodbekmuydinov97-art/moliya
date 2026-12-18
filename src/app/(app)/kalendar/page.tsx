import Link from "next/link";
import { AlertTriangle, Check, Clock, Pencil, Repeat, Target } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MonthPicker } from "@/components/month-picker";
import { ConfirmDelete } from "@/components/confirm-delete";
import { InlineForm } from "@/components/inline-form";
import { PlanForm } from "@/components/calendar-forms";
import { addExpenseTypeAction, deleteExpenseTypeAction, stopPlannedExpenseAction, togglePlannedExpenseAction } from "@/app/actions";
import { requirePerm } from "@/lib/auth";
import { getCalendar, listExpenseOwners, listExpenseTypes, type CalendarItem, type ExpenseStatus } from "@/lib/calendar";
import { currentMonth, formatCompact, formatMoney, isValidMonth, monthLabel, todayISO } from "@/lib/format";
import { dotDate } from "@/lib/kassa-params";
import { ownerColor, type OwnerColor } from "@/lib/owner-colors";

const STATUS: Record<ExpenseStatus, { label: string; chip: string; dot: string }> = {
  paid: { label: "Yopildi", chip: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  overdue: { label: "Muddati o'tgan", chip: "bg-red-50 text-red-700", dot: "bg-red-500" },
  soon: { label: "3 kun ichida", chip: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
  upcoming: { label: "Kutilmoqda", chip: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
};

/** Yopilgan xarajat rangi — och yashil */
const PAID_HEX = "#bbf7d0";

const WEEK = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function Countdown({ item, today }: { item: CalendarItem; today: string }) {
  if (item.payment) return <span className="text-xs font-semibold text-emerald-700">Yopildi {dotDate(item.payment.paid_on)}</span>;
  const d = daysBetween(today, item.due);
  if (d === 0) return <span className="text-xs font-bold text-amber-700">Bugun</span>;
  if (d < 0) return <span className="text-xs font-bold text-red-600">{-d} kun kechikdi</span>;
  return <span className={`text-xs font-semibold ${d <= 3 ? "text-amber-700" : "text-slate-500"}`}>{d} kun qoldi</span>;
}

function MonthGrid({ month, items, colorOf }: { month: string; items: CalendarItem[]; colorOf: (id: number | null) => OwnerColor }) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // dushanbadan boshlab
  const today = todayISO();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 text-xs">
      {WEEK.map((w) => (
        <div key={w} className="bg-slate-50 py-2 text-center font-bold text-slate-500">{w}</div>
      ))}
      {cells.map((d, i) => {
        if (d === null) return <div key={i} className="min-h-24 bg-slate-50/60" />;
        const iso = `${month}-${String(d).padStart(2, "0")}`;
        const dayItems = items.filter((x) => x.due === iso);
        const sum = dayItems.filter((x) => !x.payment).reduce((s, x) => s + x.amount, 0);
        // Katak egasining rangiga bo'yaladi; bir kunda bir nechta egasi bo'lsa — rang bo'laklari
        const hexes = [...new Set(dayItems.map((x) => (x.payment ? PAID_HEX : colorOf(x.owner_id).hex)))];
        const allPaid = dayItems.length > 0 && dayItems.every((x) => x.payment);
        const filled = hexes.length > 0;
        const bg = !filled
          ? undefined
          : hexes.length === 1
            ? hexes[0]
            : `linear-gradient(135deg, ${hexes.map((h, k) => `${h} ${(k * 100) / hexes.length}%, ${h} ${((k + 1) * 100) / hexes.length}%`).join(", ")})`;
        return (
          <div
            key={i}
            style={bg ? { background: bg } : undefined}
            className={`min-h-24 p-1.5 ${allPaid ? "text-emerald-900" : filled ? "text-white" : iso === today ? "bg-blue-50/60" : "bg-white"} ${
              filled && iso === today ? "ring-4 ring-amber-300 ring-inset" : ""
            }`}
          >
            <div className="mb-1 flex items-center justify-between">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  iso === today ? (filled && !allPaid ? "bg-white text-slate-900" : "bg-navy text-white") : allPaid ? "text-emerald-800" : filled ? "text-white" : "text-slate-500"
                }`}
              >
                {d}
              </span>
              {sum > 0 && <span className={`tabular text-[10px] font-bold ${allPaid ? "text-emerald-700" : filled ? "text-white/80" : "text-slate-500"}`}>{formatCompact(sum)}</span>}
            </div>
            <div className="space-y-1">
              {dayItems.map((x) => {
                const Icon = x.payment ? Check : x.status === "overdue" ? AlertTriangle : x.status === "soon" ? Clock : null;
                return (
                  <div
                    key={x.plan_id}
                    title={`${x.title} · ${formatMoney(x.amount)} · ${x.owner ?? ""} · ${STATUS[x.status].label}`}
                    className={`rounded-md px-1.5 py-1 leading-tight ${x.payment ? "bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300" : "bg-white/15 text-white"} ${
                      x.status === "overdue" ? "ring-2 ring-amber-400 ring-offset-1" : ""
                    }`}
                  >
                    <div className="flex items-start gap-1 font-semibold">
                      {Icon && <Icon size={11} strokeWidth={3} className="mt-px shrink-0" />}
                      <span className="line-clamp-2 break-words">{x.title}</span>
                    </div>
                    <div className="mt-0.5 overflow-hidden text-[9.5px] tracking-tight whitespace-nowrap opacity-80">{x.owner ?? "—"}</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ oy?: string }> }) {
  const { oy } = await searchParams;
  const month = isValidMonth(oy) ? oy : currentMonth();
  await requirePerm((p) => p.isManager);
  const [cal, owners, types] = await Promise.all([getCalendar(month), listExpenseOwners(), listExpenseTypes()]);
  const today = todayISO();
  const colorOf = (id: number | null) => ownerColor(owners.find((o) => o.id === id)?.name);
  const defaultDate = month === currentMonth() ? today : `${month}-01`;
  const progress = cal.needed > 0 ? Math.min(100, Math.round((cal.incomeActual / cal.needed) * 100)) : 0;
  const isPast = month < currentMonth();
  // Har bir egasi uchun karta (xarajati yo'qlari ham ko'rinadi)
  const ownerCards = owners.map((o) => cal.byOwner.find((b) => b.owner_id === o.id) ?? { owner_id: o.id, owner: o.name, total: 0, paid: 0, remaining: 0, count: 0 });
  const dates = [...new Set(cal.items.map((i) => i.due))];

  return (
    <div className="space-y-6">
      <PageHeader title="Xarajatlar kalendari" description="Kimning qancha xarajati bor, qachon to'lanadi va oyga qancha tushum kerak.">
        <MonthPicker month={month} basePath="/kalendar" allowFuture />
      </PageHeader>

      {/* Bir qarashda: jami xarajat, yopilgan va yana to'lash kerak */}
      <section className="card p-5">
        <div className="grid gap-5 sm:grid-cols-3 sm:divide-x sm:divide-slate-100">
          <div>
            <div className="text-sm text-slate-500">{monthLabel(month)} — jami xarajat</div>
            <div className="tabular mt-1 text-3xl font-extrabold tracking-tight whitespace-nowrap">{formatMoney(cal.total)}</div>
            <div className="mt-0.5 text-xs text-slate-400">{cal.items.length} ta xarajat</div>
          </div>
          <div className="sm:pl-5">
            <div className="text-sm text-emerald-700">Yopildi</div>
            <div className="tabular mt-1 text-3xl font-extrabold tracking-tight whitespace-nowrap text-emerald-600">{formatMoney(cal.paid)}</div>
            <div className="mt-0.5 text-xs text-slate-400">{cal.items.filter((i) => i.payment).length} ta xarajat yopilgan</div>
          </div>
          <div className="sm:pl-5">
            <div className="text-sm font-semibold text-amber-700">Yana to&apos;lash kerak</div>
            <div className={`tabular mt-1 text-3xl font-extrabold tracking-tight whitespace-nowrap ${cal.remaining ? "text-amber-600" : "text-emerald-600"}`}>
              {cal.remaining ? formatMoney(cal.remaining) : "Hammasi yopildi ✓"}
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              {cal.items.filter((i) => !i.payment).length} ta xarajat qoldi
              {cal.overdue.count > 0 && <span className="font-semibold text-red-600"> · {formatCompact(cal.overdue.amount)} muddati o&apos;tgan</span>}
            </div>
          </div>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-amber-100">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${cal.total ? Math.round((cal.paid / cal.total) * 100) : 0}%` }} />
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-slate-500">
          <span>{cal.total ? Math.round((cal.paid / cal.total) * 100) : 0}% yopildi</span>
          <span>{cal.total ? 100 - Math.round((cal.paid / cal.total) * 100) : 0}% qoldi</span>
        </div>
      </section>

      {/* Kerakli tushum va kimga qancha */}
      <div className="grid gap-4 lg:grid-cols-4">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy-2 to-navy-3 p-5 text-white shadow-lg shadow-blue-950/20">
          <div className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/10" />
          <div className="relative">
            <div className="flex items-center gap-2 text-sm text-blue-200">
              <Target size={16} /> Oyga kerakli tushum
            </div>
            <div className="tabular mt-2 text-2xl font-extrabold tracking-tight whitespace-nowrap">
              {formatMoney(cal.needed).replace(" so'm", "")} <span className="text-sm font-semibold text-blue-200">so&apos;m</span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-blue-100">
              <span>Tushdi: {formatCompact(cal.incomeActual)}</span>
              <span>{progress}%</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-blue-200">Yana kerak</div>
                <div className="tabular font-bold">{formatCompact(cal.neededLeft)}</div>
              </div>
              <div>
                <div className="text-xs text-blue-200">{isPast ? "Oy yakunlandi" : `Kuniga (${cal.daysLeft} kun)`}</div>
                <div className="tabular font-bold">{cal.needed > 0 && cal.neededLeft === 0 ? "Yetarli ✓" : isPast ? "Yetmadi" : formatCompact(cal.perDay)}</div>
              </div>
            </div>
          </div>
        </section>

        {ownerCards.map((o) => {
          const c = colorOf(o.owner_id);
          const pct = o.total ? Math.round((o.paid / o.total) * 100) : 0;
          return (
            <section key={String(o.owner_id)} className="card p-5">
              <div className="flex items-center justify-between">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c.soft}`}>{o.owner}</span>
                <span className="text-xs text-slate-400">{o.count} ta xarajat</span>
              </div>
              <div className="tabular mt-3 text-2xl font-extrabold">{formatMoney(o.total)}</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {cal.total ? `Oy xarajatlarining ${Math.round((o.total / cal.total) * 100)}%` : "Bu oy xarajat yo'q"}
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${c.bar}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs">
                <span className="text-emerald-700">Yopildi: {formatCompact(o.paid)}</span>
                <span className={o.remaining ? "font-semibold text-amber-700" : "text-slate-400"}>Qolgan: {formatCompact(o.remaining)}</span>
              </div>
            </section>
          );
        })}
      </div>

      {cal.overdue.count > 0 && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800">
          <b>{cal.overdue.count} ta xarajatning muddati o&apos;tgan</b> — jami {formatMoney(cal.overdue.amount)}. Pastdagi ro&apos;yxatda qizil bilan belgilangan.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Kalendar */}
        <section className="card p-5 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{monthLabel(month)}</h2>
            <div className="flex flex-wrap gap-3 text-xs text-slate-500">
              {owners.map((o) => (
                <span key={o.id} className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <span className={`h-3 w-3 rounded ${colorOf(o.id).dot}`} />
                  {o.name}
                </span>
              ))}
              <span className="flex items-center gap-1.5 font-semibold text-emerald-800"><span className="h-3 w-3 rounded bg-emerald-200 ring-1 ring-emerald-300" /> Yopildi</span>
              <span className="flex items-center gap-1"><AlertTriangle size={12} /> muddati o&apos;tgan</span>
              <span className="flex items-center gap-1"><Clock size={12} /> 3 kun ichida</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <MonthGrid month={month} items={cal.items} colorOf={colorOf} />
            </div>
          </div>
          {cal.byType.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {cal.byType.map((t) => (
                <span key={t.type} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                  {t.type}: <b className="tabular">{formatMoney(t.total)}</b>
                </span>
              ))}
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-bold">Xarajat qo&apos;shish</h2>
            <PlanForm owners={owners} types={types} defaultDate={defaultDate} />
          </section>

          <section className="card p-5">
            <h2 className="font-bold">Xarajat turlari</h2>
            <p className="mt-0.5 mb-3 text-sm text-slate-500">O&apos;zingizga kerakli turni qo&apos;shing.</p>
            <ul className="mb-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {types.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex-1 text-sm">{t.name}</span>
                  <span className="text-xs text-slate-400">{t.used} ta</span>
                  <ConfirmDelete
                    action={deleteExpenseTypeAction}
                    id={t.id}
                    message={t.used ? `"${t.name}" ro'yxatdan olinsinmi?\nEski xarajatlarda nomi qoladi.` : `"${t.name}" o'chirilsinmi?`}
                  />
                </li>
              ))}
            </ul>
            <InlineForm action={addExpenseTypeAction} fields={[{ name: "name", placeholder: "Yangi tur, masalan: Soliq" }]} />
          </section>
        </div>
      </div>

      {/* Muddatlar jadvali */}
      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold">To&apos;lovlar jadvali</h2>
          <p className="text-sm text-slate-500">Sana bo&apos;yicha. Xarajat to&apos;langach, ptichkani bosing.</p>
        </div>
        {cal.items.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-400">Bu oyga xarajat yo&apos;q. Yuqoridagi forma orqali qo&apos;shing.</div>
        ) : (
          <ol className="relative px-5 py-4">
            {dates.map((date) => {
              const dayItems = cal.items.filter((i) => i.due === date);
              const daySum = dayItems.reduce((s, i) => s + i.amount, 0);
              const allPaid = dayItems.every((i) => i.payment);
              const late = !allPaid && date < today;
              return (
                <li key={date} className="relative border-l-2 border-slate-200 pb-5 pl-6 last:pb-1">
                  <span
                    className={`absolute top-0.5 -left-[9px] h-4 w-4 rounded-full border-2 border-white ${
                      allPaid ? "bg-emerald-500" : late ? "bg-red-500" : date === today ? "bg-amber-500" : "bg-slate-300"
                    }`}
                  />
                  <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
                    <span className="tabular font-bold">{dotDate(date)}</span>
                    <span className="tabular text-sm text-slate-500">{formatMoney(daySum)}</span>
                  </div>
                  <ul className="space-y-2">
                    {dayItems.map((x) => {
                      const c = colorOf(x.owner_id);
                      return (
                        <li
                          key={x.plan_id}
                          className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-l-4 border-slate-200 px-3 py-2.5 ${x.payment ? "border-l-emerald-400" : c.border} ${
                            x.payment ? "bg-emerald-100/70" : x.status === "overdue" ? "bg-red-50/50" : "bg-white"
                          }`}
                        >
                          <form action={togglePlannedExpenseAction}>
                            <input type="hidden" name="plan_id" value={x.plan_id} />
                            <input type="hidden" name="month" value={month} />
                            <button
                              title={x.payment ? "Belgini olib tashlash" : "Yopildi deb belgilash"}
                              aria-label={`${x.title} — ${x.payment ? "belgini olib tashlash" : "yopildi deb belgilash"}`}
                              aria-pressed={!!x.payment}
                              className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${
                                x.payment
                                  ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600"
                                  : "border-slate-300 bg-white text-transparent hover:border-emerald-500 hover:text-emerald-500"
                              }`}
                            >
                              <Check size={14} strokeWidth={3} />
                            </button>
                          </form>
                          <div className="min-w-0 flex-1">
                            <div className={`font-semibold ${x.payment ? "text-emerald-900" : ""}`}>{x.title}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                              <span className={`rounded-full px-2 py-px font-semibold ${c.soft}`}>{x.owner ?? "—"}</span>
                              {x.type && <span>{x.type}</span>}
                              {x.recurrence === "monthly" && (
                                <span className="inline-flex items-center gap-1"><Repeat size={11} /> har oy</span>
                              )}
                              {x.note && <span>· {x.note}</span>}
                            </div>
                          </div>
                          <Countdown item={x} today={today} />
                          <span className="tabular w-32 text-right font-bold">{formatMoney(x.amount)}</span>
                          <div className="flex">
                            <Link
                              href={`/kalendar/${x.plan_id}?oy=${month}`}
                              title="Tahrirlash"
                              aria-label={`${x.title} — tahrirlash`}
                              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil size={15} />
                            </Link>
                            <ConfirmDelete
                              action={stopPlannedExpenseAction}
                              id={x.plan_id}
                              extra={{ month }}
                              label={x.recurrence === "monthly" ? "Shu oydan to'xtatish" : "O'chirish"}
                              message={
                                x.recurrence === "monthly"
                                  ? `"${x.title}" ${monthLabel(month)} dan boshlab to'xtatilsinmi?\nOldingi oylar saqlanib qoladi.`
                                  : `"${x.title}" o'chirilsinmi?`
                              }
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
