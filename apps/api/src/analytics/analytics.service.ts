import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  convertCurrency,
  calendarToday,
  daysUntilDue,
  DEFAULT_CURRENCY,
} from '@finance-tracker/finance-utils';
import type { ExchangeRates } from '@finance-tracker/finance-utils';
import type {
  IBudgetStatus,
  ICategoryBreakdown,
  ICategorySpend,
  IDashboardSummary,
  IMonthlyTrend,
  IUpcomingItem,
} from '@finance-tracker/shared';
import { CategoriesService } from '../categories/categories.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import {
  AnyExpenseDocument,
  Expense,
  ExpenseDocument,
} from '../expenses/schemas/expense.schema';

interface CategorySpend {
  /** Converted spend per category, in minor units. */
  byCategory: Map<string, number>;
  /** Expenses per category that could not be converted. */
  unconverted: Map<string, number>;
}

/** A percentage, not money: two decimals. */
function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 10000) / 100 : 0;
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

function monthLabel(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** First instant of a month in the UTC calendar of stored dates. */
function monthStartOf(year: number, monthIndex: number): Date {
  return new Date(Date.UTC(year, monthIndex, 1));
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(Expense.name)
    private readonly expenseModel: Model<ExpenseDocument>,
    private readonly categoriesService: CategoriesService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  private async categoriesForUser(userId: string): Promise<CategoryDocument[]> {
    return this.categoriesService.findAllForUser(userId);
  }

  private categoryMap(
    categories: CategoryDocument[],
  ): Map<string, CategoryDocument> {
    return new Map(categories.map((c) => [c._id.toString(), c]));
  }

  private normalizeDisplayCurrency(code?: string): string {
    if (!code || !/^[A-Za-z]{3}$/.test(code)) return DEFAULT_CURRENCY;
    return code.toUpperCase();
  }

  private async aggregateCategorySpend(
    userId: string,
    start: Date,
    end: Date,
    displayCurrency: string,
    rates: ExchangeRates,
  ): Promise<CategorySpend> {
    const expenses = await this.expenseModel
      .find({
        userId,
        deletedAt: { $exists: false },
        date: { $gte: start, $lt: end },
      })
      .select('categoryId amountMinor currency')
      .lean()
      .exec();

    const spend: CategorySpend = {
      byCategory: new Map(),
      unconverted: new Map(),
    };
    for (const expense of expenses) {
      const categoryId = String(expense.categoryId);
      const converted = convertCurrency(
        expense.amountMinor,
        expense.currency ?? DEFAULT_CURRENCY,
        displayCurrency,
        rates,
      );
      const [target, value] =
        converted === null
          ? [spend.unconverted, 1]
          : [spend.byCategory, converted];
      target.set(categoryId, (target.get(categoryId) ?? 0) + value);
    }
    return spend;
  }

  private buildCategoryBreakdown(
    spend: CategorySpend,
    categoryMap: Map<string, CategoryDocument>,
  ): ICategorySpend[] {
    const total = sum(spend.byCategory.values());

    return Array.from(spend.byCategory.entries())
      .map(([categoryId, amountMinor]) => {
        const category = categoryMap.get(categoryId);
        return {
          categoryId,
          categoryName: category?.name ?? 'Uncategorized',
          color: category?.color ?? '#6B7280',
          amountMinor,
          percentage: percent(amountMinor, total),
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }

  /**
   * Spend by category for a given month (if `month` is provided) or the
   * whole calendar year otherwise. Defaults to the current year.
   */
  async getCategoryBreakdown(
    userId: string,
    options: { year?: number; month?: number; displayCurrency?: string } = {},
  ): Promise<ICategoryBreakdown> {
    const currency = this.normalizeDisplayCurrency(options.displayCurrency);
    const rates = await this.exchangeRatesService.getRates();
    const year = options.year ?? calendarToday().getUTCFullYear();
    const start = monthStartOf(year, options.month ? options.month - 1 : 0);
    const end = options.month
      ? monthStartOf(year, options.month)
      : monthStartOf(year + 1, 0);

    const [spend, categories] = await Promise.all([
      this.aggregateCategorySpend(userId, start, end, currency, rates),
      this.categoriesForUser(userId),
    ]);

    return {
      currency,
      items: this.buildCategoryBreakdown(spend, this.categoryMap(categories)),
      unconvertedCount: sum(spend.unconverted.values()),
    };
  }

  /** Monthly totals + per-category breakdown for the trailing N months (including the current one). */
  async getMonthlyTrends(
    userId: string,
    months = 6,
    categories?: CategoryDocument[],
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IMonthlyTrend[]> {
    const rates = await this.exchangeRatesService.getRates();
    const cats = categories ?? (await this.categoriesForUser(userId));
    const categoryMap = this.categoryMap(cats);

    const today = calendarToday();
    const monthStarts = Array.from({ length: months }, (_, i) =>
      monthStartOf(
        today.getUTCFullYear(),
        today.getUTCMonth() - (months - 1 - i),
      ),
    );

    const spendByMonth = await Promise.all(
      monthStarts.map((start) => {
        const end = monthStartOf(
          start.getUTCFullYear(),
          start.getUTCMonth() + 1,
        );
        return this.aggregateCategorySpend(
          userId,
          start,
          end,
          displayCurrency,
          rates,
        );
      }),
    );

    return monthStarts.map((start, i) => {
      const spend = spendByMonth[i];
      return {
        month: monthLabel(start),
        currency: displayCurrency,
        totalMinor: sum(spend.byCategory.values()),
        breakdown: this.buildCategoryBreakdown(spend, categoryMap),
        unconvertedCount: sum(spend.unconverted.values()),
      };
    });
  }

  /** Budget vs. actual for every category that has a budget set. */
  async getBudgetStatus(
    userId: string,
    categories?: CategoryDocument[],
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IBudgetStatus[]> {
    const rates = await this.exchangeRatesService.getRates();
    const cats = categories ?? (await this.categoriesForUser(userId));
    const budgeted = cats.filter((c) => c.budgetLimitMinor != null);
    if (budgeted.length === 0) return [];

    const today = calendarToday();
    const year = today.getUTCFullYear();
    const monthStart = monthStartOf(year, today.getUTCMonth());
    const monthEnd = monthStartOf(year, today.getUTCMonth() + 1);
    const yearStart = monthStartOf(year, 0);
    const yearEnd = monthStartOf(year + 1, 0);

    const [monthly, yearly] = await Promise.all([
      this.aggregateCategorySpend(
        userId,
        monthStart,
        monthEnd,
        displayCurrency,
        rates,
      ),
      this.aggregateCategorySpend(
        userId,
        yearStart,
        yearEnd,
        displayCurrency,
        rates,
      ),
    ]);
    return budgeted.map((category) => {
      const id = category._id.toString();
      const spend = category.budgetPeriod === 'yearly' ? yearly : monthly;
      const spentMinor = spend.byCategory.get(id) ?? 0;
      const budgetLimitMinor = convertCurrency(
        category.budgetLimitMinor!,
        category.budgetCurrency ?? DEFAULT_CURRENCY,
        displayCurrency,
        rates,
      );
      return {
        categoryId: id,
        categoryName: category.name,
        currency: displayCurrency,
        budgetLimitMinor,
        spentMinor,
        remainingMinor:
          budgetLimitMinor === null ? null : budgetLimitMinor - spentMinor,
        percentage:
          budgetLimitMinor === null
            ? null
            : percent(spentMinor, budgetLimitMinor),
        unconvertedCount: spend.unconverted.get(id) ?? 0,
      };
    });
  }

  /** Recurring + installment payments due within the next `withinDays` days. */
  async getUpcomingPayments(
    userId: string,
    withinDays = 30,
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IUpcomingItem[]> {
    const rates = await this.exchangeRatesService.getRates();
    const cutoff = calendarToday();
    cutoff.setUTCDate(cutoff.getUTCDate() + withinDays);

    const [recurring, installments] = await Promise.all([
      this.expenseModel
        .find({
          userId,
          type: 'recurring',
          isActive: true,
          deletedAt: { $exists: false },
          nextDueDate: { $lte: cutoff },
        })
        .exec(),
      this.expenseModel
        .find({ userId, type: 'installment', deletedAt: { $exists: false } })
        .exec(),
    ]);

    const recurringItems: IUpcomingItem[] = (
      recurring as AnyExpenseDocument[]
    ).map((expense) => ({
      expenseId: expense._id.toString(),
      description: expense.description ?? 'Recurring expense',
      amountMinor: convertCurrency(
        expense.amountMinor,
        expense.currency,
        displayCurrency,
        rates,
      ),
      currency: displayCurrency,
      originalAmountMinor: expense.amountMinor,
      originalCurrency: expense.currency,
      dueDate: expense.nextDueDate!,
      daysUntilDue: daysUntilDue(expense.nextDueDate!),
      type: 'recurring',
    }));

    const installmentItems: IUpcomingItem[] = (
      installments as AnyExpenseDocument[]
    ).flatMap((expense) =>
      (expense.paymentSchedule ?? [])
        .filter(
          (row) => !row.paidAt && row.dueDate.getTime() <= cutoff.getTime(),
        )
        .map((row) => ({
          expenseId: expense._id.toString(),
          description: `${expense.description ?? 'Installment'} (#${row.installmentNumber})`,
          amountMinor: convertCurrency(
            row.totalDueMinor,
            expense.currency,
            displayCurrency,
            rates,
          ),
          currency: displayCurrency,
          originalAmountMinor: row.totalDueMinor,
          originalCurrency: expense.currency,
          dueDate: row.dueDate,
          daysUntilDue: daysUntilDue(row.dueDate),
          type: 'installment' as const,
        })),
    );

    return [...recurringItems, ...installmentItems].sort(
      (a, b) => a.dueDate.getTime() - b.dueDate.getTime(),
    );
  }

  /** Aggregated payload backing the dashboard — one call, every widget. */
  async getSummary(
    userId: string,
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IDashboardSummary> {
    const targetCurrency = this.normalizeDisplayCurrency(displayCurrency);
    const rates = await this.exchangeRatesService.getRates();
    const today = calendarToday();
    const year = today.getUTCFullYear();
    const thisMonthStart = monthStartOf(year, today.getUTCMonth());
    const thisMonthEnd = monthStartOf(year, today.getUTCMonth() + 1);
    const lastMonthStart = monthStartOf(year, today.getUTCMonth() - 1);
    const lastMonthEnd = thisMonthStart;

    const categories = await this.categoriesForUser(userId);
    const categoryMap = this.categoryMap(categories);

    const [
      thisMonth,
      lastMonth,
      budgetStatus,
      upcomingPayments,
      monthlyTrends,
    ] = await Promise.all([
      this.aggregateCategorySpend(
        userId,
        thisMonthStart,
        thisMonthEnd,
        targetCurrency,
        rates,
      ),
      this.aggregateCategorySpend(
        userId,
        lastMonthStart,
        lastMonthEnd,
        targetCurrency,
        rates,
      ),
      this.getBudgetStatus(userId, categories, targetCurrency),
      this.getUpcomingPayments(userId, 30, targetCurrency),
      this.getMonthlyTrends(userId, 6, categories, targetCurrency),
    ]);

    const totalThisMonthMinor = sum(thisMonth.byCategory.values());
    const totalLastMonthMinor = sum(lastMonth.byCategory.values());
    const monthOverMonthChange =
      totalLastMonthMinor > 0
        ? percent(
            totalThisMonthMinor - totalLastMonthMinor,
            totalLastMonthMinor,
          )
        : totalThisMonthMinor > 0
          ? 100
          : 0;

    return {
      currency: targetCurrency,
      totalThisMonthMinor,
      totalLastMonthMinor,
      monthOverMonthChange,
      unconvertedThisMonth: sum(thisMonth.unconverted.values()),
      unconvertedLastMonth: sum(lastMonth.unconverted.values()),
      categoryBreakdown: this.buildCategoryBreakdown(thisMonth, categoryMap),
      budgetStatus,
      upcomingPayments,
      monthlyTrends,
    };
  }
}
