import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";

/** Oy tanlagich: ‹ Dekabr 2026 › */
export function MonthPicker({ month, basePath, params = {} }: { month: string; basePath: string; params?: Record<string, string> }) {
  const href = (m: string) => {
    const q = new URLSearchParams({ ...params, oy: m });
    return `${basePath}?${q.toString()}`;
  };
  const isCurrent = month === currentMonth();
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-lg border border-zinc-300 bg-white">
        <Link href={href(shiftMonth(month, -1))} aria-label="Oldingi oy" className="rounded-l-lg p-2 text-zinc-600 hover:bg-zinc-50">
          <ChevronLeft size={16} />
        </Link>
        <span className="min-w-32 border-x border-zinc-200 px-3 py-1.5 text-center text-sm font-medium">{monthLabel(month)}</span>
        <Link
          href={href(shiftMonth(month, 1))}
          aria-label="Keyingi oy"
          className={`rounded-r-lg p-2 text-zinc-600 hover:bg-zinc-50 ${isCurrent ? "pointer-events-none opacity-30" : ""}`}
          aria-disabled={isCurrent}
        >
          <ChevronRight size={16} />
        </Link>
      </div>
      {!isCurrent && (
        <Link href={href(currentMonth())} className="text-sm text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline">
          Joriy oy
        </Link>
      )}
    </div>
  );
}
