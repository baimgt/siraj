import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type OAuthStateDocument = HydratedDocument<OAuthState>;

@Schema({ collection: 'oauth_states', timestamps: true })
export class OAuthState {
  @Prop({ required: true, unique: true, index: true })
  tokenHash!: string;

  @Prop({ required: true, enum: ['state', 'ticket'], index: true })
  kind!: 'state' | 'ticket';

  @Prop({ required: true, enum: ['google'], default: 'google' })
  provider!: 'google';

  @Prop({ type: String, default: null })
  redirectUri!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  userId!: Types.ObjectId | null;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  consumedAt!: Date | null;
}

export const OAuthStateSchema = SchemaFactory.createForClass(OAuthState);
OAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
