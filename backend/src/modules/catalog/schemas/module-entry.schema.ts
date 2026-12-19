import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ModuleCategory } from '../../../common/constants/modules.catalog';

export type ModuleEntryDocument = HydratedDocument<ModuleEntry>;

@Schema({ collection: 'modules', timestamps: true })
export class ModuleEntry {
  @Prop({ required: true, unique: true, trim: true })
  slug!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true })
  shortTitle!: string;

  @Prop({ required: true, enum: ['core', 'additional'], index: true })
  tier!: 'core' | 'additional';

  @Prop({ required: true, enum: Object.values(ModuleCategory), index: true })
  category!: ModuleCategory;

  @Prop({ required: true })
  integrationFocus!: string;

  @Prop({ required: true })
  summary!: string;

  @Prop({ type: [String], default: [] })
  features!: string[];

  @Prop({ type: [String], default: [] })
  securityControls!: string[];

  @Prop({ required: true })
  icon!: string;

  @Prop({ required: true, min: 1, max: 5 })
  phase!: number;

  @Prop({ required: true, enum: ['active', 'foundation_ready', 'planned'] })
  status!: 'active' | 'foundation_ready' | 'planned';

  @Prop({ default: false })
  requiresAuth!: boolean;

  @Prop({ default: true })
  isEnabled!: boolean;

  @Prop({ required: true, default: 0 })
  sortOrder!: number;
}

export const ModuleEntrySchema = SchemaFactory.createForClass(ModuleEntry);
ModuleEntrySchema.index({ slug: 1 }, { unique: true, name: 'uniq_modules_slug' });
ModuleEntrySchema.index({ category: 1, sortOrder: 1 });
