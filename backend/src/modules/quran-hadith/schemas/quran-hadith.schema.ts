import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type QuranBookmarkDocument = HydratedDocument<QuranBookmark>;

@Schema({ collection: 'quran_bookmarks', timestamps: true })
export class QuranBookmark {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, min: 1, max: 114 })
  surahNumber!: number;

  @Prop({ required: true })
  surahName!: string;

  @Prop({ required: true, min: 1, max: 286 })
  ayahNumber!: number;

  @Prop({ type: String, default: null, maxlength: 400 })
  reflectionNote!: string | null;
}

export const QuranBookmarkSchema = SchemaFactory.createForClass(QuranBookmark);
QuranBookmarkSchema.index({ userId: 1, surahNumber: 1, ayahNumber: 1 }, { unique: true });

export type HadithBookmarkDocument = HydratedDocument<HadithBookmark>;

@Schema({ collection: 'hadith_bookmarks', timestamps: true })
export class HadithBookmark {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  hadithId!: string;

  @Prop({ required: true })
  book!: string;

  @Prop({ required: true })
  title!: string;
}

export const HadithBookmarkSchema = SchemaFactory.createForClass(HadithBookmark);
HadithBookmarkSchema.index({ userId: 1, hadithId: 1 }, { unique: true });
