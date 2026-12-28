"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "./nav-icon";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/accounts", label: "Accounts", icon: "wallet" },
  { href: "/movements", label: "Movements", icon: "receipt" },
  { href: "/debts", label: "Debts", icon: "calendar" },
  { href: "/categories", label: "Categories", icon: "tag" },
] as const;

/**
 * Client component so it can read the current pathname and mark the active
 * link with `aria-current="page"` plus a visual active state — without this,
 * keyboard and screen-reader users have no way to tell which section of the
 * app they're currently in (WCAG 2.1 SC 2.4.8 best practice / common audit
 * finding).
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="flex-1 px-3 py-4">
      <ul role="list" className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                  isActive
                    ? "bg-primary-muted font-medium text-primary"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                <NavIcon name={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
