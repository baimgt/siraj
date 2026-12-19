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

  @Prop({ type: Date, default: null })
  paidAt!: Date | null;
}

export const DonationSchema = SchemaFactory.createForClass(Donation);
DonationSchema.index({ paymentReference: 1 }, { unique: true, name: 'uniq_donations_paymentRef' });
DonationSchema.index({ userId: 1, createdAt: -1 });
