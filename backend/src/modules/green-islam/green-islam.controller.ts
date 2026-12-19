import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { GreenIslamService } from './green-islam.service';
import { CreateGreenActionDto } from './dto/green-islam.dto';

@Controller('green-islam')
export class GreenIslamController {
  constructor(private readonly greenIslamService: GreenIslamService) {}

  @Public()
  @Get('challenges')
  getChallenges() {
    return { success: true, data: this.greenIslamService.getChallenges() };
  }

  @Post('actions')
  @Idempotent({ required: false, ttlSeconds: 3600 })
  async logAction(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGreenActionDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.greenIslamService.logAction(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Aksi lingkungan Green Islam berhasil dicatat.', data };
  }

  @Get('summary')
  async getSummary(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.greenIslamService.getUserSummary(user.sub);
    return { success: true, data };
  }
}
