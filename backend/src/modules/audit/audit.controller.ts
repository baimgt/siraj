import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async getLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('module') module?: string,
    @Query('actorId') actorId?: string,
    @Query('status') status?: string,
  ) {
    const data = await this.auditService.findAllPaginated({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      module,
      actorId,
      status,
    });
    return { success: true, data };
  }

  @Get('verify')
  @Roles(Role.Admin, Role.SecurityAuditor)
  async verifyChain() {
    const verification = await this.auditService.verifyChain();
    return { success: true, data: verification };
  }
}
