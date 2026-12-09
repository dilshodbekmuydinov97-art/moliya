import Link from "next/link";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ConfirmDelete } from "@/components/confirm-delete";
import { AddStaffForm } from "@/components/xodim-forms";
import { deleteUserAction } from "@/app/actions";
import { requirePerm } from "@/lib/auth";
import { getStaffAccounts, listCashboxes, listUsers } from "@/lib/data";
import { formatMoney, monthLabel, currentMonth, todayISO } from "@/lib/format";

const ROLE: Record<string, { label: string; cls: string }> = {
  owner: { label: "Egasi", cls: "bg-navy text-white" },
  partner: { label: "Sherik", cls: "bg-blue-50 text-navy-3" },
  staff: { label: "Xodim", cls: "bg-slate-100 text-slate-600" },
};

export default async function StaffPage() {
  const { user: me, perms } = await requirePerm((p) => p.manageStaff);
  const [users, accounts, boxes] = await Promise.all([listUsers(), getStaffAccounts(), listCashboxes()]);
  const month = currentMonth();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Xodimlar"
        description="Har bir xodimga alohida kassa ochiladi. Xodim faqat o'z kassasini ko'radi va unga kirim qiladi."
      />

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Xodim</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Kassa</th>
                <th className="px-4 py-3 text-right">Fix oylik</th>
                <th className="px-4 py-3 text-right">Bonus ({monthLabel(month)})</th>
                <th className="px-4 py-3 text-right">Balans</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const acc = accounts.find((a) => a.id === u.id);
                const box = boxes.find((b) => b.owner_id === u.id);
                const r = ROLE[u.role] ?? ROLE.staff;
                const editable = u.role === "staff" || perms.isOwner;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold">{u.name}</div>
                      <div className="text-xs text-slate-500">
                        {[u.position, u.can_login ? `@${u.username}` : "kirish yopiq", u.phone].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.cls}`}>{r.label}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {box ? (
                        <>
                          {box.name}
                          <span className="block tabular text-xs text-slate-400">{formatMoney(box.balance)}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular">{acc ? formatMoney(acc.fix) : "—"}</td>
                    <td className="px-4 py-3 text-right tabular text-income-ink">
                      {acc ? `+${formatMoney(acc.monthBonus)}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular font-semibold">{acc ? formatMoney(acc.balance) : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {editable && (
                          <Link
                            href={`/xodimlar/${u.id}`}
                            title="Tahrirlash"
                            aria-label={`${u.name} — tahrirlash`}
                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy-3"
                          >
                            <Pencil size={16} />
                          </Link>
                        )}
                        {editable && u.role !== "owner" && u.id !== me.id && (
                          <ConfirmDelete
                            action={deleteUserAction}
                            id={u.id}
                            message={`${u.name} o'chirilsinmi?\nKassasida pul qolgan, balansi yopilmagan yoki nomida qarz bo'lsa o'chirilmaydi.`}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-bold">Yangi xodim qo&apos;shish</h2>
        <p className="mt-0.5 mb-4 text-sm text-slate-500">
          Qo&apos;shilgan xodimga avtomatik kassa ochiladi. Ruxsatlarini keyin tahrirlash sahifasida sozlaysiz.
        </p>
        <AddStaffForm canAddPartner={perms.isOwner} today={todayISO()} />
      </section>
    </div>
  );
}
