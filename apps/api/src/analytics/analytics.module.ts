import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { Account, AccountSchema } from '../accounts/schemas/account.schema';
import { CategoriesModule } from '../categories/categories.module';
import { Debt, DebtSchema } from '../debts/schemas/debt.schema';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import {
  RecurringRule,
  RecurringRuleSchema,
} from '../recurring-rules/schemas/recurring-rule.schema';
import {
  Transaction,
  TransactionSchema,
} from '../transactions/schemas/transaction.schema';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionSchema },
      { name: Debt.name, schema: DebtSchema },
      { name: RecurringRule.name, schema: RecurringRuleSchema },
      { name: Account.name, schema: AccountSchema },
    ]),
    AccountsModule,
    CategoriesModule,
    ExchangeRatesModule,
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
