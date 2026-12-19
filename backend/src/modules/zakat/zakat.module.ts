import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ZakatCalculation, ZakatCalculationSchema } from './schemas/zakat-calculation.schema';
import { ZakatService } from './zakat.service';
import { ZakatController } from './zakat.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ZakatCalculation.name, schema: ZakatCalculationSchema },
    ]),
  ],
  providers: [ZakatService],
  controllers: [ZakatController],
  exports: [ZakatService],
})
export class ZakatModule {}
