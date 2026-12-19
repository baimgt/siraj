import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type QuizAttemptDocument = HydratedDocument<QuizAttempt>;

@Schema({ collection: 'quiz_attempts', timestamps: true })
export class QuizAttempt {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, index: true })
  quizId!: string;

  @Prop({ type: [Number], required: true })
  submittedAnswers!: number[];

  @Prop({ required: true, min: 0, max: 100 })
  scorePercent!: number;

  @Prop({ required: true, min: 0 })
  correctCount!: number;

  @Prop({ required: true, min: 1 })
  totalQuestions!: number;

  @Prop({ required: true, min: 0 })
  pointsAwarded!: number;

  @Prop({ required: true, type: Date })
  submittedAtServer!: Date;
}

export const QuizAttemptSchema = SchemaFactory.createForClass(QuizAttempt);
QuizAttemptSchema.index({ userId: 1, quizId: 1, createdAt: -1 });
