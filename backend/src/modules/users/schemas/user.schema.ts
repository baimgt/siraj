import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Role } from '../../../common/constants/roles.enum';

export type UserDocument = HydratedDocument<User>;

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ required: true, trim: true, minlength: 2, maxlength: 100 })
  name!: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
  })
  email!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({
    required: true,
    enum: Object.values(Role),
    default: Role.User,
    index: true,
  })
  role!: Role;

  @Prop({ type: String, default: null })
  profileImage!: string | null;

  @Prop({ type: String, default: null, index: true })
  googleId!: string | null;

  @Prop({ type: String, enum: ['local', 'google', 'hybrid'], default: 'local' })
  authProvider!: 'local' | 'google' | 'hybrid';

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ default: false })
  emailVerified!: boolean;

  @Prop({ default: false })
  mfaEnabled!: boolean;

  /**
   * AES-256-GCM encrypted Base32 TOTP secret (never returned in queries by default).
   */
  @Prop({ type: String, default: null, select: false })
  mfaSecretEncrypted!: string | null;

  @Prop({ default: 0, min: 0 })
  failedLoginAttempts!: number;

  @Prop({ type: Date, default: null })
  lockUntil!: Date | null;

  @Prop({ type: Date, default: null })
  lastLoginAt!: Date | null;

  @Prop({ type: String, default: null })
  lastLoginIp!: string | null;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ email: 1 }, { unique: true, name: 'uniq_users_email' });
UserSchema.index({ role: 1, isActive: 1 });
