import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { DashboardService } from './dashboard.service';

@Controller()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Public()
  @Get('dashboard/home')
  getHome(@CurrentUser() user?: AuthenticatedUser) {
    const data = this.dashboardService.getHomeSummary(
      user ? { name: user.email.split('@')[0], role: user.role } : null,
    );
    return { success: true, data };
  }

  @Get('activity')
  async getMyActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('module') module?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const data = await this.dashboardService.getUserActivity(user.sub, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      module,
      from,
      to,
    });
    return { success: true, data };
  }
}
