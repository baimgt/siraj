import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type SessionDocument = HydratedDocument<Session>;

/**
 * Active Device Session with Refresh Token Rotation & Family Tracking (PRD §8.11)
 */
@Schema({ collection: 'sessions', timestamps: true })
export class Session {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, index: true })
  tokenFamilyId!: string;

  @Prop({ required: true, unique: true })
  refreshTokenHash!: string;

  @Prop({ type: String, default: null })
  previousRefreshTokenHash!: string | null;

  @Prop({ required: true, default: 'Unknown Device', maxlength: 120 })
  deviceName!: string;

  @Prop({ required: true, default: 'unknown', maxlength: 40 })
  platform!: string;

  @Prop({ type: String, default: null })
  ipAddress!: string | null;

  @Prop({ type: String, default: null })
  userAgent!: string | null;

  @Prop({ default: false })
  mfaVerified!: boolean;

  @Prop({ required: true, type: Date, default: () => new Date() })
  lastUsedAt!: Date;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;

  @Prop({ type: Date, default: null, index: true })
  revokedAt!: Date | null;

  @Prop({ type: String, default: null })
  revokedReason!: string | null;
}

export const SessionSchema = SchemaFactory.createForClass(Session);
SessionSchema.index({ userId: 1, revokedAt: 1 });
SessionSchema.index({ tokenFamilyId: 1 });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 2592000 }); // Keep expired session metadata 30 days for forensics
