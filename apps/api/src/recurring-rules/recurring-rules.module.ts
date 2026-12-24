import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionsModule } from '../transactions/transactions.module';
import { UsersModule } from '../users/users.module';
import { RecurringRuleProcessor } from './recurring-rule.processor';
import { RecurringRulesController } from './recurring-rules.controller';
import { RecurringRulesService } from './recurring-rules.service';
import {
  RecurringRule,
  RecurringRuleSchema,
} from './schemas/recurring-rule.schema';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    RealtimeModule,
    MongooseModule.forFeature([
      { name: RecurringRule.name, schema: RecurringRuleSchema },
    ]),
    TransactionsModule,
    UsersModule,
  ],
  controllers: [RecurringRulesController],
  providers: [RecurringRulesService, RecurringRuleProcessor],
})
export class RecurringRulesModule {}
