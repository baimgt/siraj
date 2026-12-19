import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AdminApprovalDocument = HydratedDocument<AdminApproval>;

export enum ApprovalActionType {
  UpdateCalculationConfig = 'UPDATE_CALCULATION_CONFIG',
  ManualPaymentOverride = 'MANUAL_PAYMENT_OVERRIDE',
  SecurityConfigChange = 'SECURITY_CONFIG_CHANGE',
  RestrictRiskyOperations = 'RESTRICT_RISKY_OPERATIONS',
}

/**
 * Dual-Approval (Maker-Checker) Queue for Critical Admin Actions (PRD §8.14 & §9.1)
 * Prohibits unilateral changes to nisab references, payment status, or security configs.
 */
@Schema({ collection: 'admin_approvals', timestamps: true })
export class AdminApproval {
  @Prop({ required: true, enum: Object.values(ApprovalActionType), index: true })
  actionType!: ApprovalActionType;

  @Prop({ required: true, trim: true, maxlength: 140 })
  targetResource!: string;

  @Prop({ required: true, type: Object })
  proposedPayload!: Record<string, unknown>;

  @Prop({ required: true, trim: true, maxlength: 500 })
  reason!: string;

  @Prop({ required: true, index: true })
  proposedBy!: string;

  @Prop({ required: true })
  proposedByEmail!: string;

  @Prop({
    required: true,
    enum: ['pending', 'approved', 'rejected', 'expired'],
    default: 'pending',
    index: true,
  })
  status!: 'pending' | 'approved' | 'rejected' | 'expired';

  @Prop({ type: String, default: null })
  decidedBy!: string | null;

  @Prop({ type: String, default: null })
  decidedByEmail!: string | null;

  @Prop({ type: String, default: null, maxlength: 500 })
  decisionNote!: string | null;

  @Prop({ type: Date, default: null })
  decidedAt!: Date | null;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;
}

export const AdminApprovalSchema = SchemaFactory.createForClass(AdminApproval);
AdminApprovalSchema.index({ status: 1, createdAt: -1 });
