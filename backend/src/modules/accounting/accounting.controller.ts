import { Body, Controller, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { AccountingService } from './accounting.service';
import {
  CreateTransactionDto,
  ReverseTransactionDto,
  UpdateTransactionMetadataDto,
} from './dto/accounting.dto';

@Controller()
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @Post('transactions')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTransactionDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.accountingService.createTransaction(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Transaksi berhasil dicatat ke ledger.', data };
  }

  @Get('transactions')
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.accountingService.listTransactions(user.sub, {
      type,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
    return { success: true, data };
  }

  @Put('transactions/:id')
  async updateMetadata(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTransactionMetadataDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.accountingService.updateMetadata(user.sub, user.role, id, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Metadata transaksi diperbarui.', data };
  }

  @Post('transactions/:id/reversal')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  async reverse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReverseTransactionDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.accountingService.reverseTransaction(user.sub, user.role, id, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return {
      success: true,
      message: 'Transaksi berhasil dikoreksi melalui jurnal pembalik (reversal).',
      data,
    };
  }

  @Get('accounting/report')
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Query('period') period?: 'daily' | 'weekly' | 'monthly' | 'all',
  ) {
    const safePeriod =
      period && ['daily', 'weekly', 'monthly', 'all'].includes(period) ? period : 'monthly';
    const data = await this.accountingService.getReport(user.sub, safePeriod);
    return { success: true, data };
  }
}
