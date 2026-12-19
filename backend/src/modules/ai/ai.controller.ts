import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AiService } from './ai.service';
import { AiChatDto, DigitalAkhlakAnalyzeDto, TabayyunAnalyzeDto } from './dto/ai.dto';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Public()
  @Post('tabayyun')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async tabayyun(
    @Body() dto: TabayyunAnalyzeDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.aiService.analyzeTabayyun(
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

  @Get('tabayyun/history')
  async tabayyunHistory(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.aiService.getHistory(user.sub, 'tabayyun');
    return { success: true, data };
  }

  @Public()
  @Post('digital-akhlak')
  @Throttle({ default: { limit: 25, ttl: 60000 } })
  async digitalAkhlak(
    @Body() dto: DigitalAkhlakAnalyzeDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.aiService.analyzeDigitalAkhlak(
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

  @Public()
  @Post('chat')
  @Throttle({ default: { limit: 25, ttl: 60000 } })
  async chat(
    @Body() dto: AiChatDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.aiService.chatAssistant(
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

  @Get('digital-akhlak/history')
  async digitalAkhlakHistory(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.aiService.getHistory(user.sub, 'digital_akhlak');
    return { success: true, data };
  }
}
