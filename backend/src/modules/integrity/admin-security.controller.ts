import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { IntegrityMonitorService } from './integrity-monitor.service';
import { AdminApprovalsService } from './admin-approvals.service';
import {
  CreateAdminApprovalDto,
  DecideAdminApprovalDto,
  TriageSecurityEventDto,
} from './dto/integrity.dto';

/**
 * Admin & Security Auditor Dashboard Endpoints (PRD §8.10, §8.14, §12 & §12.1)
 * Protected by RBAC + Mandatory MFA enforcement inside RolesGuard.
 */
@Controller('admin')
export class AdminSecurityController {
  constructor(
    private readonly integrityMonitor: IntegrityMonitorService,
    private readonly approvalsService: AdminApprovalsService,
  ) {}

  @Get('security/dashboard')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async getSecurityDashboard() {
    const data = await this.integrityMonitor.getSecurityDashboard();
    return { success: true, data };
  }

  @Post('security/integrity-check')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async triggerIntegrityCheck(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.integrityMonitor.runFullIntegrityCheck(
      'manual',
      user.sub,
      req.correlationId,
    );
    return {
      success: true,
      message: 'Pemeriksaan integritas menyeluruh selesai dijalankan.',
      data,
    };
  }

  @Patch('security/events/:id/status')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async triageEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: TriageSecurityEventDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.integrityMonitor.triageEvent(
      { userId: user.sub, role: user.role },
      id,
      dto,
      {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      },
    );
    return { success: true, message: 'Status peringatan keamanan diperbarui.', data };
  }

  @Get('security/incident-response')
  @Roles(Role.Admin, Role.SecurityAuditor)
  getIncidentResponse() {
    return { success: true, data: this.integrityMonitor.getIncidentResponsePlaybook() };
  }

  // === Dual Approval Workflow (Maker-Checker) ===
  @Get('approvals')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async listApprovals(@Query('status') status?: string) {
    const data = await this.approvalsService.list(status);
    return { success: true, data };
  }

  @Post('approvals')
  @Roles(Role.Admin)
  async proposeApproval(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAdminApprovalDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.approvalsService.propose(
      { userId: user.sub, email: user.email, role: user.role },
      dto,
      {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      },
    );
    return {
      success: true,
      message: 'Usulan tindakan kritis dicatat. Diperlukan persetujuan admin kedua.',
      data,
    };
  }

  @Post('approvals/:id/decision')
  @Roles(Role.Admin)
  async decideApproval(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: DecideAdminApprovalDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.approvalsService.decide(
      { userId: user.sub, email: user.email, role: user.role },
      id,
      dto,
      {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      },
    );
    return {
      success: true,
      message:
        dto.decision === 'approved'
          ? 'Usulan disetujui dan diterapkan dengan rekam jejak dual approval.'
          : 'Usulan tindakan kritis ditolak.',
      data,
    };
  }
}
