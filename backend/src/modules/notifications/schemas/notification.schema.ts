import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

export enum NotificationCategory {
  Security = 'security',
  Transaction = 'transaction',
  Ibadah = 'ibadah',
  Activity = 'activity',
  System = 'system',
}

@Schema({ collection: 'notifications', timestamps: true })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: Object.values(NotificationCategory), index: true })
  category!: NotificationCategory;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  body!: string;

  /**
   * Masked preview safe for lock screens (PRD §5.4).
   */
  @Prop({ required: true, trim: true, maxlength: 180 })
  lockScreenPreview!: string;

  @Prop({ default: false })
  isSensitive!: boolean;

  @Prop({ type: Date, default: null })
  readAt!: Date | null;

  @Prop({ type: Object, default: null })
  metadata!: Record<string, unknown> | null;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, readAt: 1 });
