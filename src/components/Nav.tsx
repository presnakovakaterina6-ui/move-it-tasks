"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { PublicPerson } from "@/lib/team";

interface Tab {
  href: string;
  label: string;
  admin?: boolean;
}

const TABS: Tab[] = [
  { href: "/", label: "Мои" },
  { href: "/hot", label: "Горит", admin: true },
  { href: "/team", label: "Команда", admin: true },
  { href: "/numbers", label: "Цифры" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/task/");
  return pathname.startsWith(href);
}

function useTabs(viewer: PublicPerson) {
  return TABS.filter((t) => !t.admin || viewer.role === "admin");
}

function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-quiet text-sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        router.replace("/login");
        router.refresh();
      }}
    >
      Выйти
    </button>
  );
}

export function TopBar({ viewer }: { viewer: PublicPerson }) {
  const pathname = usePathname();
  const tabs = useTabs(viewer);
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3 lg:px-8">
        <Link href="/" className="serif flex items-baseline gap-2 text-2xl leading-none whitespace-nowrap">
          MOVE it <span className="text-ink-soft">( задачи )</span>
        </Link>
        <nav aria-label="Разделы" className="hidden flex-1 items-center gap-1 lg:flex">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={isActive(pathname, t.href) ? "page" : undefined}
              className={`flex min-h-11 items-center px-3 text-[15px] ${
                isActive(pathname, t.href) ? "text-ink underline decoration-1 underline-offset-8" : "text-ink-soft hover:text-ink"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <span className="text-sm text-ink-soft">{viewer.name}</span>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}

export function BottomNav({ viewer }: { viewer: PublicPerson }) {
  const pathname = usePathname();
  const tabs = useTabs(viewer);
  return (
    <nav aria-label="Разделы" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((t) => (
          <li key={t.href} className="flex-1">
            <Link
              href={t.href}
              aria-current={isActive(pathname, t.href) ? "page" : undefined}
              className={`flex min-h-14 items-center justify-center gap-1.5 text-[15px] ${
                isActive(pathname, t.href) ? "font-medium text-ink" : "text-ink-soft"
              }`}
            >
              {isActive(pathname, t.href) && <span className="dot dot-soft h-1.5 w-1.5" aria-hidden="true" />}
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
