import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type VolunteerRegistrationDocument = HydratedDocument<VolunteerRegistration>;

@Schema({ collection: 'volunteer_registrations', timestamps: true })
export class VolunteerRegistration {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  eventSlug!: string;

  @Prop({ required: true })
  eventTitle!: string;

  @Prop({ required: true })
  rolePreference!: string;

  @Prop({ required: true, unique: true })
  certificateSerial!: string;

  @Prop({ required: true, enum: ['registered', 'completed', 'cancelled'], default: 'registered' })
  status!: 'registered' | 'completed' | 'cancelled';

  @Prop({ required: true, type: Date })
  registeredAtServer!: Date;
}

export const VolunteerRegistrationSchema = SchemaFactory.createForClass(VolunteerRegistration);
VolunteerRegistrationSchema.index(
  { userId: 1, eventSlug: 1 },
  { unique: true, name: 'uniq_volunteer_user_event' },
);
