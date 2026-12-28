'use client';

import type { ICategory } from '@finance-tracker/shared';
import { useState } from 'react';
import { useDeleteCategory, useUpdateCategory } from '@/lib/hooks/use-categories';
import { formatCurrency } from '@/lib/format';
import { usePreferredCurrency } from '@/lib/hooks/use-preferred-currency';
import { amountStep, parseAmount, toAmountInput } from '@/lib/money-input';

interface CategoryListProps {
  categories: ICategory[];
}

export function CategoryList({ categories }: CategoryListProps) {
  const { currency } = usePreferredCurrency();
  const systemCategories = categories.filter((c) => c.isSystem);
  const customCategories = categories.filter((c) => !c.isSystem);

  return (
    <div className="mt-8 space-y-8">
      <section aria-label="Custom categories">
        <h2 className="text-sm font-semibold text-foreground">My categories</h2>
        {customCategories.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            You haven&apos;t created any custom categories yet.
          </p>
        ) : (
          <ul role="list" className="mt-3 space-y-2">
            {customCategories.map((category) => (
              <CategoryRow key={category._id} category={category} currency={currency} editable />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="System categories">
        <h2 className="text-sm font-semibold text-foreground">
          System categories
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Built-in categories available to everyone — the name, icon, and
          color can&apos;t be changed, but you can set your own budget on
          them.
        </p>
        <ul role="list" className="mt-3 space-y-2">
          {systemCategories.map((category) => (
            <CategoryRow key={category._id} category={category} currency={currency} editable={false} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function CategoryRow({
  category,
  currency,
  editable,
}: {
  category: ICategory;
  currency: string;
  /** Whether name/icon/color/delete are allowed — false for system categories. */
  editable: boolean;
}) {
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const [editing, setEditing] = useState(false);
  // An existing budget keeps its currency: editing it must not relabel the amount
  const editCurrency = category.budgetCurrency ?? currency;
  const [budgetLimit, setBudgetLimit] = useState(
    toAmountInput(category.budgetLimitMinor, editCurrency),
  );
  const [error, setError] = useState<string | null>(null);
  const [budgetPeriod, setBudgetPeriod] = useState<'monthly' | 'yearly'>(
    category.budgetPeriod ?? 'monthly',
  );

  async function handleSaveBudget() {
    const parsed = budgetLimit ? parseAmount(budgetLimit, editCurrency) : undefined;
    if (parsed && 'error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    await updateCategory.mutateAsync({
      id: category._id,
      input: {
        budgetLimitMinor: parsed?.amountMinor,
        budgetPeriod: budgetLimit ? budgetPeriod : undefined,
        budgetCurrency: budgetLimit ? editCurrency : undefined,
      },
    });
    setEditing(false);
  }

  return (
    <li className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface px-4 py-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base"
        style={{ backgroundColor: `${category.color}1A` }}
      >
        {category.icon}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {category.name}
        </p>
        {editing ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              step={amountStep(editCurrency)}
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              placeholder="No limit"
              aria-label={`Budget limit for ${category.name}`}
              className="w-28 rounded-md border border-input px-2 py-1 text-xs tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <span className="text-xs text-muted-foreground">{editCurrency}</span>
            <select
              value={budgetPeriod}
              disabled={!budgetLimit}
              onChange={(e) =>
                setBudgetPeriod(e.target.value as 'monthly' | 'yearly')
              }
              aria-label={`Budget period for ${category.name}`}
              className="rounded-md border border-input px-2 py-1 text-xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            >
              <option value="monthly">monthly</option>
              <option value="yearly">yearly</option>
            </select>
            <button
              type="button"
              onClick={() => void handleSaveBudget()}
              disabled={updateCategory.isPending}
              className="rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60 focus-visible:ring-offset-background"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            {error && (
              <span role="alert" className="text-xs text-negative">
                {error}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {category.budgetLimitMinor
              ? `Budget: ${formatCurrency(category.budgetLimitMinor, category.budgetCurrency ?? currency)} / ${category.budgetPeriod}`
              : 'No budget set'}
          </p>
        )}
      </div>

      {!editing && (
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Edit budget
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => void deleteCategory.mutateAsync(category._id)}
              disabled={deleteCategory.isPending}
              className="rounded-md px-2 py-1 text-xs font-medium text-negative transition-colors hover:bg-negative-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
            >
              Delete
            </button>
          )}
        </div>
      )}
    </li>
  );
}
