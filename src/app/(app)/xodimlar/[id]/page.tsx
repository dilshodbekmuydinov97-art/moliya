import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ConfirmDelete } from "@/components/confirm-delete";
import { EditStaffForm, SalaryForm } from "@/components/xodim-forms";
import { deleteSalaryAction } from "@/app/actions";
import { requirePerm } from "@/lib/auth";
import { getStaffAccounts, getUser } from "@/lib/data";
import { currentMonth, formatMoney, monthLabel } from "@/lib/format";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "in" | "out" }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`tabular mt-0.5 font-bold ${tone === "in" ? "text-income-ink" : tone === "out" ? "text-expense-ink" : ""}`}>
        {value}
      </div>
    </div>
  );
}

export default async function StaffEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { user: me, perms } = await requirePerm((p) => p.manageStaff);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const user = await getUser(id);
  if (!user) notFound();
  if (user.role !== "staff" && !perms.isOwner) redirect("/xodimlar");
  const month = currentMonth();
  const [acc] = user.role === "staff" ? await getStaffAccounts(id) : [];

  return (
    <div className="space-y-6">
      <Link href="/xodimlar" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy-3">
        <ArrowLeft size={16} /> Xodimlar
      </Link>
      <PageHeader title={user.name} description={user.position || "Ma'lumotlar, oylik va ruxsatlar"} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <h2 className="mb-4 font-bold">Ma&apos;lumotlar va ruxsatlar</h2>
          <EditStaffForm user={user} isOwner={perms.isOwner} self={user.id === me.id} />
        </section>

        {acc && (
          <div className="space-y-6">
            <section className="card p-5">
              <h2 className="font-bold">Hisob — {monthLabel(month)}</h2>
              <p className="mt-0.5 mb-4 text-sm text-slate-500">
                Oylik = fix + bonuslar − to&apos;langan oylik. Chiqimda &quot;Oylik&quot; turini tanlab to&apos;laysiz.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Shu oy fix" value={formatMoney(acc.monthFix)} />
                <Stat label="Shu oy bonus" value={`+${formatMoney(acc.monthBonus)}`} tone="in" />
                <Stat label="Shu oy to'langan" value={`−${formatMoney(acc.monthPaid)}`} tone="out" />
                <Stat label="Jami balans" value={formatMoney(acc.balance)} />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Ishga kirganidan beri: fix {formatMoney(acc.totalFix)} · bonus {formatMoney(acc.totalBonus)} · to&apos;langan{" "}
                {formatMoney(acc.totalPaid)}
              </p>
            </section>

            <section className="card p-5">
              <h2 className="font-bold">Fix oylik</h2>
              <p className="mt-0.5 mb-4 text-sm text-slate-500">
                Summani o&apos;zgartirsangiz, tanlangan oydan boshlab yangi summa hisoblanadi; oldingi oylar o&apos;zgarmaydi.
              </p>
              <SalaryForm id={user.id} current={acc.fix} month={month} />
              <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {acc.salaries.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">Fix oylik belgilanmagan</li>}
                {[...acc.salaries].reverse().map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="flex-1 text-slate-600">{monthLabel(s.from_month)} dan</span>
                    <span className="tabular font-semibold">{formatMoney(s.amount)}</span>
                    <ConfirmDelete action={deleteSalaryAction} id={s.id} message={`${monthLabel(s.from_month)} dagi fix summa o'chirilsinmi?`} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
