import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FinanceGoalDocument = HydratedDocument<FinanceGoal>;

@Schema({ collection: 'finance_goals', timestamps: true })
export class FinanceGoal {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title!: string;

  @Prop({ required: true, min: 10000 })
  targetAmountIdr!: number;

  @Prop({ required: true, default: 0, min: 0 })
  savedAmountIdr!: number;

  @Prop({ required: true, min: 1, max: 360 })
  targetMonths!: number;

  @Prop({ required: true })
  recommendedMonthlyIdr!: number;
}

export const FinanceGoalSchema = SchemaFactory.createForClass(FinanceGoal);

export type FamilyReminderDocument = HydratedDocument<FamilyReminder>;

@Schema({ collection: 'family_reminders', timestamps: true })
export class FamilyReminder {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ required: true, enum: ['ibadah_keluarga', 'pendidikan_anak', 'komunikasi', 'tanggung_jawab'] })
  category!: 'ibadah_keluarga' | 'pendidikan_anak' | 'komunikasi' | 'tanggung_jawab';

  @Prop({ required: true, trim: true, maxlength: 80 })
  assignedTo!: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  scheduleLabel!: string;

  @Prop({ default: false })
  completed!: boolean;
}

export const FamilyReminderSchema = SchemaFactory.createForClass(FamilyReminder);
FamilyReminderSchema.index({ userId: 1, createdAt: -1 });
