import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FaraidhCaseDocument = HydratedDocument<FaraidhCase>;

@Schema({ collection: 'faraidh_cases', timestamps: true })
export class FaraidhCase {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 140 })
  caseLabel!: string;

  @Prop({ required: true, type: Object })
  inputSnapshot!: Record<string, unknown>;

  @Prop({ required: true, type: Object })
  resultSnapshot!: Record<string, unknown>;

  @Prop({ required: true })
  awlApplied!: boolean;

  @Prop({ required: true })
  raddApplied!: boolean;

  @Prop({ required: true })
  requiresScholarReview!: boolean;

  @Prop({ required: true })
  algorithmVersion!: string;

  @Prop({ required: true })
  referenceSource!: string;
}

export const FaraidhCaseSchema = SchemaFactory.createForClass(FaraidhCase);
FaraidhCaseSchema.index({ userId: 1, createdAt: -1 });
