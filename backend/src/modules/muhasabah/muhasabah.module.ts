import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Journal, JournalSchema } from './schemas/journal.schema';
import { MuhasabahService } from './muhasabah.service';
import { MuhasabahController } from './muhasabah.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: Journal.name, schema: JournalSchema }])],
  providers: [MuhasabahService],
  controllers: [MuhasabahController],
  exports: [MuhasabahService],
})
export class MuhasabahModule {}
