import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { DeleteAccountDto, UpdateProfileDto, UploadAvatarDto } from './dto/users.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.usersService.getProfile(user.sub);
    return { success: true, data };
  }

  @Put('profile')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.usersService.updateProfile(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Profil berhasil diperbarui.', data };
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  async uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadAvatarDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.usersService.uploadAvatar(
      user.sub,
      user.role,
      dto.imageDataUrl,
      {
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    return { success: true, message: 'Foto profil berhasil diperbarui.', data };
  }

  @Delete('avatar')
  async removeAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.usersService.removeAvatar(user.sub, user.role, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Foto profil berhasil dihapus.', data };
  }

  @Get('security')
  async getSecurity(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.usersService.getSecurityOverview(user.sub, user.sessionId);
    return { success: true, data };
  }

  @Get('export')
  async exportData(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.usersService.exportPersonalData(user.sub, user.role, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, data };
  }

  @Delete('account')
  async deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.usersService.deleteAccount(
      user.sub,
      user.role,
      dto.password,
      dto.reason,
      {
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    return {
      success: true,
      message: 'Permintaan penghapusan dan anonimisasi akun telah diproses.',
      data,
    };
  }

  @Post('account/delete')
  @HttpCode(HttpStatus.OK)
  async deleteAccountPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.deleteAccount(user, dto, req);
  }
}
