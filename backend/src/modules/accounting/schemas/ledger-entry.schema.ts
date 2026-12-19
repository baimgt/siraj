import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type LedgerEntryDocument = HydratedDocument<LedgerEntry>;

/**
 * Append-Only Ledger Entries (PRD §3.3 & §8.6)
 * Single source of truth for user cash balance, income, expense, debt, and receivables.
 */
@Schema({ collection: 'ledger_entries', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class LedgerEntry {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Transaction', required: true, index: true })
  transactionId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Transaction', default: null })
  originalTransactionId!: Types.ObjectId | null;

  @Prop({ required: true, enum: ['original', 'reversal'] })
  entryType!: 'original' | 'reversal';

  @Prop({ required: true, enum: ['credit', 'debit'] })
  direction!: 'credit' | 'debit';

  /**
   * Signed cash delta (+ for inflows, - for outflows).
   */
  @Prop({ required: true })
  signedAmount!: number;

  @Prop({ required: true })
  category!: string;

  @Prop({ required: true })
  transactionType!: string;

  @Prop({ type: String, default: null })
  reason!: string | null;

  @Prop({ required: true, type: Date, default: () => new Date() })
  postedAt!: Date;
}

export const LedgerEntrySchema = SchemaFactory.createForClass(LedgerEntry);
LedgerEntrySchema.index({ userId: 1, postedAt: -1 });

// Immutability guard: ledger entries cannot be mutated or deleted via application code
const LEDGER_IMMUTABLE_ERR = new Error(
  'LEDGER_IMMUTABLE: Ledger entries are append-only; use reversal entries for corrections.',
);
for (const op of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const) {
  LedgerEntrySchema.pre(op, function () {
    throw LEDGER_IMMUTABLE_ERR;
  });
}
