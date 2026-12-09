"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Yozgan sari (biroz kutib) URL dagi ?q= ni yangilaydigan qidiruv maydoni. */
export function SearchBox({ placeholder }: { placeholder: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [value, setValue] = useState(sp.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <label className="relative block w-full sm:w-72">
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            const q = new URLSearchParams(sp.toString());
            if (v.trim()) q.set("q", v.trim());
            else q.delete("q");
            router.replace(`${pathname}?${q.toString()}`, { scroll: false });
          }, 350);
        }}
        className="input py-2 pl-9"
      />
    </label>
  );
}
