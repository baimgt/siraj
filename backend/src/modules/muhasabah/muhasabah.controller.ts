import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { MuhasabahService } from './muhasabah.service';
import { CreateJournalDto, UpdateJournalDto } from './dto/muhasabah.dto';

@Controller('journals')
export class MuhasabahController {
  constructor(private readonly muhasabahService: MuhasabahService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateJournalDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.muhasabahService.create(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Jurnal muhasabah tersimpan dan terenkripsi.', data };
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.muhasabahService.listForOwner(
      user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
    return { success: true, data };
  }

  @Put(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateJournalDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.muhasabahService.updateForOwner(user.sub, user.role, id, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Jurnal muhasabah diperbarui.', data };
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.muhasabahService.deleteForOwner(user.sub, user.role, id, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Jurnal berhasil dihapus sesuai kebijakan privasi.', data };
  }
}
