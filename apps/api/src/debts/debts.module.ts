import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { DebtSummaryService } from './debt-summary.service';
import { DebtsController } from './debts.controller';
import { DebtsService } from './debts.service';
import { Debt, DebtSchema } from './schemas/debt.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Debt.name, schema: DebtSchema }]),
    // also provides the Transaction and Account models
    TransactionsModule,
    ExchangeRatesModule,
  ],
  controllers: [DebtsController],
  providers: [DebtsService, DebtSummaryService],
})
export class DebtsModule {}
