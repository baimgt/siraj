import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  HalalProduct,
  HalalProductSchema,
  HalalReport,
  HalalReportSchema,
  WakafContribution,
  WakafContributionSchema,
  WakafProject,
  WakafProjectSchema,
} from './schemas/halal-wakaf.schema';
import { HalalWakafService } from './halal-wakaf.service';
import { HalalWakafController } from './halal-wakaf.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: HalalProduct.name, schema: HalalProductSchema },
      { name: HalalReport.name, schema: HalalReportSchema },
      { name: WakafProject.name, schema: WakafProjectSchema },
      { name: WakafContribution.name, schema: WakafContributionSchema },
    ]),
  ],
  providers: [HalalWakafService],
  controllers: [HalalWakafController],
  exports: [HalalWakafService],
})
export class HalalWakafModule {}
