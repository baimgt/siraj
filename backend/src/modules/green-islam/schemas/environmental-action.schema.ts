import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type EnvironmentalActionDocument = HydratedDocument<EnvironmentalAction>;

export enum GreenActionCategory {
  WasteReduction = 'waste_reduction',
  WaterSaving = 'water_saving',
  ElectricitySaving = 'electricity_saving',
  TreePlanting = 'tree_planting',
  CleanCampaign = 'clean_campaign',
}

/**
 * Green Islam Environmental Action (PRD §3.10)
 * - Uses server-assigned timestamp (never client clock)
 * - Stores evidenceHash (SHA-256) to detect duplicate/reused proof submissions
 */
@Schema({ collection: 'environmental_actions', timestamps: true })
export class EnvironmentalAction {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: Object.values(GreenActionCategory), index: true })
  category!: GreenActionCategory;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ required: true, min: 0.1, max: 10000 })
  quantity!: number;

  @Prop({ required: true, trim: true, maxlength: 30 })
  unit!: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  evidenceNote!: string;

  @Prop({ required: true, index: true })
  evidenceHash!: string;

  @Prop({ required: true, enum: ['verified', 'flagged_duplicate_review'], default: 'verified' })
  verificationStatus!: 'verified' | 'flagged_duplicate_review';

  @Prop({ required: true, min: 0 })
  ecoPointsAwarded!: number;

  @Prop({ required: true, type: Date })
  recordedAtServer!: Date;
}

export const EnvironmentalActionSchema = SchemaFactory.createForClass(EnvironmentalAction);
EnvironmentalActionSchema.index({ userId: 1, recordedAtServer: -1 });
EnvironmentalActionSchema.index({ userId: 1, evidenceHash: 1 });
