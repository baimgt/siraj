import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ModerationService } from './moderation.service';
import { SubmitQuizAttemptDto } from './dto/moderation.dto';

@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Public()
  @Get('quizzes')
  listQuizzes() {
    return { success: true, data: this.moderationService.listQuizzes() };
  }

  @Post('quizzes/:id/attempt')
  async submitAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') quizId: string,
    @Body() dto: SubmitQuizAttemptDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.moderationService.submitAttempt(
      user.sub,
      user.role,
      quizId,
      dto.answers,
      {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      },
    );
    return { success: true, data };
  }

  @Get('progress')
  async getProgress(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.moderationService.getUserProgress(user.sub);
    return { success: true, data };
  }
}
