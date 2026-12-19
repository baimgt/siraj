import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  FamilyReminder,
  FamilyReminderSchema,
  FinanceGoal,
  FinanceGoalSchema,
} from './schemas/family-finance.schema';
import { FamilyFinanceService } from './family-finance.service';
import { FamilyFinanceController } from './family-finance.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FinanceGoal.name, schema: FinanceGoalSchema },
      { name: FamilyReminder.name, schema: FamilyReminderSchema },
    ]),
  ],
  providers: [FamilyFinanceService],
  controllers: [FamilyFinanceController],
  exports: [FamilyFinanceService],
})
export class FamilyFinanceModule {}
