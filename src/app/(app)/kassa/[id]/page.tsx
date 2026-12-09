import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTransaction, listCashboxes, listCategories, listPaymentTypes, listUsers } from "@/lib/data";
import { todayISO } from "@/lib/format";
import { requirePerm } from "@/lib/auth";
import { updateTransactionAction } from "@/app/actions";
import { TransactionForm } from "@/components/transaction-form";

export default async function EditTransactionPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm((p) => p.isManager);
  const { id } = await params;
  const tx = Number.isInteger(Number(id)) ? await getTransaction(Number(id)) : null;
  if (!tx) notFound();
  const [categories, paymentTypes, boxes, users] = await Promise.all([
    listCategories(),
    listPaymentTypes(),
    listCashboxes(),
    listUsers(),
  ]);
  const cashboxes = boxes.map((k) => ({ id: k.id, name: k.name }));
  if (!cashboxes.some((k) => k.id === tx.cashbox_id)) cashboxes.push({ id: tx.cashbox_id, name: tx.cashbox });

  // Arxivlangan tur bo'lsa ham tanlovda ko'rinib tursin
  if (!categories.some((c) => c.id === tx.category_id))
    categories.push({ id: tx.category_id, name: tx.category, kind: tx.kind, used: 1, bonus_percent: 0, is_salary: false });
  if (!paymentTypes.some((p) => p.id === tx.payment_type_id))
    paymentTypes.push({ id: tx.payment_type_id, name: tx.payment_type, used: 1 });

  const back = `/kassa?oy=${tx.date.slice(0, 7)}`;
  return (
    <div className="max-w-lg space-y-6">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} /> Kassaga qaytish
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight">Yozuvni tahrirlash</h1>
      <section className="card p-5">
        <TransactionForm
          action={updateTransactionAction}
          categories={categories}
          paymentTypes={paymentTypes}
          today={todayISO()}
          initial={tx}
          cashboxes={cashboxes}
          people={users.map((u) => u.name)}
          onCancelHref={back}
        />
      </section>
    </div>
  );
}
