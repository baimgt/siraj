import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type HalalProductDocument = HydratedDocument<HalalProduct>;

/**
 * Halal Product Registry (PRD §4.3)
 * Status MUST originate from official certification registries (BPJPH / MUI) — NEVER AI claims.
 */
@Schema({ collection: 'halal_products', timestamps: true })
export class HalalProduct {
  @Prop({ required: true, unique: true, trim: true })
  certificateNumber!: string;

  @Prop({ required: true, trim: true })
  productName!: string;

  @Prop({ required: true, trim: true })
  producer!: string;

  @Prop({ required: true })
  category!: string;

  @Prop({ required: true, enum: ['certified', 'expired', 'under_review'] })
  certificationStatus!: 'certified' | 'expired' | 'under_review';

  @Prop({ required: true })
  issuingAuthority!: string;

  @Prop({ required: true, type: Date })
  validUntil!: Date;

  @Prop({ type: [String], default: [] })
  ingredients!: string[];
}

export const HalalProductSchema = SchemaFactory.createForClass(HalalProduct);
HalalProductSchema.index({ certificateNumber: 1 }, { unique: true });

export type HalalReportDocument = HydratedDocument<HalalReport>;

@Schema({ collection: 'halal_reports', timestamps: true })
export class HalalReport {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 140 })
  productName!: string;

  @Prop({ type: String, default: null, maxlength: 80 })
  claimedCertificateNumber!: string | null;

  @Prop({ required: true, maxlength: 600 })
  notes!: string;

  @Prop({ required: true, enum: ['queued_for_authority_check', 'verified', 'rejected'], default: 'queued_for_authority_check' })
  reviewStatus!: 'queued_for_authority_check' | 'verified' | 'rejected';
}

export const HalalReportSchema = SchemaFactory.createForClass(HalalReport);

export type WakafProjectDocument = HydratedDocument<WakafProject>;

@Schema({ collection: 'wakaf_projects', timestamps: true })
export class WakafProject {
  @Prop({ required: true, unique: true })
  slug!: string;

  @Prop({ required: true })
  title!: string;

  @Prop({ required: true })
  wakafType!: 'wakaf_uang' | 'wakaf_produktif' | 'wakaf_pendidikan' | 'wakaf_kesehatan';

  @Prop({ required: true })
  nazhirName!: string;

  @Prop({ required: true })
  bwiRegistrationNumber!: string;

  @Prop({ required: true })
  summary!: string;

  @Prop({ type: String, default: '' })
  story?: string;

  @Prop({ type: String, default: 'Indonesia' })
  location?: string;

  @Prop({ type: String, default: 'Wakaf Uang / Mu’abbad (Abadi)' })
  akadType?: string;

  @Prop({ type: String, default: '' })
  beneficiaryInfo?: string;

  @Prop({ type: String, default: '' })
  expectedImpact?: string;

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

  @Prop({ required: true, min: 100000 })
  targetAmountIdr!: number;

  @Prop({ required: true, default: 0, min: 0 })
  collectedAmountIdr!: number;

  @Prop({ type: [String], default: [] })
  progressUpdates!: string[];
}

export const WakafProjectSchema = SchemaFactory.createForClass(WakafProject);

export type WakafContributionDocument = HydratedDocument<WakafContribution>;

@Schema({ collection: 'wakaf_contributions', timestamps: true })
export class WakafContribution {
  @Prop({ required: true, unique: true })
  wakafReference!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  projectSlug!: string;

  @Prop({ required: true })
  projectTitle!: string;

  @Prop({ required: true, min: 10000 })
  amountIdr!: number;

  @Prop({ type: Number, default: null, min: 10000 })
  baseAmountIdr?: number | null;

  @Prop({ type: Number, default: 0, min: 0, max: 999 })
  uniqueCode?: number;

  @Prop({
    type: String,
    enum: ['webhook', 'shopeepay_gateway', 'qris_static'],
    default: 'webhook',
  })
  paymentProvider?: 'webhook' | 'shopeepay_gateway' | 'qris_static';

  @Prop({ type: String, default: null })
  qrisUrl?: string | null;

  @Prop({ type: String, default: null })
  qrisPayload?: string | null;

  @Prop({ type: Date, default: null })
  paymentExpiresAt?: Date | null;

  @Prop({ type: Number, default: null })
  paymentStartUnix?: number | null;

  @Prop({ type: String, default: null })
  activeAmountLock?: string | null;

  @Prop({ type: String, default: null })
  providerTransactionId?: string | null;

  @Prop({ type: String, default: null })
  providerIssuer?: string | null;

  @Prop({ type: Date, default: null })
  paidAt?: Date | null;

  @Prop({ type: Boolean, default: false })
  isAnonymous?: boolean;

  @Prop({ type: String, default: null, maxlength: 240 })
  wakifDoa?: string | null;

  @Prop({ required: true, enum: ['pending', 'verified_paid', 'failed', 'expired'], default: 'pending' })
  paymentStatus!: 'pending' | 'verified_paid' | 'failed' | 'expired';

  @Prop({ required: true })
  certificateEligible!: boolean;
}

export const WakafContributionSchema = SchemaFactory.createForClass(WakafContribution);
WakafContributionSchema.index(
  { activeAmountLock: 1 },
  {
    unique: true,
    name: 'uniq_wakaf_active_amount_lock',
    partialFilterExpression: { activeAmountLock: { $type: 'string' } },
  },
);
