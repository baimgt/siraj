import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

/**
 * Append-Only Immutable Audit Log (PRD §8.9)
 * - Uses HMAC-SHA256 hash chaining (previousHash -> entryHash)
 * - Mongoose hooks block update/delete operations from the application layer
 */
@Schema({ collection: 'audit_logs', timestamps: false, versionKey: false })
export class AuditLog {
  @Prop({ required: true, unique: true })
  sequence!: number;

  @Prop({ required: true, unique: true })
  activityId!: string;

  @Prop({ required: true, index: true })
  actorId!: string;

  @Prop({ required: true })
  actorRole!: string;

  @Prop({ required: true, index: true })
  action!: string;

  @Prop({ required: true, index: true })
  module!: string;

  @Prop({ required: true })
  resourceType!: string;

  @Prop({ type: String, default: null })
  resourceId!: string | null;

  @Prop({ type: Object, default: null })
  before!: Record<string, unknown> | null;

  @Prop({ type: Object, default: null })
  after!: Record<string, unknown> | null;

  @Prop({ required: true, enum: ['success', 'failure', 'denied'] })
  status!: 'success' | 'failure' | 'denied';

  @Prop({ type: String, default: null })
  reason!: string | null;

  @Prop({ required: true, index: true })
  correlationId!: string;

  @Prop({ type: String, default: null })
  sourceIp!: string | null;

  @Prop({ type: String, default: null })
  userAgent!: string | null;

  @Prop({ required: true, type: Date, index: true })
  serverTimestamp!: Date;

  @Prop({ required: true })
  previousHash!: string;

  @Prop({ required: true, unique: true })
  entryHash!: string;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);

AuditLogSchema.index({ actorId: 1, serverTimestamp: -1 });
AuditLogSchema.index({ module: 1, serverTimestamp: -1 });

// Application-level immutability guard (supplemented by separate MongoDB Audit Service role in production)
const IMMUTABLE_ERROR = new Error(
  'AUDIT_LOG_IMMUTABLE: Audit logs are append-only and cannot be modified or deleted.',
);

const blockedOps = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const;

for (const op of blockedOps) {
  AuditLogSchema.pre(op, function () {
    throw IMMUTABLE_ERROR;
  });
}
