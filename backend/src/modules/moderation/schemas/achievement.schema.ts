import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AchievementDocument = HydratedDocument<Achievement>;

/**
 * Server-Issued Badges & Education Certificates (PRD §3.9)
 * Note: Gamification measures educational literacy participation, NEVER religious faith.
 */
@Schema({ collection: 'achievements', timestamps: true })
export class Achievement {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  badgeCode!: string;

  @Prop({ required: true })
  title!: string;

  @Prop({ required: true })
  module!: string;

  @Prop({ required: true })
  certificateSerial!: string;

  @Prop({ required: true, type: Date })
  issuedAt!: Date;
}

export const AchievementSchema = SchemaFactory.createForClass(Achievement);
AchievementSchema.index({ userId: 1, badgeCode: 1 }, { unique: true, name: 'uniq_user_badge' });
