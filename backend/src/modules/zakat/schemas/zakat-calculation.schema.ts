import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ZakatCalculationDocument = HydratedDocument<ZakatCalculation>;

export enum ZakatType {
  Maal = 'maal',
  Penghasilan = 'penghasilan',
  Perdagangan = 'perdagangan',
  EmasPerak = 'emas_perak',
  Pertanian = 'pertanian',
  Fitrah = 'fitrah',
}

@Schema({ collection: 'zakat_calculations', timestamps: true })
export class ZakatCalculation {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: Object.values(ZakatType), index: true })
  zakatType!: ZakatType;

  @Prop({ required: true, type: Object })
  inputSnapshot!: Record<string, unknown>;

  @Prop({ required: true })
  isObligatory!: boolean;

  @Prop({ required: true, min: 0 })
  zakatAmountIdr!: number;

  @Prop({ required: true, min: 0 })
  nisabThresholdIdr!: number;

  @Prop({ required: true })
  rateDescription!: string;

  @Prop({ required: true })
  explanation!: string;

  @Prop({ required: true })
  algorithmVersion!: string;

  @Prop({ required: true })
  referenceVersion!: string;

  @Prop({ required: true })
  referenceSource!: string;

  @Prop({ required: true, type: Date })
  referenceEffectiveDate!: Date;
}

export const ZakatCalculationSchema = SchemaFactory.createForClass(ZakatCalculation);
ZakatCalculationSchema.index({ userId: 1, createdAt: -1 });
