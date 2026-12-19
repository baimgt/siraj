import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Role } from '../../../common/constants/roles.enum';

export type RoleRecordDocument = HydratedDocument<RoleRecord>;

@Schema({ collection: 'roles', timestamps: true })
export class RoleRecord {
  @Prop({ required: true, unique: true, enum: Object.values(Role) })
  code!: Role;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  description!: string;

  @Prop({ type: [String], default: [] })
  permissions!: string[];

  @Prop({ default: false })
  requiresMfa!: boolean;
}

export const RoleRecordSchema = SchemaFactory.createForClass(RoleRecord);
RoleRecordSchema.index({ code: 1 }, { unique: true, name: 'uniq_roles_code' });
