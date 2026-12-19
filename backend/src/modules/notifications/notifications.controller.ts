import { Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('maskSensitive') maskSensitive?: string,
  ) {
    const data = await this.notificationsService.findForUser(user.sub, {
      category,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      maskSensitive: maskSensitive === 'true',
    });
    return { success: true, data };
  }

  @Patch(':id/read')
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const data = await this.notificationsService.markAsRead(user.sub, id);
    return { success: true, data };
  }

  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.notificationsService.markAllAsRead(user.sub);
    return { success: true, data };
  }
}
