import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SystemConfigDocument = HydratedDocument<SystemConfig>;

@Schema({ collection: 'system_configs', timestamps: true })
export class SystemConfig {
  @Prop({ required: true, unique: true, trim: true })
  key!: string;

  @Prop({ required: true, type: Object })
  value!: Record<string, unknown>;

  @Prop({ required: true, default: 1, min: 1 })
  version!: number;

  @Prop({ required: true })
  updatedBy!: string;

  @Prop({ type: String, default: null })
  approvedBy!: string | null;

  @Prop({ type: String, default: null })
  sourceReference!: string | null;
}

export const SystemConfigSchema = SchemaFactory.createForClass(SystemConfig);
SystemConfigSchema.index({ key: 1 }, { unique: true, name: 'uniq_system_configs_key' });
