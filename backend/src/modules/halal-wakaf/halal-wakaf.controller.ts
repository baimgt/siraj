import { Body, Controller, Get, Post, Query } from '@nestjs/common';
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

  @Public()
  @Get('wakaf/projects')
  async listWakaf() {
    return { success: true, data: await this.service.listWakafProjects() };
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

  @Get('wakaf/contributions/history')
  async wakafHistory(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listUserWakafContributions(user.sub) };
  }
}
