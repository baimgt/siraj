import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OtpRecordDocument = HydratedDocument<OtpRecord>;

@Schema({ collection: 'otp_records', timestamps: true })
export class OtpRecord {
  @Prop({ required: true, lowercase: true, trim: true, index: true })
  email!: string;

  @Prop({ required: true })
  otpHash!: string;

  @Prop({
    required: true,
    enum: ['password_reset', 'email_verification', 'login_otp'],
    default: 'password_reset',
  })
  purpose!: 'password_reset' | 'email_verification' | 'login_otp';

  @Prop({ default: 0, min: 0 })
  attempts!: number;

  @Prop({ default: 5 })
  maxAttempts!: number;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  consumedAt!: Date | null;

  /**
   * Pending registration payload held ONLY until 6-digit email OTP is verified.
   * Automatically purged by MongoDB TTL index if user never verifies OTP.
   */
  @Prop({ type: String, default: null })
  pendingName!: string | null;

  @Prop({ type: String, default: null })
  pendingPasswordHash!: string | null;
}

export const OtpRecordSchema = SchemaFactory.createForClass(OtpRecord);
OtpRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
