import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { FaraidhService } from './faraidh.service';
import { CalculateFaraidhDto } from './dto/faraidh.dto';
import { computeFaraidh } from './faraidh.engine';

@Controller('faraidh')
export class FaraidhController {
  constructor(private readonly faraidhService: FaraidhService) {}

  @Public()
  @Post('calculate')
  async calculate(
    @Body() dto: CalculateFaraidhDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    if (user?.sub) {
      const data = await this.faraidhService.calculateAndSave(user.sub, user.role, dto, {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      });
      return { success: true, data };
    }
    return { success: true, data: { id: null, savedToHistory: false, ...computeFaraidh(dto) } };
  }

  @Get('history')
  async history(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.faraidhService.getHistory(
      user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
    return { success: true, data };
  }

  @Get(':id')
  async getById(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const data = await this.faraidhService.getCaseById(user.sub, id);
    return { success: true, data };
  }
}
