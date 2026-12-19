import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EnvironmentalAction,
  EnvironmentalActionSchema,
} from './schemas/environmental-action.schema';
import { GreenIslamService } from './green-islam.service';
import { GreenIslamController } from './green-islam.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EnvironmentalAction.name, schema: EnvironmentalActionSchema },
    ]),
  ],
  providers: [GreenIslamService],
  controllers: [GreenIslamController],
  exports: [GreenIslamService],
})
export class GreenIslamModule {}
