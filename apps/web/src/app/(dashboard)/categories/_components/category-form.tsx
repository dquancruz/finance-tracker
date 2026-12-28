'use client';

import { useState, type FormEvent } from 'react';
import { EmojiPicker } from '@/components/emoji-picker';
import { useCreateCategory } from '@/lib/hooks/use-categories';
import { usePreferredCurrency } from '@/lib/hooks/use-preferred-currency';
import { amountStep, parseAmount } from '@/lib/money-input';

const BUDGET_PERIODS = ['monthly', 'yearly'] as const;

export function CategoryForm() {
  const createCategory = useCreateCategory();
  const { currency } = usePreferredCurrency();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🏷️');
  const [color, setColor] = useState('#1F5C45');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetPeriod, setBudgetPeriod] =
    useState<(typeof BUDGET_PERIODS)[number]>('monthly');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      setError('Color must be a hex value, e.g. #6366F1.');
      return;
    }

    const parsed = budgetLimit ? parseAmount(budgetLimit, currency) : undefined;
    if (parsed && 'error' in parsed) {
      setError(parsed.error);
      return;
    }

    try {
      await createCategory.mutateAsync({
        name: name.trim(),
        icon,
        color,
        budgetLimitMinor: parsed?.amountMinor,
        budgetPeriod: budgetLimit ? budgetPeriod : undefined,
        budgetCurrency: budgetLimit ? currency : undefined,
      });
      setName('');
      setIcon('🏷️');
      setColor('#1F5C45');
      setBudgetLimit('');
    } catch {
      setError('Could not create the category. Please try again.');
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-border bg-surface p-6 shadow-sm"
      aria-label="Create category"
    >
      <h2 className="text-sm font-semibold text-foreground">New category</h2>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-negative/40 bg-negative-muted px-3 py-2 text-xs text-negative"
        >
          {error}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-2">
          <label htmlFor="cat-name" className="block text-xs font-medium text-foreground">
            Name
          </label>
          <input
            id="cat-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 block w-full rounded-lg border border-input px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            placeholder="Subscriptions"
          />
        </div>

        <EmojiPicker id="cat-icon" value={icon} onChange={setIcon} />

        <div>
          <label htmlFor="cat-color" className="block text-xs font-medium text-foreground">
            Color
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id="cat-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-9 shrink-0 rounded-lg border border-input"
            />
            <input
              aria-label="Color hex value"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="block w-full rounded-lg border border-input px-2 py-2 text-xs uppercase focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="cat-budget-limit"
            className="block text-xs font-medium text-foreground"
          >
            Budget limit
          </label>
          <input
            id="cat-budget-limit"
            type="number"
            min={0}
            step={amountStep(currency)}
            value={budgetLimit}
            onChange={(e) => setBudgetLimit(e.target.value)}
            placeholder="Optional"
            className="mt-1 block w-full rounded-lg border border-input px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label
            htmlFor="cat-budget-period"
            className="block text-xs font-medium text-foreground"
          >
            Budget period
          </label>
          <select
            id="cat-budget-period"
            value={budgetPeriod}
            disabled={!budgetLimit}
            onChange={(e) =>
              setBudgetPeriod(e.target.value as (typeof BUDGET_PERIODS)[number])
            }
            className="mt-1 block w-full rounded-lg border border-input px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {BUDGET_PERIODS.map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={createCategory.isPending}
        className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-offset-background"
      >
        {createCategory.isPending ? 'Creating…' : 'Add category'}
      </button>
    </form>
  );
}
