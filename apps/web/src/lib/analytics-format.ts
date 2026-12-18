/** Formats a month-over-month (or any) percentage change with an explicit sign. */
export function formatPercentageChange(change: number): string {
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(1)}%`;
}

export type BudgetTone = "ok" | "warning" | "over";

/** Categorizes a budget usage percentage into a display tone. */
export function budgetStatusTone(percentage: number): BudgetTone {
  if (percentage >= 100) return "over";
  if (percentage >= 80) return "warning";
  return "ok";
}

const BUDGET_TONE_CLASSES: Record<BudgetTone, string> = {
  ok: "bg-emerald-500",
  warning: "bg-amber-500",
  over: "bg-red-500",
};

/** Tailwind class for the progress-bar fill matching a budget tone. */
export function budgetToneBarClass(tone: BudgetTone): string {
  return BUDGET_TONE_CLASSES[tone];
}

const BUDGET_TONE_TEXT_CLASSES: Record<BudgetTone, string> = {
  ok: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  over: "text-red-600 dark:text-red-400",
};

/** Tailwind text-color class matching a budget tone. */
export function budgetToneTextClass(tone: BudgetTone): string {
  return BUDGET_TONE_TEXT_CLASSES[tone];
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function parts(date: string): { month: string; day: string } {
  const [month, day] = DAY_FORMAT.format(new Date(`${date}T00:00:00Z`)).split(
    " ",
  );
  return { month, day };
}

/** `Nov 1–17`, or `Nov 28–Dec 3` across two months. Dates are `YYYY-MM-DD`. */
export function formatDayRange(start: string, end: string): string {
  const from = parts(start);
  const to = parts(end);
  if (start === end) return `${from.month} ${from.day}`;
  return from.month === to.month
    ? `${from.month} ${from.day}–${to.day}`
    : `${from.month} ${from.day}–${to.month} ${to.day}`;
}

/** `Dec 17`. */
export function formatDay(date: string): string {
  const { month, day } = parts(date);
  return `${month} ${day}`;
}

/** `7.75`, with the digits a small rate needs. */
export function formatRate(rate: number): string {
  const digits = rate >= 1 ? 2 : rate >= 0.01 ? 4 : 6;
  return String(Number(rate.toFixed(digits)));
}
