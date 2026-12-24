import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { HalalWakafService } from './halal-wakaf.service';
import { CreateWakafContributionDto, ReportHalalProductDto } from './dto/halal-wakaf.dto';

@Controller()
export class HalalWakafController {
  constructor(private readonly service: HalalWakafService) {}

  @Public()
  @Get('halal/products')
  async searchHalal(@Query('q') q?: string, @Query('category') category?: string) {
    return { success: true, data: await this.service.searchHalalProducts(q, category) };
  }

  @Post('halal/reports')
  @Idempotent({ required: false, ttlSeconds: 3600 })
  async reportHalal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReportHalalProductDto,
  ) {
    return {
      success: true,
      data: await this.service.reportHalalProduct(user.sub, user.role, dto),
    };
  }

  @Get('halal/reports/my')
  async myHalalReports(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listUserHalalReports(user.sub) };
  }

  @Public()
  @Get('wakaf/projects')
  async listWakaf() {
    return { success: true, data: await this.service.listWakafProjects() };
  }

  @Public()
  @Get('wakaf/projects/:slug')
  async getWakafDetail(@Param('slug') slug: string) {
    return { success: true, data: await this.service.getWakafProjectDetail(slug) };
  }

  @Post('wakaf/contributions')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  async contributeWakaf(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWakafContributionDto,
  ) {
    return {
      success: true,
      message: 'Niat wakaf dicatat menunggu verifikasi pembayaran resmi.',
      data: await this.service.createWakafContribution(user.sub, user.role, dto),
    };
  }

  @Post('wakaf/contributions/:id/check-payment')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async checkWakafPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.service.checkWakafPayment(user.sub, user.role, id),
    };
  }

  @Get('wakaf/contributions/history')
  async wakafHistory(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listUserWakafContributions(user.sub) };
  }
}
