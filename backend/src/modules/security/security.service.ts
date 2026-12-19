import * as crypto from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SecurityEvent,
  SecurityEventDocument,
  SecuritySeverity,
} from './schemas/security-event.schema';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationCategory } from '../notifications/schemas/notification.schema';

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  constructor(
    @InjectModel(SecurityEvent.name)
    private readonly securityEventModel: Model<SecurityEventDocument>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async recordEvent(input: {
    severity: SecuritySeverity;
    eventType: string;
    userId?: string | null;
    summary: string;
    details?: Record<string, unknown> | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    correlationId?: string;
  }): Promise<SecurityEventDocument> {
    const doc = await this.securityEventModel.create({
      severity: input.severity,
      eventType: input.eventType,
      userId: input.userId ?? null,
      summary: input.summary,
      details: input.details ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 250) : null,
      correlationId: input.correlationId || crypto.randomUUID(),
      serverTimestamp: new Date(),
    });

    if (
      input.severity === SecuritySeverity.High ||
      input.severity === SecuritySeverity.Critical
    ) {
      this.logger.warn(
        `[SECURITY ALERT - ${input.severity.toUpperCase()}] ${input.eventType}: ${input.summary}`,
      );
    }

    return doc;
  }

  async submitUserReport(input: {
    userId: string;
    userRole: string;
    category: string;
    description: string;
    relatedModule?: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    correlationId?: string;
  }) {
    const event = await this.recordEvent({
      severity: SecuritySeverity.Medium,
      eventType: `USER_REPORT_${input.category.toUpperCase()}`,
      userId: input.userId,
      summary: `Laporan keamanan pengguna (${input.category})`,
      details: {
        category: input.category,
        description: input.description,
        relatedModule: input.relatedModule || null,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      correlationId: input.correlationId,
    });

    await this.auditService.record({
      actorId: input.userId,
      actorRole: input.userRole,
      action: 'SECURITY_REPORT_SUBMITTED',
      module: 'security',
      resourceType: 'SecurityEvent',
      resourceId: event._id.toString(),
      after: { category: input.category, relatedModule: input.relatedModule || null },
      status: 'success',
      correlationId: input.correlationId,
      sourceIp: input.ipAddress,
      userAgent: input.userAgent,
    });

    await this.notificationsService.notifyUser({
      userId: input.userId,
      category: NotificationCategory.Security,
      title: 'Laporan Keamanan Diterima',
      body: 'Terima kasih. Laporan keamanan Anda telah dicatat dengan bukti audit dan akan ditinjau tim keamanan SIRAJ.',
      isSensitive: false,
    });

    return {
      reportId: event._id.toString(),
      status: event.status,
      receivedAt: event.serverTimestamp,
    };
  }

  async listEvents(params: { page?: number; limit?: number; severity?: string; status?: string }) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(100, Math.max(1, Number(params.limit || 20)));
    const filter: Record<string, unknown> = {};
    if (params.severity) filter.severity = params.severity;
    if (params.status) filter.status = params.status;

    const [items, total] = await Promise.all([
      this.securityEventModel
        .find(filter)
        .sort({ serverTimestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.securityEventModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
