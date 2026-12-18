import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PlanForm } from "@/components/calendar-forms";
import { requirePerm } from "@/lib/auth";
import { getPlannedExpense, listExpenseOwners, listExpenseTypes } from "@/lib/calendar";
import { isValidMonth } from "@/lib/format";

export default async function EditPlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ oy?: string }> }) {
  await requirePerm((p) => p.isManager);
  const [{ id }, { oy }] = await Promise.all([params, searchParams]);
  const plan = /^\d+$/.test(id) ? await getPlannedExpense(Number(id)) : null;
  if (!plan) notFound();
  const [owners, types] = await Promise.all([listExpenseOwners(), listExpenseTypes()]);
  const back = `/kalendar${isValidMonth(oy) ? `?oy=${oy}` : ""}`;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-navy">
        <ArrowLeft size={16} /> Kalendarga qaytish
      </Link>
      <PageHeader title="Xarajatni tahrirlash" description={plan.recurrence === "monthly" ? "Har oylik xarajat: o'zgarish barcha oylarga tegishli." : undefined} />
      <section className="card p-6">
        <PlanForm
          owners={owners}
          types={types}
          defaultDate={plan.due_date}
          initial={{
            id: plan.id,
            title: plan.title,
            amount: plan.amount,
            owner_id: plan.owner_id,
            type_id: plan.type_id,
            recurrence: plan.recurrence,
            due_date: plan.due_date,
            note: plan.note,
          }}
        />
      </section>
    </div>
  );
}
