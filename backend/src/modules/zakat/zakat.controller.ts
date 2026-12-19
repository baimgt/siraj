import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZakatService } from './zakat.service';
import { CalculateZakatDto } from './dto/zakat.dto';

@Controller('zakat')
export class ZakatController {
  constructor(private readonly zakatService: ZakatService) {}

  @Public()
  @Get('references')
  getReferences() {
    return { success: true, data: this.zakatService.getReferences() };
  }

  @Public()
  @Post('calculate')
  async calculate(
    @Body() dto: CalculateZakatDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.zakatService.calculateAndPersist(
      dto,
      user
        ? {
            userId: user.sub,
            role: user.role,
            correlationId: req.correlationId,
            ip: req.ip,
            ua: req.headers['user-agent'],
          }
        : undefined,
    );
    return { success: true, data };
  }

  @Get('history')
  async getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.zakatService.getHistory(
      user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
    return { success: true, data };
  }
}
