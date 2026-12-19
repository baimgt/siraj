import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type IdempotencyRecordDocument = HydratedDocument<IdempotencyRecord>;

@Schema({ collection: 'idempotency_records', timestamps: true })
export class IdempotencyRecord {
  @Prop({ required: true, trim: true, maxlength: 128 })
  key!: string;

  @Prop({ required: true, trim: true })
  actorScope!: string;

  @Prop({ required: true, uppercase: true })
  method!: string;

  @Prop({ required: true })
  path!: string;

  @Prop({ required: true })
  requestHash!: string;

  @Prop({ required: true, enum: ['processing', 'completed'], default: 'processing' })
  state!: 'processing' | 'completed';

  @Prop({ type: Number })
  responseStatus?: number;

  @Prop({ type: Object })
  responseBody?: Record<string, unknown>;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;
}

export const IdempotencyRecordSchema = SchemaFactory.createForClass(IdempotencyRecord);

IdempotencyRecordSchema.index(
  { key: 1, actorScope: 1, method: 1, path: 1 },
  { unique: true, name: 'uniq_idempotency_scope' },
);
IdempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
