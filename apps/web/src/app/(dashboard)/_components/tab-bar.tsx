"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon, type NavIconName } from "./nav-icon";

const TABS: readonly { href: string; label: string; icon: NavIconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/accounts", label: "Accounts", icon: "wallet" },
  { href: "/movements", label: "Movements", icon: "receipt" },
  { href: "/debts", label: "Debts", icon: "calendar" },
];

function Tab({ href, label, icon }: (typeof TABS)[number]) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          active ? "text-primary" : "text-muted-foreground"
        }`}
      >
        <NavIcon name={icon} className="h-5 w-5" />
        {label}
      </Link>
    </li>
  );
}

/** Bottom navigation on phones; the sidebar takes over at `lg`. */
export function TabBar() {
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul role="list" className="mx-auto grid max-w-md grid-cols-5 items-center">
        {TABS.slice(0, 2).map((tab) => (
          <Tab key={tab.href} {...tab} />
        ))}
        <li className="flex justify-center">
          <Link
            href="/movements?new=1"
            aria-label="New movement"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <NavIcon name="plus" className="h-6 w-6" />
          </Link>
        </li>
        {TABS.slice(2).map((tab) => (
          <Tab key={tab.href} {...tab} />
        ))}
      </ul>
    </nav>
  );
}
