import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";

/** Oy tanlagich: ‹ Dekabr 2026 › */
export function MonthPicker({
  month,
  basePath,
  params = {},
  allowFuture = false,
}: {
  month: string;
  basePath: string;
  params?: Record<string, string>;
  allowFuture?: boolean;
}) {
  const href = (m: string) => `${basePath}?${new URLSearchParams({ ...params, oy: m }).toString()}`;
  const isCurrent = month === currentMonth();
  return (
    <div className="flex items-center gap-3">
      {!isCurrent && (
        <Link href={href(currentMonth())} className="text-sm font-semibold text-slate-500 hover:text-navy">
          Joriy oy
        </Link>
      )}
      <div className="card flex items-center p-1">
        <Link href={href(shiftMonth(month, -1))} aria-label="Oldingi oy" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy">
          <ChevronLeft size={16} />
        </Link>
        <span className="min-w-32 px-2 text-center text-sm font-bold">{monthLabel(month)}</span>
        <Link
          href={href(shiftMonth(month, 1))}
          aria-label="Keyingi oy"
          aria-disabled={isCurrent && !allowFuture}
          className={`rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy ${isCurrent && !allowFuture ? "pointer-events-none opacity-30" : ""}`}
        >
          <ChevronRight size={16} />
        </Link>
      </div>
    </div>
  );
}
