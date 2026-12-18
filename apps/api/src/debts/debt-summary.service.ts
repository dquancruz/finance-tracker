import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  calendarToday,
  DEFAULT_CURRENCY,
  sumConvertedAmounts,
} from '@finance-tracker/finance-utils';
import type { IDebtSummary } from '@finance-tracker/shared';
import { Model } from 'mongoose';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/schemas/transaction.schema';
import { Debt, DebtDocument } from './schemas/debt.schema';

const INCOME_MONTHS = 3;

@Injectable()
export class DebtSummaryService {
  constructor(
    @InjectModel(Debt.name)
    private readonly debtModel: Model<DebtDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  async summarize(
    userId: string,
    currency: string = DEFAULT_CURRENCY,
  ): Promise<IDebtSummary> {
    const today = calendarToday();
    const monthStart = (offset: number) =>
      new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1),
      );
    const live = { userId, deletedAt: { $exists: false } };
    const [debts, income, rates] = await Promise.all([
      this.debtModel.find(live).exec(),
      this.transactionModel
        .find({
          ...live,
          type: 'income',
          date: { $gte: monthStart(-INCOME_MONTHS), $lt: monthStart(0) },
        })
        .exec(),
      this.exchangeRatesService.getRates(),
    ]);

    const from = monthStart(0);
    const to = monthStart(1);
    const outstanding: Array<{ amount: number; currency: string }> = [];
    const thisMonth: Array<{ amount: number; currency: string }> = [];
    for (const debt of debts) {
      let unpaid = 0;
      let due = 0;
      for (const row of debt.schedule) {
        if (!row.paidAt) unpaid += row.principalMinor;
        if (row.dueDate >= from && row.dueDate < to) due += row.totalDueMinor;
      }
      outstanding.push({ amount: unpaid, currency: debt.currency });
      thisMonth.push({ amount: due, currency: debt.currency });
    }

    const owed = sumConvertedAmounts(outstanding, currency, rates);
    const due = sumConvertedAmounts(thisMonth, currency, rates);
    const earned = sumConvertedAmounts(
      income.map((t) => ({ amount: t.amountMinor, currency: t.currency })),
      currency,
      rates,
    );
    const average = Math.round(earned.total / INCOME_MONTHS);

    return {
      currency,
      outstandingPrincipalMinor: owed.total,
      monthInstallmentsMinor: due.total,
      averageMonthlyIncomeMinor: average,
      committedIncomePercentage:
        average > 0 ? Math.round((due.total / average) * 10000) / 100 : null,
      unconvertedDebts: owed.unconvertedCount,
      unconvertedIncome: earned.unconvertedCount,
    };
  }
}
