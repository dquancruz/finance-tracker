import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { Debt, DebtSchema } from '../debts/schemas/debt.schema';
import {
  RecurringRule,
  RecurringRuleSchema,
} from '../recurring-rules/schemas/recurring-rule.schema';
import {
  Transaction,
  TransactionSchema,
} from '../transactions/schemas/transaction.schema';
import { Account, AccountSchema } from './schemas/account.schema';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    RealtimeModule,
    MongooseModule.forFeature([
      { name: Account.name, schema: AccountSchema },
      { name: Debt.name, schema: DebtSchema },
      { name: Transaction.name, schema: TransactionSchema },
      { name: RecurringRule.name, schema: RecurringRuleSchema },
    ]),
  ],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
