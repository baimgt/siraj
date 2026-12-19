import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AdminApproval,
  AdminApprovalDocument,
  ApprovalActionType,
} from './schemas/admin-approval.schema';
import { SystemConfig, SystemConfigDocument } from '../catalog/schemas/system-config.schema';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { SecuritySeverity } from '../security/schemas/security-event.schema';
import { CreateAdminApprovalDto, DecideAdminApprovalDto } from './dto/integrity.dto';

/**
 * Dual-Approval (Maker-Checker / Four-Eyes) Service (PRD §8.14 & §12)
 * Ensures no single administrator can unilaterally alter nisab references,
 * override payment status, or weaken security configurations.
 */
@Injectable()
export class AdminApprovalsService {
  constructor(
    @InjectModel(AdminApproval.name)
    private readonly approvalModel: Model<AdminApprovalDocument>,
    @InjectModel(SystemConfig.name)
    private readonly configModel: Model<SystemConfigDocument>,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
  ) {}

  async propose(
    actor: { userId: string; email: string; role: string },
    dto: CreateAdminApprovalDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    const approval = await this.approvalModel.create({
      actionType: dto.actionType,
      targetResource: dto.targetResource.trim(),
      proposedPayload: dto.proposedPayload,
      reason: dto.reason.trim(),
      proposedBy: actor.userId,
      proposedByEmail: actor.email,
      status: 'pending',
      expiresAt,
    });

    await this.auditService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ADMIN_APPROVAL_PROPOSED',
      module: 'admin-security',
      resourceType: 'AdminApproval',
      resourceId: approval._id.toString(),
      after: {
        actionType: dto.actionType,
        targetResource: dto.targetResource,
        reason: dto.reason,
      },
      reason: dto.reason,
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return this.serialize(approval);
  }

  async list(status?: string) {
    const filter: Record<string, unknown> = {};
    if (status && status !== 'all') filter.status = status;

    const items = await this.approvalModel
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();

    return items.map((a) => this.serialize(a));
  }

  async decide(
    reviewer: { userId: string; email: string; role: string },
    approvalId: string,
    dto: DecideAdminApprovalDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(approvalId)) {
      throw new NotFoundException('Permintaan persetujuan tidak ditemukan.');
    }

    const approval = await this.approvalModel.findById(approvalId).exec();
    if (!approval) {
      throw new NotFoundException('Permintaan persetujuan tidak ditemukan.');
    }

    if (approval.status !== 'pending') {
      throw new ConflictException(`Permintaan ini sudah berstatus "${approval.status}".`);
    }

    if (approval.expiresAt <= new Date()) {
      approval.status = 'expired';
      await approval.save();
      throw new BadRequestException('Permintaan persetujuan telah kedaluwarsa (melebihi 24 jam).');
    }

    // Strict Maker-Checker Enforcement: Proposer CANNOT self-approve!
    if (approval.proposedBy === reviewer.userId) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.High,
        eventType: 'ADMIN_SELF_APPROVAL_BLOCKED',
        userId: reviewer.userId,
        summary: `Admin ${reviewer.email} mencoba menyetujui usulan kritis miliknya sendiri (${approval.actionType}).`,
        details: { approvalId: approval._id.toString(), actionType: approval.actionType },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new ForbiddenException(
        'Prinsip persetujuan dua pihak (dual approval): pengusul tidak diperbolehkan menyetujui usulannya sendiri.',
      );
    }

    approval.status = dto.decision;
    approval.decidedBy = reviewer.userId;
    approval.decidedByEmail = reviewer.email;
    approval.decisionNote = dto.decisionNote.trim();
    approval.decidedAt = new Date();
    await approval.save();

    let appliedConfigVersion: number | null = null;

    if (dto.decision === 'approved') {
      if (
        approval.actionType === ApprovalActionType.UpdateCalculationConfig ||
        approval.actionType === ApprovalActionType.SecurityConfigChange ||
        approval.actionType === ApprovalActionType.RestrictRiskyOperations
      ) {
        const existingCfg = await this.configModel
          .findOne({ key: approval.targetResource })
          .exec();

        const nextVersion = existingCfg ? existingCfg.version + 1 : 1;
        await this.configModel
          .updateOne(
            { key: approval.targetResource },
            {
              $set: {
                value: approval.proposedPayload,
                version: nextVersion,
                updatedBy: approval.proposedBy,
                approvedBy: reviewer.userId,
                sourceReference: `DualApproval:${approval._id.toString()}`,
              },
            },
            { upsert: true },
          )
          .exec();
        appliedConfigVersion = nextVersion;
      }
    }

    await this.auditService.record({
      actorId: reviewer.userId,
      actorRole: reviewer.role,
      action:
        dto.decision === 'approved' ? 'ADMIN_APPROVAL_EXECUTED' : 'ADMIN_APPROVAL_REJECTED',
      module: 'admin-security',
      resourceType: 'AdminApproval',
      resourceId: approval._id.toString(),
      before: { status: 'pending' },
      after: {
        status: approval.status,
        proposedBy: approval.proposedBy,
        decidedBy: reviewer.userId,
        actionType: approval.actionType,
        targetResource: approval.targetResource,
        appliedConfigVersion,
      },
      reason: dto.decisionNote.trim(),
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      ...this.serialize(approval),
      appliedConfigVersion,
    };
  }

  private serialize(doc: AdminApproval & { _id: Types.ObjectId; createdAt?: Date }) {
    return {
      id: doc._id.toString(),
      actionType: doc.actionType,
      targetResource: doc.targetResource,
      proposedPayload: doc.proposedPayload,
      reason: doc.reason,
      proposedBy: doc.proposedBy,
      proposedByEmail: doc.proposedByEmail,
      status: doc.status,
      decidedBy: doc.decidedBy,
      decidedByEmail: doc.decidedByEmail,
      decisionNote: doc.decisionNote,
      decidedAt: doc.decidedAt,
      expiresAt: doc.expiresAt,
      createdAt: doc.createdAt,
    };
  }
}
