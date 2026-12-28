import type { Metadata } from "next";
import Link from "next/link";
import { RumboBrand } from "@/components/rumbo-logo";
import {
  DashboardPreview,
  ExpensePreview,
  InstallmentPreview,
} from "./_components/product-preview";

export const metadata: Metadata = {
  title: "Rumbo — See where your money goes",
  description:
    "Track expenses, subscriptions, budgets, and installment plans from one private financial workspace.",
};

const FEATURES = [
  [
    "Every expense, one view",
    "Capture one-time purchases and organize them with flexible categories and budgets.",
  ],
  [
    "Subscriptions on schedule",
    "See recurring costs before they arrive and keep upcoming payments visible.",
  ],
  [
    "A clear path to payoff",
    "Model interest and follow every installment payment to completion.",
  ],
  [
    "Insights that stay current",
    "Live category trends and budget signals update as your financial picture changes.",
  ],
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-foreground px-4 py-2 text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <header className="border-b border-border bg-background/90 backdrop-blur">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
        >
          <Link
            href="/"
            aria-label="Rumbo home"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <RumboBrand size={32} />
          </Link>
          <div className="hidden items-center gap-7 text-sm text-muted-foreground sm:flex">
            <a
              href="#features"
              className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary hover:text-foreground"
            >
              Features
            </a>
            <a
              href="#product"
              className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary hover:text-foreground"
            >
              Product
            </a>
            <a
              href="#security"
              className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary hover:text-foreground"
            >
              Security
            </a>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Get started
            </Link>
          </div>
        </nav>
      </header>

      <main id="main-content">
        <section className="relative">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(circle_at_50%_0%,var(--primary-muted),transparent_55%)]"
          />
          <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 sm:pt-28 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="inline-flex rounded-full border border-primary/40 bg-primary-muted px-3 py-1 text-xs font-medium text-primary">
                Your complete financial picture, without the noise
              </p>
              <h1 className="mt-6 text-balance text-4xl font-semibold tracking-[-0.035em] text-foreground sm:text-6xl">
                Know where your money goes—and what comes next.
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-7 text-muted-foreground sm:text-lg">
                Bring everyday expenses, subscriptions, budgets, and payoff
                plans into one calm, real-time workspace.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Create your free account
                </Link>
                <a
                  href="#product"
                  className="rounded-xl border border-input bg-surface px-5 py-3 text-sm font-semibold text-foreground hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Explore the product
                </a>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                No credit card required.
              </p>
            </div>
            <div className="mx-auto mt-16 max-w-5xl">
              <DashboardPreview />
            </div>
          </div>
        </section>

        <section
          id="features"
          className="border-y border-border bg-surface py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-primary">
                Built for real life
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                From daily spending to long-term plans
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                One flexible system covers the different ways money leaves your
                account, without flattening everything into a spreadsheet.
              </p>
            </div>
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-surface-muted sm:grid-cols-2">
              {FEATURES.map(([title, description], index) => (
                <article key={title} className="bg-surface p-7 sm:p-8">
                  <span className="font-display text-xs tabular-nums text-primary">
                    0{index + 1}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="product" className="py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold text-primary">
                Product previews
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                The details you need, at a glance
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                Sanitized previews show how transactions and plans come
                together. No real customer data is used.
              </p>
            </div>
            <div className="mt-14 grid gap-6 lg:grid-cols-2">
              <figure>
                <ExpensePreview />
                <figcaption className="mt-3 text-sm text-muted-foreground">
                  Searchable, categorized expense history
                </figcaption>
              </figure>
              <figure>
                <InstallmentPreview />
                <figcaption className="mt-3 text-sm text-muted-foreground">
                  Payment schedules with visible payoff progress
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section id="security" className="bg-panel py-20 text-panel-foreground">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:px-8">
            <div>
              <p className="text-sm font-semibold text-panel-foreground/80">
                Security by design
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                Financial data deserves strong boundaries.
              </h2>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              {[
                [
                  "Private by default",
                  "Every request is scoped to your verified account.",
                ],
                [
                  "Protected credentials",
                  "Passwords are hashed with Argon2id.",
                ],
                [
                  "Controlled access",
                  "Validation, rate limits, and origin allowlists reduce exposure.",
                ],
                [
                  "Fresh balances",
                  "Financial requests always go to the live API.",
                ],
              ].map(([title, description]) => (
                <article key={title} className="border-l border-panel-foreground/30 pl-5">
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-panel-foreground/80">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-3xl border border-primary/40 bg-primary-muted px-6 py-14 text-center sm:px-12">
            <h2 className="text-3xl font-semibold tracking-tight">
              Start with clarity today.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
              Build a complete view of your spending, upcoming payments, and
              progress toward payoff.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Create your account
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Rumbo</p>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
