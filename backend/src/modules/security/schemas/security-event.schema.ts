import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SecurityEventDocument = HydratedDocument<SecurityEvent>;

export enum SecuritySeverity {
  Informational = 'informational',
  Low = 'low',
  Medium = 'medium',
  High = 'high',
  Critical = 'critical',
}

@Schema({ collection: 'security_events', timestamps: true })
export class SecurityEvent {
  @Prop({ required: true, enum: Object.values(SecuritySeverity), index: true })
  severity!: SecuritySeverity;

  @Prop({ required: true, index: true })
  eventType!: string;

  @Prop({ type: String, default: null, index: true })
  userId!: string | null;

  @Prop({ required: true })
  summary!: string;

  @Prop({ type: Object, default: null })
  details!: Record<string, unknown> | null;

  @Prop({ type: String, default: null })
  ipAddress!: string | null;

  @Prop({ type: String, default: null })
  userAgent!: string | null;

  @Prop({ required: true, index: true })
  correlationId!: string;

  @Prop({ required: true, enum: ['open', 'investigating', 'resolved'], default: 'open' })
  status!: 'open' | 'investigating' | 'resolved';

  @Prop({ required: true, type: Date, default: () => new Date(), index: true })
  serverTimestamp!: Date;
}

export const SecurityEventSchema = SchemaFactory.createForClass(SecurityEvent);
SecurityEventSchema.index({ severity: 1, status: 1, serverTimestamp: -1 });
