import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CampaignDocument = HydratedDocument<Campaign>;

@Schema({ collection: 'campaigns', timestamps: true })
export class Campaign {
  @Prop({ required: true, unique: true, trim: true })
  slug!: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ required: true, enum: ['air_bersih', 'pendidikan', 'kemanusiaan', 'kesehatan', 'lingkungan'] })
  category!: 'air_bersih' | 'pendidikan' | 'kemanusiaan' | 'kesehatan' | 'lingkungan';

  @Prop({ required: true })
  summary!: string;

  @Prop({ type: String, default: '' })
  story?: string;

  @Prop({ type: String, default: 'Indonesia' })
  location?: string;

  @Prop({ type: Boolean, default: true })
  partnerVerified?: boolean;

  @Prop({ type: String, default: 'Program Berkelanjutan' })
  deadlineLabel?: string;

  @Prop({
    type: [{ amountIdr: Number, label: String }],
    default: [],
  })
  impactExamples?: Array<{ amountIdr: number; label: string }>;

  @Prop({
    type: [{ label: String, percentage: Number, description: String }],
    default: [],
  })
  fundAllocation?: Array<{ label: string; percentage: number; description: string }>;

  @Prop({ type: [String], default: [] })
  highlights?: string[];

  @Prop({ required: true })
  beneficiaryInfo!: string;

  @Prop({ required: true })
  partnerOrganization!: string;

  @Prop({ required: true, min: 100000 })
  targetAmountIdr!: number;

  @Prop({ required: true, default: 0, min: 0 })
  collectedAmountIdr!: number;

  @Prop({ required: true, default: 0, min: 0 })
  disbursedAmountIdr!: number;

  @Prop({ required: true, default: 0, min: 0 })
  donorsCount!: number;

  @Prop({ required: true, enum: ['active', 'completed', 'paused'], default: 'active' })
  status!: 'active' | 'completed' | 'paused';

  @Prop({ type: [String], default: [] })
  disbursementReports!: string[];
}

export const CampaignSchema = SchemaFactory.createForClass(Campaign);
CampaignSchema.index({ slug: 1 }, { unique: true, name: 'uniq_campaigns_slug' });
