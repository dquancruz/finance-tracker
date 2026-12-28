"use client";

import { signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import { CurrencySelect } from "@/components/currency-select";
import { RumboBrand } from "@/components/rumbo-logo";
import { usePreferredCurrency } from "@/lib/hooks/use-preferred-currency";
import { NotificationCenter } from "./notification-center";
import { SidebarNav } from "./sidebar-nav";
import { TabBar } from "./tab-bar";

interface DashboardShellProps {
  userName: string;
  userInitial: string;
  userEmail?: string | null;
  children: React.ReactNode;
}

function UserFooter({
  userName,
  userInitial,
  userEmail,
}: {
  userName: string;
  userInitial: string;
  userEmail?: string | null;
}) {
  const { currency, setCurrency } = usePreferredCurrency();

  return (
    <div className="border-t border-border px-4 py-3">
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-muted text-xs font-semibold text-primary"
        >
          {userInitial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">
            {userName}
          </p>
          {userEmail && (
            <p className="truncate text-xs text-muted-foreground">
              {userEmail}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3">
        <label
          htmlFor="preferred-currency"
          className="block text-xs font-medium text-muted-foreground"
        >
          Display currency
        </label>
        <CurrencySelect
          id="preferred-currency"
          value={currency}
          onChange={setCurrency}
          compact
          className="mt-1 block w-full rounded-lg border border-input bg-surface px-2 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>
      <button
        type="button"
        onClick={() => void signOut({ callbackUrl: "/" })}
        className="mt-3 w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Sign out
      </button>
    </div>
  );
}

export function DashboardShell({
  userName,
  userInitial,
  userEmail,
  children,
}: DashboardShellProps) {
  const [open, setOpen] = useState(false);

  // Close the mobile drawer on Escape, and whenever the viewport grows past
  // the `lg` breakpoint (so it can't be left open-but-hidden behind the
  // static desktop sidebar).
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    const mql = window.matchMedia("(min-width: 64rem)");
    function handleViewportChange() {
      if (mql.matches) setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    mql.addEventListener("change", handleViewportChange);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      mql.removeEventListener("change", handleViewportChange);
    };
  }, [open]);

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar — static, always visible at lg+ */}
      <aside
        className="hidden shrink-0 flex-col border-r border-border bg-surface lg:flex lg:w-60"
        aria-label="Main navigation"
      >
        <div className="flex h-14 items-center border-b border-border px-4">
          <RumboBrand />
        </div>
        <SidebarNav />
        <UserFooter
          userName={userName}
          userInitial={userInitial}
          userEmail={userEmail}
        />
      </aside>

      {/* Mobile drawer — off-canvas, toggled by the hamburger button below */}
      <div className="lg:hidden">
        {/* Decorative dismiss layer — Escape/close button provide the keyboard-accessible path */}
        <div
          aria-hidden="true"
          inert={!open}
          onClick={() => setOpen(false)}
          className={`fixed inset-0 z-40 bg-foreground transition-opacity duration-200 motion-reduce:transition-none ${
            open ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
        <aside
          id="mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="Main navigation"
          inert={!open}
          className={`fixed inset-y-0 left-0 z-50 flex w-64 max-w-[80vw] flex-col border-r border-border bg-surface transition-transform duration-200 ease-out motion-reduce:transition-none ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b border-border px-4">
            <RumboBrand />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          <SidebarNav onNavigate={() => setOpen(false)} />
          <UserFooter
            userName={userName}
            userInitial={userInitial}
            userEmail={userEmail}
          />
        </aside>
      </div>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-auto">
        <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2 lg:justify-end lg:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
          <div className="lg:hidden">
            <RumboBrand />
          </div>
          <NotificationCenter />
        </div>
        {/* room for the tab bar */}
        <main className="mx-auto w-full max-w-6xl pb-24 lg:pb-8">{children}</main>
      </div>
      <TabBar />
    </div>
  );
}
