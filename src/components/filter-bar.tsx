"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Option = { id: number; name: string };

export function FilterBar({ categories, paymentTypes }: { categories: (Option & { kind: string })[]; paymentTypes: Option[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const set = (key: string, value: string) => {
    const q = new URLSearchParams(sp.toString());
    if (value) q.set(key, value);
    else q.delete(key);
    if (key === "tur") q.delete("yonalish");
    router.push(`${pathname}?${q.toString()}`);
  };

  const kind = sp.get("tur") ?? "";
  const cats = categories.filter((c) => !kind || c.kind === (kind === "kirim" ? "income" : "expense"));
  const hasFilter = sp.get("tur") || sp.get("yonalish") || sp.get("usul");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={kind} onChange={(e) => set("tur", e.target.value)} className="input w-auto py-1.5" aria-label="Turi">
        <option value="">Kirim va chiqim</option>
        <option value="kirim">Faqat kirim</option>
        <option value="chiqim">Faqat chiqim</option>
      </select>
      <select value={sp.get("yonalish") ?? ""} onChange={(e) => set("yonalish", e.target.value)} className="input w-auto py-1.5" aria-label="Yo'nalish">
        <option value="">Barcha yo&apos;nalishlar</option>
        {cats.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <select value={sp.get("usul") ?? ""} onChange={(e) => set("usul", e.target.value)} className="input w-auto py-1.5" aria-label="To'lov usuli">
        <option value="">Barcha to&apos;lov usullari</option>
        {paymentTypes.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      {hasFilter && (
        <button
          onClick={() => {
            const q = new URLSearchParams();
            for (const k of ["oy", "kassa", "q"]) {
              const v = sp.get(k);
              if (v) q.set(k, v);
            }
            router.push(`${pathname}?${q.toString()}`);
          }}
          className="text-sm text-slate-500 hover:text-slate-900"
        >
          Tozalash
        </button>
      )}
    </div>
  );
}
