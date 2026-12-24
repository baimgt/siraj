import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DonationDocument = HydratedDocument<Donation>;

/**
 * Donation Record (PRD §3.8 & §8.15)
 * Explicitly separates paymentStatus (gateway-verified) from disbursementStatus (partner payout).
 */
@Schema({ collection: 'donations', timestamps: true })
export class Donation {
  @Prop({ required: true, unique: true })
  paymentReference!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Campaign', required: true, index: true })
  campaignId!: Types.ObjectId;

  @Prop({ required: true })
  campaignTitle!: string;

  @Prop({ required: true, min: 1000 })
  amountIdr!: number;

  @Prop({ type: Number, default: null, min: 1000 })
  baseAmountIdr!: number | null;

  @Prop({ type: Number, default: 0, min: 0, max: 999 })
  uniqueCode!: number;

  @Prop({
    required: true,
    enum: ['webhook', 'shopeepay_gateway', 'qris_static'],
    default: 'webhook',
  })
  paymentProvider!: 'webhook' | 'shopeepay_gateway' | 'qris_static';

  @Prop({ type: String, default: null })
  qrisUrl!: string | null;

  @Prop({ type: String, default: null })
  qrisPayload?: string | null;

  @Prop({ type: Date, default: null })
  paymentExpiresAt!: Date | null;

  @Prop({ type: Number, default: null })
  paymentStartUnix!: number | null;

  /**
   * Partial unique lock key (stringified `amountIdr`) held ONLY while a `shopeepay_gateway`
   * donation is `pending`, preventing two concurrent donors from receiving the exact same
   * payable amount even across multiple backend instances.
   */
  @Prop({ type: String, default: null })
  activeAmountLock!: string | null;

  @Prop({ required: true, default: 'IDR' })
  currency!: string;

  @Prop({ default: false })
  isRecurring!: boolean;

  @Prop({ default: false })
  isAnonymous!: boolean;

  @Prop({ type: String, default: null, maxlength: 240 })
  doaMessage!: string | null;

  @Prop({
    required: true,
    enum: ['pending', 'verified_paid', 'failed', 'expired'],
    default: 'pending',
    index: true,
  })
  paymentStatus!: 'pending' | 'verified_paid' | 'failed' | 'expired';

  @Prop({
    required: true,
    enum: ['awaiting_payment', 'awaiting_disbursement', 'in_progress', 'disbursed'],
    default: 'awaiting_payment',
  })
  disbursementStatus!: 'awaiting_payment' | 'awaiting_disbursement' | 'in_progress' | 'disbursed';

  @Prop({ type: String, default: null })
  providerTransactionId!: string | null;

  @Prop({ type: String, default: null })
  providerIssuer!: string | null;

  @Prop({ type: Date, default: null })
  paidAt!: Date | null;
}

export const DonationSchema = SchemaFactory.createForClass(Donation);
DonationSchema.index({ paymentReference: 1 }, { unique: true, name: 'uniq_donations_paymentRef' });
DonationSchema.index({ userId: 1, createdAt: -1 });
DonationSchema.index(
  { activeAmountLock: 1 },
  {
    unique: true,
    name: 'uniq_donations_active_amount_lock',
    partialFilterExpression: { activeAmountLock: { $type: 'string' } },
  },
);
