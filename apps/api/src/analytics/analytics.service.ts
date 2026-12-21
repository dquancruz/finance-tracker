import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  convertCurrency,
  calendarDayEnd,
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
  IMonthComparison,
  IMonthlyTrend,
  INetWorth,
  IRatesInfo,
  IUpcomingItem,
} from '@finance-tracker/shared';
import { Account, AccountDocument } from '../accounts/schemas/account.schema';
import { AccountsService } from '../accounts/accounts.service';
import { CategoriesService } from '../categories/categories.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { Debt, DebtDocument } from '../debts/schemas/debt.schema';
import {
  ExchangeRatesService,
  RatesSnapshot,
} from '../exchange-rates/exchange-rates.service';
import {
  RecurringRule,
  RecurringRuleDocument,
} from '../recurring-rules/schemas/recurring-rule.schema';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/schemas/transaction.schema';

/** Key of the expenses that paid a debt and have no category. */
const DEBT_PAYMENTS = 'debt-payments';
const UNCATEGORIZED = 'uncategorized';
const DAY_MS = 24 * 60 * 60 * 1000;

interface Flow {
  type: 'income' | 'expense';
  amountMinor: number;
  currency: string;
  categoryId?: string;
  debtId?: string;
  date: Date;
}

interface CategorySpend {
  /** Converted spend per category, in minor units. */
  byCategory: Map<string, number>;
  /** Movements per category that could not be converted. */
  unconverted: Map<string, number>;
}

interface Totals {
  incomeMinor: number;
  expenseMinor: number;
  unconvertedCount: number;
  spend: CategorySpend;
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

function dayLabel(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function monthLabel(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** First instant of a month in the UTC calendar of stored dates. */
function monthStartOf(year: number, monthIndex: number): Date {
  return new Date(Date.UTC(year, monthIndex, 1));
}

/** The first day after today: what has not happened yet is not counted. */
function tomorrow(): Date {
  return new Date(calendarToday().getTime() + DAY_MS);
}

/** Converts into one currency and remembers which foreign ones it needed. */
class Converter {
  private readonly foreign = new Set<string>();

  constructor(
    readonly currency: string,
    readonly rates: ExchangeRates,
  ) {}

  convert(amountMinor: number, from: string): number | null {
    if (from !== this.currency) this.foreign.add(from);
    return convertCurrency(amountMinor, from, this.currency, this.rates);
  }

  /** Units of the display currency for one unit of each foreign one. */
  used(): IRatesInfo['used'] {
    const to = this.rates[this.currency];
    return [...this.foreign].sort().flatMap((from) => {
      const fromRate = this.rates[from];
      if (!fromRate || !to) return [];
      return [
        {
          from,
          to: this.currency,
          rate: Math.round((to / fromRate) * 1e6) / 1e6,
        },
      ];
    });
  }
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(Debt.name)
    private readonly debtModel: Model<DebtDocument>,
    @InjectModel(RecurringRule.name)
    private readonly ruleModel: Model<RecurringRuleDocument>,
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    private readonly accountsService: AccountsService,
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

  private async converter(
    displayCurrency?: string,
  ): Promise<{ conv: Converter; snapshot: RatesSnapshot }> {
    const snapshot = await this.exchangeRatesService.getSnapshot();
    return {
      conv: new Converter(
        this.normalizeDisplayCurrency(displayCurrency),
        snapshot.rates,
      ),
      snapshot,
    };
  }

  /** Income and expenses from `start` to `end`, never past today. Transfers are not either. */
  private async loadFlows(
    userId: string,
    start: Date,
    end: Date,
  ): Promise<Flow[]> {
    const limit = Math.min(end.getTime(), tomorrow().getTime());
    if (start.getTime() >= limit) return [];
    const rows = await this.transactionModel
      .find({
        userId,
        deletedAt: { $exists: false },
        type: { $in: ['income', 'expense'] },
        date: { $gte: start, $lt: new Date(limit) },
      })
      .select('type amountMinor currency categoryId debtId date')
      .lean()
      .exec();
    return rows as unknown as Flow[];
  }

  private categoryKey(flow: Flow, known: Set<string>): string {
    if (flow.categoryId) {
      const id = String(flow.categoryId);
      // a deleted category joins the one row of the uncategorized
      return known.has(id) ? id : UNCATEGORIZED;
    }
    return flow.debtId ? DEBT_PAYMENTS : UNCATEGORIZED;
  }

  private totals(
    flows: Flow[],
    conv: Converter,
    categories: CategoryDocument[],
  ): Totals {
    const known = new Set(categories.map((c) => c._id.toString()));
    const totals: Totals = {
      incomeMinor: 0,
      expenseMinor: 0,
      unconvertedCount: 0,
      spend: { byCategory: new Map(), unconverted: new Map() },
    };
    for (const flow of flows) {
      const converted = conv.convert(flow.amountMinor, flow.currency);
      const key =
        flow.type === 'expense' ? this.categoryKey(flow, known) : null;
      if (converted === null) {
        totals.unconvertedCount += 1;
        if (key) {
          totals.spend.unconverted.set(
            key,
            (totals.spend.unconverted.get(key) ?? 0) + 1,
          );
        }
        continue;
      }
      if (flow.type === 'income') {
        totals.incomeMinor += converted;
      } else {
        totals.expenseMinor += converted;
        totals.spend.byCategory.set(
          key!,
          (totals.spend.byCategory.get(key!) ?? 0) + converted,
        );
      }
    }
    return totals;
  }

  private buildCategoryBreakdown(
    spend: CategorySpend,
    categoryMap: Map<string, CategoryDocument>,
  ): ICategorySpend[] {
    const total = sum(spend.byCategory.values());

    return Array.from(spend.byCategory.entries())
      .map(([categoryId, amountMinor]) => {
        const category = categoryMap.get(categoryId);
        const [categoryName, color] =
          categoryId === DEBT_PAYMENTS
            ? ['Debt payments', '#64748B']
            : [category?.name ?? 'Uncategorized', category?.color ?? '#6B7280'];
        return {
          categoryId,
          categoryName,
          color,
          amountMinor,
          percentage: percent(amountMinor, total),
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }

  /**
   * Spend by category for a given month (if `month` is provided) or the
   * whole calendar year otherwise. Defaults to the current year. Days that
   * have not come yet are not counted.
   */
  async getCategoryBreakdown(
    userId: string,
    options: { year?: number; month?: number; displayCurrency?: string } = {},
  ): Promise<ICategoryBreakdown> {
    const { conv } = await this.converter(options.displayCurrency);
    const year = options.year ?? calendarToday().getUTCFullYear();
    const start = monthStartOf(year, options.month ? options.month - 1 : 0);
    const end = options.month
      ? monthStartOf(year, options.month)
      : monthStartOf(year + 1, 0);

    const [flows, categories] = await Promise.all([
      this.loadFlows(userId, start, end),
      this.categoriesForUser(userId),
    ]);
    const { spend } = this.totals(flows, conv, categories);

    return {
      currency: conv.currency,
      items: this.buildCategoryBreakdown(spend, this.categoryMap(categories)),
      unconvertedCount: sum(spend.unconverted.values()),
    };
  }

  /** Income and expenses per month for the trailing N months (including the current one). */
  async getMonthlyTrends(
    userId: string,
    months = 6,
    categories?: CategoryDocument[],
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IMonthlyTrend[]> {
    const { conv } = await this.converter(displayCurrency);
    return this.trends(userId, months, categories, conv);
  }

  private async trends(
    userId: string,
    months: number,
    categories: CategoryDocument[] | undefined,
    conv: Converter,
  ): Promise<IMonthlyTrend[]> {
    const cats = categories ?? (await this.categoriesForUser(userId));
    const categoryMap = this.categoryMap(cats);

    const today = calendarToday();
    const monthStarts = Array.from({ length: months }, (_, i) =>
      monthStartOf(
        today.getUTCFullYear(),
        today.getUTCMonth() - (months - 1 - i),
      ),
    );
    const flows = await this.loadFlows(
      userId,
      monthStarts[0],
      monthStartOf(today.getUTCFullYear(), today.getUTCMonth() + 1),
    );
    const byMonth = new Map<string, Flow[]>();
    for (const flow of flows) {
      const label = monthLabel(new Date(flow.date));
      const list = byMonth.get(label);
      if (list) list.push(flow);
      else byMonth.set(label, [flow]);
    }

    return monthStarts.map((start) => {
      const label = monthLabel(start);
      const totals = this.totals(byMonth.get(label) ?? [], conv, cats);
      return {
        month: label,
        currency: conv.currency,
        incomeMinor: totals.incomeMinor,
        expenseMinor: totals.expenseMinor,
        breakdown: this.buildCategoryBreakdown(totals.spend, categoryMap),
        unconvertedCount: totals.unconvertedCount,
      };
    });
  }

  /** Budget vs. actual for every category that has a budget set. */
  async getBudgetStatus(
    userId: string,
    categories?: CategoryDocument[],
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IBudgetStatus[]> {
    const { conv } = await this.converter(displayCurrency);
    return this.budgets(userId, categories, conv);
  }

  private async budgets(
    userId: string,
    categories: CategoryDocument[] | undefined,
    conv: Converter,
  ): Promise<IBudgetStatus[]> {
    const cats = categories ?? (await this.categoriesForUser(userId));
    const budgeted = cats.filter((c) => c.budgetLimitMinor != null);
    if (budgeted.length === 0) return [];

    const today = calendarToday();
    const year = today.getUTCFullYear();
    const monthStart = monthStartOf(year, today.getUTCMonth());
    const yearEnd = monthStartOf(year + 1, 0);

    const flows = await this.loadFlows(userId, monthStartOf(year, 0), yearEnd);
    const monthly = this.totals(
      flows.filter((f) => new Date(f.date) >= monthStart),
      conv,
      cats,
    ).spend;
    const yearly = this.totals(flows, conv, cats).spend;

    return budgeted.map((category) => {
      const id = category._id.toString();
      const spend = category.budgetPeriod === 'yearly' ? yearly : monthly;
      const spentMinor = spend.byCategory.get(id) ?? 0;
      const budgetLimitMinor = conv.convert(
        category.budgetLimitMinor!,
        category.budgetCurrency ?? DEFAULT_CURRENCY,
      );
      return {
        categoryId: id,
        categoryName: category.name,
        currency: conv.currency,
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

  /**
   * Recurring expenses and debt installments due within the next `withinDays`
   * days, plus the ones already overdue.
   */
  async getUpcomingPayments(
    userId: string,
    withinDays = 30,
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IUpcomingItem[]> {
    const { conv } = await this.converter(displayCurrency);
    return this.upcoming(userId, withinDays, conv);
  }

  private async upcoming(
    userId: string,
    withinDays: number,
    conv: Converter,
  ): Promise<IUpcomingItem[]> {
    const cutoff = calendarDayEnd(withinDays);
    const live = { userId, deletedAt: { $exists: false } };

    const [rules, debts] = await Promise.all([
      this.ruleModel
        .find({
          ...live,
          isActive: true,
          'template.type': 'expense',
          nextDueDate: { $lte: cutoff },
        })
        .exec(),
      this.debtModel.find(live).exec(),
    ]);
    const due = rules.filter(
      (rule) => !rule.endDate || rule.nextDueDate <= rule.endDate,
    );
    const accounts = await this.accountModel
      .find({
        userId,
        _id: { $in: due.map((rule) => rule.template.accountId) },
        // the job cannot post on an archived account: nothing is coming
        archivedAt: null,
      })
      .select('currency')
      .lean()
      .exec();
    const currencies = new Map(
      accounts.map((account) => [String(account._id), account.currency]),
    );

    const recurringItems: IUpcomingItem[] = due.flatMap((rule) => {
      const currency = currencies.get(rule.template.accountId);
      if (!currency) return [];
      return [
        {
          sourceId: rule._id.toString(),
          description: rule.description,
          amountMinor: conv.convert(rule.template.amountMinor, currency),
          currency: conv.currency,
          originalAmountMinor: rule.template.amountMinor,
          originalCurrency: currency,
          dueDate: rule.nextDueDate,
          daysUntilDue: daysUntilDue(rule.nextDueDate),
          type: 'recurring' as const,
        },
      ];
    });

    const installmentItems: IUpcomingItem[] = debts.flatMap((debt) =>
      debt.schedule
        .filter(
          (row) => !row.paidAt && row.dueDate.getTime() <= cutoff.getTime(),
        )
        .map((row) => ({
          sourceId: debt._id.toString(),
          description: `${debt.name} (#${row.n})`,
          debtName: debt.name,
          amountMinor: conv.convert(row.totalDueMinor, debt.currency),
          currency: conv.currency,
          originalAmountMinor: row.totalDueMinor,
          originalCurrency: debt.currency,
          dueDate: row.dueDate,
          daysUntilDue: daysUntilDue(row.dueDate),
          type: 'installment' as const,
        })),
    );

    return [...recurringItems, ...installmentItems].sort(
      (a, b) => a.dueDate.getTime() - b.dueDate.getTime(),
    );
  }

  /** Accounts minus what is still owed on debts. */
  private async netWorth(userId: string, conv: Converter): Promise<INetWorth> {
    const [accounts, debts] = await Promise.all([
      this.accountsService.findAllWithBalances(userId),
      this.debtModel.find({ userId, deletedAt: { $exists: false } }).exec(),
    ]);
    let unconvertedCount = 0;
    let accountsMinor = 0;
    for (const account of accounts) {
      const converted = conv.convert(account.balanceMinor, account.currency);
      if (converted === null) unconvertedCount += 1;
      else accountsMinor += converted;
    }
    let debtsMinor = 0;
    for (const debt of debts) {
      const unpaid = sum(
        debt.schedule.filter((row) => !row.paidAt).map((r) => r.principalMinor),
      );
      if (unpaid === 0) continue;
      const converted = conv.convert(unpaid, debt.currency);
      if (converted === null) unconvertedCount += 1;
      else debtsMinor += converted;
    }
    return {
      currency: conv.currency,
      totalMinor: accountsMinor - debtsMinor,
      accountsMinor,
      debtsMinor,
      unconvertedCount,
    };
  }

  /** From the 1st to today, against the same days of the month before. */
  private async monthComparison(
    userId: string,
    conv: Converter,
    categories: CategoryDocument[],
  ): Promise<{ month: IMonthComparison; current: Totals }> {
    const today = calendarToday();
    const year = today.getUTCFullYear();
    const start = monthStartOf(year, today.getUTCMonth());
    const previousStart = monthStartOf(year, today.getUTCMonth() - 1);
    const daysInPrevious = Math.round(
      (start.getTime() - previousStart.getTime()) / DAY_MS,
    );
    const day = Math.min(today.getUTCDate(), daysInPrevious);
    const previousEnd = new Date(previousStart.getTime() + (day - 1) * DAY_MS);

    const [now, before] = await Promise.all([
      this.loadFlows(userId, start, tomorrow()),
      this.loadFlows(
        userId,
        previousStart,
        new Date(previousEnd.getTime() + DAY_MS),
      ),
    ]);
    const current = this.totals(now, conv, categories);
    const previous = this.totals(before, conv, categories);
    const change = (cur: number, prev: number) =>
      prev > 0 ? percent(cur - prev, prev) : null;

    return {
      current,
      month: {
        start: dayLabel(start),
        end: dayLabel(today),
        previousStart: dayLabel(previousStart),
        previousEnd: dayLabel(previousEnd),
        incomeMinor: current.incomeMinor,
        expenseMinor: current.expenseMinor,
        previousIncomeMinor: previous.incomeMinor,
        previousExpenseMinor: previous.expenseMinor,
        expenseChange: change(current.expenseMinor, previous.expenseMinor),
        incomeChange: change(current.incomeMinor, previous.incomeMinor),
        unconvertedCount: current.unconvertedCount,
        previousUnconvertedCount: previous.unconvertedCount,
      },
    };
  }

  /** Aggregated payload backing the dashboard — one call, every widget. */
  async getSummary(
    userId: string,
    displayCurrency = DEFAULT_CURRENCY as string,
  ): Promise<IDashboardSummary> {
    const { conv, snapshot } = await this.converter(displayCurrency);
    const categories = await this.categoriesForUser(userId);
    const categoryMap = this.categoryMap(categories);

    const [
      netWorth,
      { month, current },
      budgetStatus,
      upcomingPayments,
      monthlyTrends,
    ] = await Promise.all([
      this.netWorth(userId, conv),
      this.monthComparison(userId, conv, categories),
      this.budgets(userId, categories, conv),
      this.upcoming(userId, 30, conv),
      this.trends(userId, 6, categories, conv),
    ]);

    return {
      currency: conv.currency,
      rates: {
        source: snapshot.source,
        asOf: snapshot.asOf ? dayLabel(snapshot.asOf) : null,
        status: snapshot.status,
        used: conv.used(),
      },
      netWorth,
      month,
      categoryBreakdown: this.buildCategoryBreakdown(
        current.spend,
        categoryMap,
      ),
      budgetStatus,
      upcomingPayments,
      monthlyTrends,
    };
  }
}
