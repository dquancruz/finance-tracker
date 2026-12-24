import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  calendarToday,
  DEFAULT_CURRENCY,
  formatMoney,
} from '@finance-tracker/finance-utils';
import type { IBudgetStatus, IUpcomingItem } from '@finance-tracker/shared';
import { AnalyticsService } from '../analytics/analytics.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { UsersService } from '../users/users.service';
import { NotificationsService } from './notifications.service';

/**
 * Note: dedupe is no longer time-window based. `dedupeKey` already encodes
 * the period (month for budget overruns, exact due date for payments, due date
 * of the latest late installment for overdue debts), and
 * the schema's unique `(userId, dedupeKey)` index means a key is only ever
 * inserted once — see `NotificationsService.createDeduped`.
 */
/** Only alert on payments due within this many days. */
const UPCOMING_PAYMENT_WINDOW_DAYS = 3;
/** Budget usage percentage at (or above) which a category counts as "over budget". */
const BUDGET_OVERRUN_THRESHOLD = 100;

/** The calendar month "today" falls in, like the budgets it dedupes. */
function monthKey(): string {
  return calendarToday().toISOString().slice(0, 7);
}

/** `YYYY-MM-DD` of a due date, stored as UTC midnight. */
function dayKey(date: Date): string {
  return new Date(date).toISOString().slice(0, 10);
}

/** In the display currency, or in the original one if it cannot be converted. */
function itemsTotal(items: IUpcomingItem[]): string {
  let converted = 0;
  let original = 0;
  let convertible = true;
  for (const item of items) {
    original += item.originalAmountMinor;
    if (item.amountMinor === null) convertible = false;
    else converted += item.amountMinor;
  }
  // every installment of a debt is in the currency of the debt
  return convertible
    ? formatAmount(converted, items[0].currency)
    : formatAmount(original, items[0].originalCurrency);
}

function formatAmount(amountMinor: number, currency: string): string {
  try {
    return formatMoney({ amountMinor, currency }, 'en-US');
  } catch {
    return `${amountMinor} ${currency} (minor units)`;
  }
}

/**
 * Hourly job that scans every active user for budget overruns,
 * soon-due payments and overdue installments, creating a `Notification` and pushing it in
 * real time (`budget:alert` / `recurring:due_soon`) the first time it's
 * detected. Re-checks are deduped atomically via the unique
 * `(userId, dedupeKey)` index (see `NotificationsService.createDeduped`),
 * and overlapping runs are skipped via an in-process lock.
 */
@Injectable()
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly analyticsService: AnalyticsService,
    private readonly notificationsService: NotificationsService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  /**
   * In-process overlap guard: if a run is still in flight (slow DB, large
   * user base, or a manual trigger) when the next tick fires, skip it
   * instead of running two passes concurrently. This is a single-instance
   * lock — if the API ever scales horizontally, replace with a distributed
   * lock (e.g. a Mongo/Redis lease) so multiple instances don't each run
   * their own hourly pass.
   */
  private isRunning = false;

  @Cron(CronExpression.EVERY_HOUR)
  async handleChecks(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn(
        'Skipping run: previous notification check is still in progress',
      );
      return;
    }

    this.isRunning = true;
    try {
      const users = await this.usersService.findAllActive();
      let created = 0;

      for (const user of users) {
        const userId = user._id.toString();
        const currency = user.defaultCurrency ?? DEFAULT_CURRENCY;
        created += await this.checkBudgetOverruns(userId, currency);
        created += await this.checkUpcomingPayments(userId, currency);
      }

      if (created > 0) {
        this.logger.log(`Created ${created} notification(s)`);
      }
    } finally {
      this.isRunning = false;
    }
  }

  private async checkBudgetOverruns(
    userId: string,
    currency: string,
  ): Promise<number> {
    const budgetStatus = await this.analyticsService.getBudgetStatus(
      userId,
      undefined,
      currency,
    );
    // A budget that cannot be converted has no percentage to compare
    const overruns = budgetStatus.filter(
      (b) => b.percentage !== null && b.percentage >= BUDGET_OVERRUN_THRESHOLD,
    );

    let created = 0;
    for (const overrun of overruns) {
      created += (await this.notifyBudgetOverrun(userId, overrun)) ? 1 : 0;
    }
    return created;
  }

  private async notifyBudgetOverrun(
    userId: string,
    overrun: IBudgetStatus,
  ): Promise<boolean> {
    const dedupeKey = `budget:${overrun.categoryId}:${monthKey()}`;

    const { notification, created } =
      await this.notificationsService.createDeduped(userId, {
        type: 'budget_overrun',
        title: `Budget exceeded: ${overrun.categoryName}`,
        message: `You've spent ${formatAmount(overrun.spentMinor, overrun.currency)} of your ${formatAmount(
          overrun.budgetLimitMinor!,
          overrun.currency,
        )} budget for ${overrun.categoryName} (${overrun.percentage!.toFixed(0)}%).${
          overrun.unconvertedCount > 0
            ? ` ${overrun.unconvertedCount} expense(s) could not be converted and are not included.`
            : ''
        }`,
        dedupeKey,
        metadata: {
          categoryId: overrun.categoryId,
          percentage: overrun.percentage,
        },
      });
    if (!created) return false;

    this.realtimeGateway.emitBudgetAlert(userId, notification);
    return true;
  }

  private async checkUpcomingPayments(
    userId: string,
    currency: string,
  ): Promise<number> {
    const upcoming = await this.analyticsService.getUpcomingPayments(
      userId,
      UPCOMING_PAYMENT_WINDOW_DAYS,
      currency,
    );
    const dueSoon = upcoming.filter(
      (item) =>
        item.daysUntilDue >= 0 &&
        item.daysUntilDue <= UPCOMING_PAYMENT_WINDOW_DAYS,
    );

    let created = 0;
    for (const item of dueSoon) {
      created += (await this.notifyPaymentDue(userId, item)) ? 1 : 0;
    }
    for (const installments of this.overdueByDebt(upcoming)) {
      created += (await this.notifyOverdue(userId, installments)) ? 1 : 0;
    }
    return created;
  }

  /** Unpaid installments whose due date has passed, grouped by debt. */
  private overdueByDebt(items: IUpcomingItem[]): IUpcomingItem[][] {
    const byDebt = new Map<string, IUpcomingItem[]>();
    for (const item of items) {
      if (item.type !== 'installment' || item.daysUntilDue >= 0) continue;
      const list = byDebt.get(item.sourceId);
      if (list) list.push(item);
      else byDebt.set(item.sourceId, [item]);
    }
    return [...byDebt.values()];
  }

  /**
   * One alert per debt, repeated only when a later installment falls behind.
   * The dedupe key alone is not enough: paying the latest late installment
   * first would move it back to an earlier date and alert again.
   */
  private async notifyOverdue(
    userId: string,
    installments: IUpcomingItem[],
  ): Promise<boolean> {
    const { sourceId, debtName, description } = installments[0];
    const overdueThrough = installments
      .map((item) => dayKey(item.dueDate))
      .reduce((latest, day) => (day > latest ? day : latest));
    const alerted = await this.notificationsService.hasOverdueNotice(
      userId,
      sourceId,
      overdueThrough,
    );
    if (alerted) return false;

    const count = installments.length;
    const { notification, created } =
      await this.notificationsService.createDeduped(userId, {
        type: 'payment_due',
        title: 'Overdue payment',
        message: `${debtName ?? description} — ${count} overdue installment${
          count === 1 ? '' : 's'
        }, ${itemsTotal(installments)} in total.`,
        dedupeKey: `overdue:${sourceId}:${overdueThrough}`,
        metadata: { sourceId, overdueThrough, overdueCount: count },
      });
    if (!created) return false;

    this.realtimeGateway.emitRecurringDueSoon(userId, notification);
    return true;
  }

  private async notifyPaymentDue(
    userId: string,
    item: IUpcomingItem,
  ): Promise<boolean> {
    const dedupeKey = `payment:${item.sourceId}:${dayKey(item.dueDate)}`;

    const dueLabel =
      item.daysUntilDue === 0 ? 'today' : `in ${item.daysUntilDue} day(s)`;
    const { notification, created } =
      await this.notificationsService.createDeduped(userId, {
        type: 'payment_due',
        title: 'Upcoming payment',
        message: `${item.description} — ${
          item.amountMinor === null
            ? formatAmount(item.originalAmountMinor, item.originalCurrency)
            : formatAmount(item.amountMinor, item.currency)
        } due ${dueLabel}.`,
        dedupeKey,
        metadata: { sourceId: item.sourceId },
      });
    if (!created) return false;

    this.realtimeGateway.emitRecurringDueSoon(userId, notification);
    return true;
  }
}
