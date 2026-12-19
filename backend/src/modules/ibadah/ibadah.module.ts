import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IbadahActivity, IbadahActivitySchema } from './schemas/ibadah-activity.schema';
import { IbadahService } from './ibadah.service';
import { IbadahController } from './ibadah.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: IbadahActivity.name, schema: IbadahActivitySchema }]),
  ],
  providers: [IbadahService],
  controllers: [IbadahController],
  exports: [IbadahService],
})
export class IbadahModule {}
