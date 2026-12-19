import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  forwardRef,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { Role } from '../../common/constants/roles.enum';
import { SecurityService } from './security.service';
import { ReportSecurityIncidentDto, RevokeSessionDto } from './dto/security.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationCategory } from '../notifications/schemas/notification.schema';
import { AuthService } from '../auth/auth.service';

@Controller('security')
export class SecurityController {
  constructor(
    private readonly securityService: SecurityService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AuthService))
    private readonly authService: AuthService,
  ) {}

  @Get('sessions')
  async getSessions(@CurrentUser() user: AuthenticatedUser) {
    const sessions = await this.authService.listUserSessions(user.sub, user.sessionId);
    return { success: true, data: sessions };
  }

  @Post('revoke-session')
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RevokeSessionDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    if (dto.revokeAll) {
      const result = await this.authService.revokeAllSessions(user.sub, user.role, {
        reason: dto.reason || 'User revoked all devices from Security Center',
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return { success: true, message: 'Seluruh sesi perangkat telah dicabut.', data: result };
    }

    if (!dto.sessionId) {
      throw new BadRequestException('Sertakan sessionId atau atur revokeAll=true.');
    }

    await this.authService.revokeSessionById(user.sub, user.role, dto.sessionId, {
      reason: dto.reason || 'User revoked session from Security Center',
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Sesi perangkat berhasil dicabut.' };
  }

  @Get('notifications')
  async getSecurityNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.notificationsService.findForUser(user.sub, {
      category: NotificationCategory.Security,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    return { success: true, data };
  }

  @Post('report')
  @Idempotent({ required: false, ttlSeconds: 3600 })
  async reportIncident(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReportSecurityIncidentDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.securityService.submitUserReport({
      userId: user.sub,
      userRole: user.role,
      category: dto.category,
      description: dto.description,
      relatedModule: dto.relatedModule,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId: req.correlationId,
    });
    return { success: true, message: 'Laporan keamanan berhasil dikirim.', data };
  }

  @Get('events')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async listSecurityEvents(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
  ) {
    const data = await this.securityService.listEvents({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      severity,
      status,
    });
    return { success: true, data };
  }
}
