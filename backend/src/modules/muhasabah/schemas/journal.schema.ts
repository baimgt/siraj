import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type JournalDocument = HydratedDocument<Journal>;

/**
 * Private Encrypted Muhasabah Journal (PRD §3.7)
 * - Sensitive reflection text is encrypted at rest via AES-256-GCM.
 * - Strictly owner-accessible; NO admin dashboard read endpoint exists.
 */
@Schema({ collection: 'journals', timestamps: true })
export class Journal {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  titleEncrypted!: string;

  @Prop({ required: true })
  contentEncrypted!: string;

  @Prop({ type: String, default: null })
  gratitudeEncrypted!: string | null;

  @Prop({ required: true, enum: ['tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'] })
  mood!: 'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap';

  @Prop({ type: [String], default: [] })
  positiveHabits!: string[];

  @Prop({ required: true, min: 1, max: 5, default: 4 })
  selfRating!: number;

  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  entryDateKey!: string;

  @Prop({ type: Date, default: null, index: true })
  deletedAt!: Date | null;
}

export const JournalSchema = SchemaFactory.createForClass(Journal);
JournalSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
