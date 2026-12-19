import * as crypto from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog, AuditLogDocument } from './schemas/audit-log.schema';
import { canonicalStringify, computeHmacSha256 } from '../../common/utils/crypto.util';

export const GENESIS_HASH = '0'.repeat(64);

export interface AuditEntryInput {
  actorId: string;
  actorRole: string;
  action: string;
  module: string;
  resourceType: string;
  resourceId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  status: 'success' | 'failure' | 'denied';
  reason?: string | null;
  correlationId?: string;
  sourceIp?: string | null;
  userAgent?: string | null;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSequence?: number;
  reason?: string;
  verifiedAt: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private appendQueue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditModel: Model<AuditLogDocument>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Computes deterministic HMAC-SHA256 hash chaining payload + previousHash.
   */
  computeEntryHash(
    entry: Omit<AuditLog, 'entryHash'>,
    hmacSecret = this.getHmacSecret(),
  ): string {
    const payload = canonicalStringify({
      sequence: entry.sequence,
      activityId: entry.activityId,
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      module: entry.module,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      before: entry.before,
      after: entry.after,
      status: entry.status,
      reason: entry.reason,
      correlationId: entry.correlationId,
      sourceIp: entry.sourceIp,
      userAgent: entry.userAgent,
      serverTimestamp: entry.serverTimestamp.toISOString(),
      previousHash: entry.previousHash,
    });
    return computeHmacSha256(hmacSecret, payload);
  }

  /**
   * Serialized append-only write to guarantee monotonic sequence & unbroken hash chain.
   */
  async record(input: AuditEntryInput): Promise<AuditLogDocument> {
    const task = this.appendQueue.then(() => this.appendEntry(input));
    this.appendQueue = task.catch(() => undefined);
    return task;
  }

  private async appendEntry(input: AuditEntryInput): Promise<AuditLogDocument> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const last = await this.auditModel
        .findOne()
        .sort({ sequence: -1 })
        .select({ sequence: 1, entryHash: 1 })
        .lean()
        .exec();

      const sequence = last ? last.sequence + 1 : 1;
      const previousHash = last ? last.entryHash : GENESIS_HASH;
      const serverTimestamp = new Date();
      const activityId = crypto.randomUUID();

      const unsigned: Omit<AuditLog, 'entryHash'> = {
        sequence,
        activityId,
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        module: input.module,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        before: this.redactSensitive(input.before ?? null),
        after: this.redactSensitive(input.after ?? null),
        status: input.status,
        reason: input.reason ?? null,
        correlationId: input.correlationId || crypto.randomUUID(),
        sourceIp: input.sourceIp ?? null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 250) : null,
        serverTimestamp,
        previousHash,
      };

      const entryHash = this.computeEntryHash(unsigned);
      try {
        return await this.auditModel.create({ ...unsigned, entryHash });
      } catch (err) {
        const isDuplicate = (err as { code?: number })?.code === 11000;
        if (isDuplicate && attempt < 3) {
          continue;
        }
        throw err;
      }
    }
    throw new Error('Failed to append audit log entry after retries.');
  }

  /**
   * Verifies the full HMAC-SHA256 hash chain to detect tampering, deletion, or re-ordering.
   */
  async verifyChain(limit = 5000): Promise<AuditChainVerificationResult> {
    const entries = await this.auditModel
      .find()
      .sort({ sequence: 1 })
      .limit(limit)
      .lean()
      .exec();

    const result = this.verifyEntriesInMemory(entries);
    if (!result.valid) {
      this.logger.error(
        `CRITICAL AUDIT INTEGRITY FAILURE at sequence ${result.brokenAtSequence}: ${result.reason}`,
      );
    }
    return result;
  }

  verifyEntriesInMemory(entries: AuditLog[]): AuditChainVerificationResult {
    const secret = this.getHmacSecret();
    let expectedPrevHash = GENESIS_HASH;
    let expectedSeq = 1;

    for (const entry of entries) {
      if (entry.sequence !== expectedSeq) {
        return {
          valid: false,
          checkedCount: expectedSeq - 1,
          brokenAtSequence: entry.sequence,
          reason: `Sequence gap detected (expected ${expectedSeq}, found ${entry.sequence}). Possible deletion.`,
          verifiedAt: new Date().toISOString(),
        };
      }

      if (entry.previousHash !== expectedPrevHash) {
        return {
          valid: false,
          checkedCount: expectedSeq - 1,
          brokenAtSequence: entry.sequence,
          reason: 'Previous hash link mismatch. Possible tampering or reordering.',
          verifiedAt: new Date().toISOString(),
        };
      }

      const recomputed = this.computeEntryHash(
        {
          sequence: entry.sequence,
          activityId: entry.activityId,
          actorId: entry.actorId,
          actorRole: entry.actorRole,
          action: entry.action,
          module: entry.module,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId ?? null,
          before: entry.before ?? null,
          after: entry.after ?? null,
          status: entry.status,
          reason: entry.reason ?? null,
          correlationId: entry.correlationId,
          sourceIp: entry.sourceIp ?? null,
          userAgent: entry.userAgent ?? null,
          serverTimestamp: new Date(entry.serverTimestamp),
          previousHash: entry.previousHash,
        },
        secret,
      );

      if (recomputed !== entry.entryHash) {
        return {
          valid: false,
          checkedCount: expectedSeq - 1,
          brokenAtSequence: entry.sequence,
          reason: 'Entry HMAC signature mismatch. Record content was altered.',
          verifiedAt: new Date().toISOString(),
        };
      }

      expectedPrevHash = entry.entryHash;
      expectedSeq += 1;
    }

    return {
      valid: true,
      checkedCount: entries.length,
      verifiedAt: new Date().toISOString(),
    };
  }

  async findAllPaginated(params: {
    page?: number;
    limit?: number;
    module?: string;
    actorId?: string;
    status?: string;
  }) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(100, Math.max(1, Number(params.limit || 20)));
    const filter: Record<string, unknown> = {};
    if (params.module) filter.module = params.module;
    if (params.actorId) filter.actorId = params.actorId;
    if (params.status) filter.status = params.status;

    const [items, total] = await Promise.all([
      this.auditModel
        .find(filter)
        .sort({ sequence: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.auditModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findUserActivity(
    userId: string,
    params: { page?: number; limit?: number; module?: string; from?: string; to?: string },
  ) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(50, Math.max(1, Number(params.limit || 20)));

    const filter: Record<string, unknown> = { actorId: userId };
    if (params.module && params.module !== 'all') {
      filter.module = params.module;
    }
    if (params.from || params.to) {
      const range: Record<string, Date> = {};
      if (params.from) range.$gte = new Date(params.from);
      if (params.to) range.$lte = new Date(params.to);
      filter.serverTimestamp = range;
    }

    const [items, total] = await Promise.all([
      this.auditModel
        .find(filter)
        .sort({ serverTimestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select({
          activityId: 1,
          action: 1,
          module: 1,
          resourceType: 1,
          status: 1,
          serverTimestamp: 1,
          correlationId: 1,
        })
        .lean()
        .exec(),
      this.auditModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private getHmacSecret(): string {
    const secret = this.configService.get<string>('security.auditHmacSecret');
    if (!secret) {
      throw new Error('AUDIT_HMAC_SECRET is not configured.');
    }
    return secret;
  }

  private redactSensitive(
    data: Record<string, unknown> | null,
  ): Record<string, unknown> | null {
    if (!data) return null;
    const redacted: Record<string, unknown> = {};
    const sensitiveKeys = ['password', 'passwordhash', 'token', 'secret', 'otp', 'mfa'];
    for (const [key, val] of Object.entries(data)) {
      if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) {
        redacted[key] = '[REDACTED]';
      } else {
        redacted[key] = val;
      }
    }
    return redacted;
  }
}
