import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type TransactionDocument = HydratedDocument<Transaction>;

export enum TransactionType {
  Income = 'income',
  Expense = 'expense',
  Debt = 'debt',
  Receivable = 'receivable',
  DebtPayment = 'debt_payment',
  ReceivablePayment = 'receivable_payment',
}

/**
 * Smart Accounting Transaction (PRD §3.3 & §8.6)
 * Posted transactions cannot be hard-deleted; corrections use reversal ledger entries.
 */
@Schema({ collection: 'transactions', timestamps: true })
export class Transaction {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, unique: true })
  referenceCode!: string;

  @Prop({ required: true, enum: Object.values(TransactionType), index: true })
  type!: TransactionType;

  @Prop({ required: true, trim: true, maxlength: 80 })
  category!: string;

  @Prop({ required: true, min: 1 })
  amount!: number;

  @Prop({ required: true, default: 'IDR', maxlength: 10 })
  currency!: string;

  @Prop({ required: true, trim: true, maxlength: 300 })
  description!: string;

  @Prop({ required: true, type: Date, index: true })
  date!: Date;

  @Prop({ type: Date, default: null })
  dueDate!: Date | null;

  @Prop({ required: true, enum: ['posted', 'reversed'], default: 'posted', index: true })
  status!: 'posted' | 'reversed';

  @Prop({ type: Types.ObjectId, ref: 'Transaction', default: null })
  reversedByTransactionId!: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  reversalReason!: string | null;
}

export const TransactionSchema = SchemaFactory.createForClass(Transaction);
TransactionSchema.index({ userId: 1, date: -1 });
TransactionSchema.index({ referenceCode: 1 }, { unique: true, name: 'uniq_transactions_ref' });
