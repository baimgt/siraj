import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PaymentEventDocument = HydratedDocument<PaymentEvent>;

/**
 * Payment Webhook Event Log with Anti-Replay Unique Index (PRD §3.8 & §8.15)
 */
@Schema({ collection: 'payment_events', timestamps: true })
export class PaymentEvent {
  @Prop({ required: true, unique: true })
  providerEventId!: string;

  @Prop({ required: true, index: true })
  paymentReference!: string;

  @Prop({ required: true })
  eventStatus!: string;

  @Prop({ required: true })
  verifiedAmountIdr!: number;

  @Prop({ required: true })
  signatureHash!: string;

  @Prop({ required: true, type: Date })
  processedAt!: Date;
}

export const PaymentEventSchema = SchemaFactory.createForClass(PaymentEvent);
PaymentEventSchema.index({ providerEventId: 1 }, { unique: true, name: 'uniq_payment_event_id' });
