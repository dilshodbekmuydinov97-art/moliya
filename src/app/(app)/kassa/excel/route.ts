import { cashboxAccess, getCurrentUser, permsOf } from "@/lib/auth";
import { listCashboxes, listLedger } from "@/lib/data";
import { dotDate, parseKassaParams, signedAmount, type KassaSP } from "@/lib/kassa-params";
import { buildXlsx } from "@/lib/xlsx";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me) return new Response("Avval tizimga kiring", { status: 401 });
  const sp = Object.fromEntries(new URL(req.url).searchParams) as KassaSP;
  const f = parseKassaParams(sp);
  const access = await cashboxAccess(me);
  if (f.cashboxId && !access.visible.includes(f.cashboxId)) f.cashboxId = undefined;
  const restricted = !permsOf(me).viewAll;
  if (restricted) f.allowed = access.visible;
  const perspective = f.cashboxId ? [f.cashboxId] : restricted ? access.visible : undefined;
  const [rows, boxes] = await Promise.all([listLedger(f), listCashboxes()]);
  const box = boxes.find((b) => b.id === f.cashboxId);

  const data = rows.map((r, i) => [
    i + 1,
    `${dotDate(r.date)} ${r.time}`,
    r.who,
    signedAmount(r, perspective) || r.amount,
    r.category,
    r.type === "transfer" ? `${r.cashbox} → ${r.to_cashbox}` : r.cashbox,
    r.payment_type,
    r.note,
    r.user_name ?? "",
  ]);
  const file = buildXlsx(
    "Kassa",
    ["№", "Sana", "Kim", "Miqdor (so'm)", "Turi", "Kassa", "To'lov usuli", "Izoh", "Kiritdi"],
    data,
    [6, 18, 24, 16, 20, 26, 16, 48, 16],
  );
  const name = `kassa-${f.month}${box ? `-${box.id}` : ""}.xlsx`;
  return new Response(file as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
