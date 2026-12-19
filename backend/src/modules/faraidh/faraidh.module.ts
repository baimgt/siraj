import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FaraidhCase, FaraidhCaseSchema } from './schemas/faraidh-case.schema';
import { FaraidhService } from './faraidh.service';
import { FaraidhController } from './faraidh.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: FaraidhCase.name, schema: FaraidhCaseSchema }]),
  ],
  providers: [FaraidhService],
  controllers: [FaraidhController],
  exports: [FaraidhService],
})
export class FaraidhModule {}
