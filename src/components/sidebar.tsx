"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Wallet, HandCoins, Settings, LogOut, Menu, X } from "lucide-react";
import { logoutAction } from "@/app/actions";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/kassa", label: "Kassa", icon: Wallet },
  { href: "/qarzlar", label: "Qarzlar", icon: HandCoins },
  { href: "/sozlamalar", label: "Sozlamalar", icon: Settings },
];

export function Sidebar({ userName }: { userName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const nav = (
    <nav className="flex flex-1 flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
            isActive(href) ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          }`}
        >
          <Icon size={18} strokeWidth={1.75} />
          {label}
        </Link>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-zinc-200 pt-4">
      <div className="flex items-center gap-3 px-1">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-700">
          {userName.slice(0, 1).toUpperCase()}
        </div>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{userName}</span>
        <form action={logoutAction}>
          <button
            type="submit"
            title="Chiqish"
            aria-label="Chiqish"
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            <LogOut size={17} />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <div className="mb-6 flex items-center gap-2.5 px-1">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-sm font-bold text-white">M</div>
      <span className="font-semibold">Moliya tizim</span>
    </div>
  );

  return (
    <>
      {/* Mobil yuqori panel */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">M</div>
          <span className="font-semibold">Moliya tizim</span>
        </div>
        <button onClick={() => setOpen(true)} aria-label="Menyuni ochish" className="rounded-md p-1.5 hover:bg-zinc-100">
          <Menu size={22} />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-white p-4">
            <button
              onClick={() => setOpen(false)}
              aria-label="Yopish"
              className="absolute top-4 right-4 rounded-md p-1 hover:bg-zinc-100"
            >
              <X size={20} />
            </button>
            {brand}
            {nav}
            {footer}
          </aside>
        </div>
      )}

      {/* Kompyuter uchun yon panel */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-zinc-200 bg-white p-4 lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>
    </>
  );
}
