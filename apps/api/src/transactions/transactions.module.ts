import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Account, AccountSchema } from '../accounts/schemas/account.schema';
import { CategoriesModule } from '../categories/categories.module';
import { Debt, DebtSchema } from '../debts/schemas/debt.schema';
import { EntryService } from './entry.service';
import { Transaction, TransactionSchema } from './schemas/transaction.schema';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    RealtimeModule,
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionSchema },
      { name: Account.name, schema: AccountSchema },
      { name: Debt.name, schema: DebtSchema },
    ]),
    CategoriesModule,
  ],
  controllers: [TransactionsController],
  providers: [TransactionsService, EntryService],
  exports: [EntryService, MongooseModule],
})
export class TransactionsModule {}
