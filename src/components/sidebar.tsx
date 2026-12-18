"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Wallet, HandCoins, Settings, LogOut, Menu, X, PieChart, Users, CalendarDays } from "lucide-react";
import type { Perms } from "@/lib/auth";
import { logoutAction } from "@/app/actions";

const NAV: { href: string; label: string; icon: typeof Wallet; show: (p: Perms) => boolean }[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, show: (p) => p.viewAll },
  { href: "/kassa", label: "Kassa", icon: Wallet, show: () => true },
  { href: "/kirim-chiqim", label: "Kirim-chiqim", icon: PieChart, show: (p) => p.viewAll },
  { href: "/kalendar", label: "Kalendar", icon: CalendarDays, show: (p) => p.isManager },
  { href: "/qarzlar", label: "Qarzlar", icon: HandCoins, show: (p) => p.isManager },
  { href: "/xodimlar", label: "Xodimlar", icon: Users, show: (p) => p.manageStaff },
  { href: "/sozlamalar", label: "Sozlamalar", icon: Settings, show: () => true },
];

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 font-extrabold text-white ${
        small ? "h-8 w-8 rounded-lg text-sm" : "h-10 w-10 rounded-xl text-lg"
      }`}
    >
      M
    </div>
  );
}

export function Sidebar({ userName, perms }: { userName: string; perms: Perms }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const content = (
    <>
      <div className="mb-10 flex items-center gap-3 px-1">
        <Logo />
        <div>
          <div className="font-bold text-white">Moliya tizim</div>
          <div className="text-xs text-slate-400">Jamoa hisobi</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1.5">
        {NAV.filter((n) => n.show(perms)).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
              isActive(href) ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon size={18} strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-3 border-t border-white/10 px-1 pt-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-sm font-bold text-white">
          {userName.slice(0, 1).toUpperCase()}
        </div>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{userName}</span>
        <form action={logoutAction}>
          <button
            type="submit"
            title="Chiqish"
            aria-label="Chiqish"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={17} />
          </button>
        </form>
      </div>
    </>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-navy px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <Logo small />
          <span className="font-bold">Moliya tizim</span>
        </div>
        <button onClick={() => setOpen(true)} aria-label="Menyuni ochish" className="rounded-lg p-1.5 hover:bg-white/10">
          <Menu size={22} />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-navy p-5">
            <button
              onClick={() => setOpen(false)}
              aria-label="Yopish"
              className="absolute top-5 right-4 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X size={20} />
            </button>
            {content}
          </aside>
        </div>
      )}

      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-navy p-5 lg:flex">{content}</aside>
    </>
  );
}
