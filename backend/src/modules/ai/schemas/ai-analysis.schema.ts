import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AiAnalysisDocument = HydratedDocument<AiAnalysis>;

@Schema({ collection: 'ai_analyses', timestamps: true })
export class AiAnalysis {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: ['tabayyun', 'digital_akhlak', 'assistant_chat'], index: true })
  tool!: 'tabayyun' | 'digital_akhlak' | 'assistant_chat';

  @Prop({ required: true, maxlength: 400 })
  inputPreview!: string;

  @Prop({ required: true, type: Object })
  result!: Record<string, unknown>;

  @Prop({ default: false })
  promptInjectionDetected!: boolean;

  @Prop({ required: true })
  engineVersion!: string;
}

export const AiAnalysisSchema = SchemaFactory.createForClass(AiAnalysis);
AiAnalysisSchema.index({ userId: 1, tool: 1, createdAt: -1 });
