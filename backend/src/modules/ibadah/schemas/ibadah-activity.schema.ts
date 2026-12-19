import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type IbadahActivityDocument = HydratedDocument<IbadahActivity>;

@Schema({ collection: 'ibadah_activities', timestamps: true })
export class IbadahActivity {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /**
   * Server-assigned date key YYYY-MM-DD (prevents backdating manipulation)
   */
  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  dateKey!: string;

  @Prop({ default: false })
  subuh!: boolean;

  @Prop({ default: false })
  dzuhur!: boolean;

  @Prop({ default: false })
  ashar!: boolean;

  @Prop({ default: false })
  maghrib!: boolean;

  @Prop({ default: false })
  isya!: boolean;

  @Prop({ default: false })
  tilawah!: boolean;

  @Prop({ default: false })
  dzikirPagiPetang!: boolean;

  @Prop({ default: false })
  sedekahHarian!: boolean;

  @Prop({ default: false })
  puasaSunah!: boolean;

  @Prop({ default: 0, min: 0, max: 100 })
  completionPercent!: number;
}

export const IbadahActivitySchema = SchemaFactory.createForClass(IbadahActivity);
IbadahActivitySchema.index({ userId: 1, dateKey: 1 }, { unique: true, name: 'uniq_ibadah_user_day' });
