import * as crypto from 'crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Transaction,
  TransactionDocument,
  TransactionType,
} from './schemas/transaction.schema';
import { LedgerEntry, LedgerEntryDocument } from './schemas/ledger-entry.schema';
import {
  CreateTransactionDto,
  ReverseTransactionDto,
  UpdateTransactionMetadataDto,
} from './dto/accounting.dto';
import { AuditService } from '../audit/audit.service';
import { assertOwnership } from '../../common/utils/ownership.util';

export function computeSignedLedgerDelta(
  type: TransactionType,
  amount: number,
): { direction: 'credit' | 'debit'; signedAmount: number } {
  const inflows = new Set<TransactionType>([
    TransactionType.Income,
    TransactionType.Debt,
    TransactionType.ReceivablePayment,
  ]);
  if (inflows.has(type)) {
    return { direction: 'credit', signedAmount: Math.abs(amount) };
  }
  return { direction: 'debit', signedAmount: -Math.abs(amount) };
}

@Injectable()
export class AccountingService {
  constructor(
    @InjectModel(Transaction.name)
    private readonly txModel: Model<TransactionDocument>,
    @InjectModel(LedgerEntry.name)
    private readonly ledgerModel: Model<LedgerEntryDocument>,
    private readonly auditService: AuditService,
  ) {}

  async createTransaction(
    userId: string,
    userRole: string,
    dto: CreateTransactionDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const referenceCode = `TX-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const tx = await this.txModel.create({
      userId: new Types.ObjectId(userId),
      referenceCode,
      type: dto.type,
      category: dto.category.trim(),
      amount: dto.amount,
      currency: 'IDR',
      description: dto.description.trim(),
      date: dto.date ? new Date(dto.date) : new Date(),
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      status: 'posted',
    });

    const { direction, signedAmount } = computeSignedLedgerDelta(dto.type, dto.amount);

    await this.ledgerModel.create({
      userId: new Types.ObjectId(userId),
      transactionId: tx._id,
      entryType: 'original',
      direction,
      signedAmount,
      category: tx.category,
      transactionType: tx.type,
      postedAt: new Date(),
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'ACCOUNTING_TX_POSTED',
      module: 'smart-accounting',
      resourceType: 'Transaction',
      resourceId: tx._id.toString(),
      after: {
        referenceCode: tx.referenceCode,
        type: tx.type,
        amount: tx.amount,
        category: tx.category,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    const summary = await this.computeLedgerSummary(userId);
    return {
      transaction: this.serializeTx(tx),
      balanceIdr: summary.balanceIdr,
    };
  }

  async listTransactions(
    userId: string,
    params: { type?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(50, Math.max(1, Number(params.limit || 25)));
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
    if (params.type && params.type !== 'all') {
      filter.type = params.type;
    }

    const [items, total, summary] = await Promise.all([
      this.txModel
        .find(filter)
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.txModel.countDocuments(filter).exec(),
      this.computeLedgerSummary(userId),
    ]);

    return {
      summary,
      items: items.map((t) => this.serializeTx(t)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async updateMetadata(
    userId: string,
    userRole: string,
    txId: string,
    dto: UpdateTransactionMetadataDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(txId)) {
      throw new NotFoundException('Transaksi tidak ditemukan.');
    }
    const tx = await this.txModel.findById(txId).exec();
    if (!tx) throw new NotFoundException('Transaksi tidak ditemukan.');
    assertOwnership(tx.userId, userId, 'transaksi');

    if (tx.status === 'reversed') {
      throw new BadRequestException('Transaksi yang sudah dibatalkan (reversed) tidak dapat diubah.');
    }

    const before = { category: tx.category, description: tx.description, dueDate: tx.dueDate };
    if (dto.category !== undefined) tx.category = dto.category.trim();
    if (dto.description !== undefined) tx.description = dto.description.trim();
    if (dto.dueDate !== undefined) tx.dueDate = new Date(dto.dueDate);
    await tx.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'ACCOUNTING_TX_METADATA_UPDATED',
      module: 'smart-accounting',
      resourceType: 'Transaction',
      resourceId: tx._id.toString(),
      before,
      after: { category: tx.category, description: tx.description, dueDate: tx.dueDate },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return this.serializeTx(tx);
  }

  /**
   * Reversal Correction (PRD §3.3 & §8.6):
   * Never deletes a posted transaction; appends an offsetting reversal ledger entry.
   */
  async reverseTransaction(
    userId: string,
    userRole: string,
    txId: string,
    dto: ReverseTransactionDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(txId)) {
      throw new NotFoundException('Transaksi tidak ditemukan.');
    }
    const tx = await this.txModel.findById(txId).exec();
    if (!tx) throw new NotFoundException('Transaksi tidak ditemukan.');
    assertOwnership(tx.userId, userId, 'transaksi');

    if (tx.status === 'reversed') {
      throw new ConflictException('Transaksi ini sudah pernah di-reversal sebelumnya.');
    }

    const { direction, signedAmount } = computeSignedLedgerDelta(tx.type, tx.amount);
    const reverseDirection = direction === 'credit' ? 'debit' : 'credit';

    const reversalEntry = await this.ledgerModel.create({
      userId: new Types.ObjectId(userId),
      transactionId: tx._id,
      originalTransactionId: tx._id,
      entryType: 'reversal',
      direction: reverseDirection,
      signedAmount: -signedAmount,
      category: tx.category,
      transactionType: tx.type,
      reason: dto.reason.trim(),
      postedAt: new Date(),
    });

    tx.status = 'reversed';
    tx.reversalReason = dto.reason.trim();
    await tx.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'ACCOUNTING_TX_REVERSED',
      module: 'smart-accounting',
      resourceType: 'Transaction',
      resourceId: tx._id.toString(),
      before: { status: 'posted', amount: tx.amount },
      after: { status: 'reversed', reversalLedgerId: reversalEntry._id.toString() },
      reason: dto.reason.trim(),
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    const summary = await this.computeLedgerSummary(userId);
    return {
      reversedTransaction: this.serializeTx(tx),
      reversalLedgerId: reversalEntry._id.toString(),
      balanceIdr: summary.balanceIdr,
    };
  }

  async getReport(userId: string, period: 'daily' | 'weekly' | 'monthly' | 'all' = 'monthly') {
    const now = new Date();
    let since: Date | null = null;
    if (period === 'daily') since = new Date(now.getTime() - 24 * 3600 * 1000);
    else if (period === 'weekly') since = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    else if (period === 'monthly') since = new Date(now.getTime() - 30 * 24 * 3600 * 1000);

    const summary = await this.computeLedgerSummary(userId, since);

    // Consistency verification: compare active posted transactions vs ledger balance
    const activeTxs = await this.txModel
      .find({ userId: new Types.ObjectId(userId), status: 'posted' })
      .lean()
      .exec();
    const expectedFromActive = activeTxs.reduce(
      (acc, t) => acc + computeSignedLedgerDelta(t.type, t.amount).signedAmount,
      0,
    );
    const fullLedger = await this.computeLedgerSummary(userId);
    const ledgerConsistent = expectedFromActive === fullLedger.balanceIdr;

    return {
      period,
      ...summary,
      allTimeBalanceIdr: fullLedger.balanceIdr,
      integrityCheck: {
        ledgerConsistent,
        sourceOfTruth: 'ledger_entries',
        verifiedAt: now.toISOString(),
      },
    };
  }

  async computeLedgerSummary(userId: string, since?: Date | null) {
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
    if (since) filter.postedAt = { $gte: since };

    const entries = await this.ledgerModel.find(filter).lean().exec();

    let balanceIdr = 0;
    let totalIncomeIdr = 0;
    let totalExpenseIdr = 0;
    let outstandingDebtIdr = 0;
    let outstandingReceivableIdr = 0;
    const categoryTotals: Record<string, number> = {};

    for (const e of entries) {
      balanceIdr += e.signedAmount;
      if (e.transactionType === TransactionType.Income) totalIncomeIdr += e.signedAmount;
      if (e.transactionType === TransactionType.Expense) totalExpenseIdr += -e.signedAmount;
      if (e.transactionType === TransactionType.Debt) outstandingDebtIdr += e.signedAmount;
      if (e.transactionType === TransactionType.DebtPayment) outstandingDebtIdr += e.signedAmount;
      if (e.transactionType === TransactionType.Receivable)
        outstandingReceivableIdr += -e.signedAmount;
      if (e.transactionType === TransactionType.ReceivablePayment)
        outstandingReceivableIdr += -e.signedAmount;

      if (e.transactionType === TransactionType.Expense) {
        categoryTotals[e.category] = (categoryTotals[e.category] || 0) + -e.signedAmount;
      }
    }

    return {
      balanceIdr,
      totalIncomeIdr,
      totalExpenseIdr,
      outstandingDebtIdr: Math.max(0, outstandingDebtIdr),
      outstandingReceivableIdr: Math.max(0, outstandingReceivableIdr),
      ledgerEntriesCount: entries.length,
      expenseByCategory: Object.entries(categoryTotals)
        .filter(([, v]) => v > 0)
        .map(([category, amountIdr]) => ({ category, amountIdr }))
        .sort((a, b) => b.amountIdr - a.amountIdr),
    };
  }

  private serializeTx(tx: Transaction & { _id: Types.ObjectId; createdAt?: Date }) {
    return {
      id: tx._id.toString(),
      referenceCode: tx.referenceCode,
      type: tx.type,
      category: tx.category,
      amount: tx.amount,
      currency: tx.currency,
      description: tx.description,
      date: tx.date,
      dueDate: tx.dueDate,
      status: tx.status,
      reversalReason: tx.reversalReason,
      createdAt: tx.createdAt,
    };
  }
}
