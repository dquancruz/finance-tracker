import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  convertCurrency,
  DEFAULT_CURRENCY,
  MAX_AMOUNT_MINOR,
  projectGoal,
  simulateNewInstallment,
  type ExchangeRates,
  type InstallmentContext,
  type InstallmentSimulation,
  type NewInstallment,
} from '@finance-tracker/finance-utils';
import type { IInstallmentSimulation } from '@finance-tracker/shared';
import { Model } from 'mongoose';
import { DebtSummaryService } from '../debts/debt-summary.service';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { Goal, GoalDocument } from '../goals/schemas/goal.schema';
import { SimulateInstallmentDto } from './dto/simulate-installment.dto';

type SimulatedGoalInput = InstallmentContext['goals'][number];

/**
 * `null` when there is no rate, or the result is more than can be projected or
 * so small that an amount rounds away.
 */
function convertGoal(
  goal: GoalDocument,
  to: string,
  rates: ExchangeRates,
): SimulatedGoalInput | null {
  const [currentMinor, targetMinor, monthlyContributionMinor] = [
    goal.currentMinor,
    goal.targetMinor,
    goal.monthlyContributionMinor,
  ].map((amount) => {
    const converted = convertCurrency(amount, goal.currency, to, rates);
    return converted !== null &&
      converted <= MAX_AMOUNT_MINOR &&
      (converted > 0 || amount === 0)
      ? converted
      : null;
  });
  if (
    currentMinor === null ||
    targetMinor === null ||
    monthlyContributionMinor === null
  ) {
    return null;
  }
  return {
    id: String(goal._id),
    currentMinor,
    targetMinor,
    monthlyContributionMinor,
  };
}

function simulate(
  installment: NewInstallment,
  context: InstallmentContext,
): InstallmentSimulation {
  try {
    return simulateNewInstallment(installment, context);
  } catch (error) {
    // interest or a conversion can push amounts past what is representable
    if (error instanceof RangeError) {
      throw new BadRequestException('The amounts are too large to simulate');
    }
    throw error;
  }
}

/** Answers "what if": it only reads. */
@Injectable()
export class SimulationsService {
  constructor(
    @InjectModel(Goal.name)
    private readonly goalModel: Model<GoalDocument>,
    private readonly summaryService: DebtSummaryService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  async installment(
    userId: string,
    dto: SimulateInstallmentDto,
  ): Promise<IInstallmentSimulation> {
    const interestType = dto.interestType ?? 'none';
    if (interestType !== 'none' && dto.interestRate === undefined) {
      throw new BadRequestException(
        'An installment with interest needs an interestRate',
      );
    }
    if (interestType === 'none' && dto.interestRate) {
      throw new BadRequestException(
        'Send interestType along with interestRate',
      );
    }

    const currency = dto.currency ?? DEFAULT_CURRENCY;
    const [summary, goals, rates] = await Promise.all([
      this.summaryService.summarize(userId, currency),
      this.goalModel
        .find({ userId, deletedAt: { $exists: false }, status: 'active' })
        .sort({ _id: 1 })
        .exec(),
      this.exchangeRatesService.getRates(),
    ]);
    const converted = goals.map((goal) => convertGoal(goal, currency, rates));
    const usable = converted.filter((goal) => goal !== null);
    const result = simulate(
      {
        amountMinor: dto.amountMinor,
        numInstallments: dto.numInstallments,
        interestRate: dto.interestRate,
        interestType,
      },
      {
        monthlyIncomeMinor: summary.averageMonthlyIncomeMinor,
        currentInstallmentsMinor: summary.monthInstallmentsMinor,
        goals: usable,
      },
    );
    if (result.installmentMinor < 1) {
      throw new BadRequestException(
        'The amount is too small for that many installments',
      );
    }

    const byId = new Map(goals.map((goal) => [String(goal._id), goal]));
    return {
      ...result,
      currency,
      averageMonthlyIncomeMinor: summary.averageMonthlyIncomeMinor,
      currentInstallmentsMinor: summary.monthInstallmentsMinor,
      goals: result.goals.map(({ id, delayMonths }) => {
        const goal = byId.get(id)!;
        // in its own currency, as its projection says: converting rounds
        const before = projectGoal({
          currentMinor: goal.currentMinor,
          targetMinor: goal.targetMinor,
          monthlyContributionMinor: goal.monthlyContributionMinor,
        }).months;
        const known = before !== null && delayMonths !== null;
        return {
          id,
          name: goal.name,
          monthsBefore: before,
          monthsAfter: known ? before + delayMonths : null,
          delayMonths: known ? delayMonths : null,
        };
      }),
      unconvertedDebts: summary.unconvertedDebts,
      unconvertedIncome: summary.unconvertedIncome,
      unconvertedGoals: goals.length - usable.length,
    };
  }
}
