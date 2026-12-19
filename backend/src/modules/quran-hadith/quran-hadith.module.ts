import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  HadithBookmark,
  HadithBookmarkSchema,
  QuranBookmark,
  QuranBookmarkSchema,
} from './schemas/quran-hadith.schema';
import { QuranHadithService } from './quran-hadith.service';
import { QuranHadithController } from './quran-hadith.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: QuranBookmark.name, schema: QuranBookmarkSchema },
      { name: HadithBookmark.name, schema: HadithBookmarkSchema },
    ]),
  ],
  providers: [QuranHadithService],
  controllers: [QuranHadithController],
  exports: [QuranHadithService],
})
export class QuranHadithModule {}
