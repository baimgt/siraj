import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { IbadahService } from './ibadah.service';
import { UpdateIbadahChecklistDto } from './dto/ibadah.dto';

@Controller('ibadah')
export class IbadahController {
  constructor(private readonly ibadahService: IbadahService) {}

  @Public()
  @Get('schedule')
  getSchedule(@Query('city') city?: string, @Query('method') method?: string) {
    return { success: true, data: this.ibadahService.getSchedule(city, method) };
  }

  @Public()
  @Get('guides')
  getGuides(@Query('category') category?: string) {
    return { success: true, data: this.ibadahService.getGuides(category) };
  }

  @Get('checklist')
  async getChecklist(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.ibadahService.getTodayChecklist(user.sub);
    return { success: true, data };
  }

  @Post('checklist')
  async updateChecklist(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateIbadahChecklistDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.ibadahService.updateTodayChecklist(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Checklist ibadah harian berhasil disimpan.', data };
  }
}
