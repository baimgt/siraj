import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type IntegrityCheckDocument = HydratedDocument<IntegrityCheck>;

/**
 * Persisted Scheduled & On-Demand Continuous Integrity Check Run (PRD §8.10)
 */
@Schema({ collection: 'integrity_checks', timestamps: true })
export class IntegrityCheck {
  @Prop({ required: true, enum: ['scheduled', 'manual'], index: true })
  triggerType!: 'scheduled' | 'manual';

  @Prop({ required: true })
  triggeredBy!: string;

  @Prop({ required: true, enum: ['healthy', 'warnings', 'critical_discrepancy'], index: true })
  overallStatus!: 'healthy' | 'warnings' | 'critical_discrepancy';

  @Prop({ required: true, type: Object })
  auditChainCheck!: {
    valid: boolean;
    checkedCount: number;
    brokenAtSequence?: number;
    reason?: string;
  };

  @Prop({ required: true, type: Object })
  ledgerReconciliation!: {
    consistent: boolean;
    checkedUsers: number;
    discrepanciesCount: number;
    details: Array<{ userId: string; expectedBalance: number; ledgerBalance: number }>;
  };

  @Prop({ required: true, type: Object })
  paymentReconciliation!: {
    consistent: boolean;
    checkedPaidDonations: number;
    orphanPaidDonations: number;
    campaignMismatchCount: number;
  };

  @Prop({ required: true, type: Date, index: true })
  checkedAt!: Date;
}

export const IntegrityCheckSchema = SchemaFactory.createForClass(IntegrityCheck);
IntegrityCheckSchema.index({ checkedAt: -1 });
