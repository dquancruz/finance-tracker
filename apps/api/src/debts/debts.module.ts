import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { DebtSummaryService } from './debt-summary.service';
import { DebtsController } from './debts.controller';
import { DebtsService } from './debts.service';
import { Debt, DebtSchema } from './schemas/debt.schema';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    RealtimeModule,
    MongooseModule.forFeature([{ name: Debt.name, schema: DebtSchema }]),
    // also provides the Transaction and Account models
    TransactionsModule,
    ExchangeRatesModule,
  ],
  controllers: [DebtsController],
  providers: [DebtsService, DebtSummaryService],
  exports: [DebtSummaryService],
})
export class DebtsModule {}
