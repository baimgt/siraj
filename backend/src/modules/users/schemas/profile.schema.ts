import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProfileDocument = HydratedDocument<Profile>;

@Schema({ _id: false })
export class UserPreferences {
  @Prop({ enum: ['light', 'dark', 'system'], default: 'system' })
  theme!: 'light' | 'dark' | 'system';

  @Prop({ enum: ['id', 'en'], default: 'id' })
  language!: 'id' | 'en';

  @Prop({ default: 'Kemenag RI' })
  prayerCalculationMethod!: string;

  @Prop({ default: 'Jakarta, Indonesia' })
  city!: string;

  @Prop({ default: true })
  hideSensitiveOnLockScreen!: boolean;

  @Prop({ default: true })
  prayerRemindersEnabled!: boolean;

  @Prop({ default: true })
  securityAlertsEnabled!: boolean;
}

const UserPreferencesSchema = SchemaFactory.createForClass(UserPreferences);

@Schema({ collection: 'profiles', timestamps: true })
export class Profile {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId!: Types.ObjectId;

  @Prop({ trim: true, maxlength: 100 })
  displayName!: string;

  @Prop({ type: String, default: null, trim: true, maxlength: 20 })
  phone!: string | null;

  @Prop({ type: String, default: null, trim: true, maxlength: 280 })
  bio!: string | null;

  @Prop({ type: UserPreferencesSchema, default: () => ({}) })
  preferences!: UserPreferences;

  @Prop({ type: Date, default: () => new Date() })
  privacyConsentAt!: Date;
}

export const ProfileSchema = SchemaFactory.createForClass(Profile);
ProfileSchema.index({ userId: 1 }, { unique: true, name: 'uniq_profiles_userId' });
