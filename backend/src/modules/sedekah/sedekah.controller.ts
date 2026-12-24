import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { SedekahService } from './sedekah.service';
import { CreateDonationDto, PaymentWebhookDto } from './dto/sedekah.dto';

@Controller()
export class SedekahController {
  constructor(private readonly sedekahService: SedekahService) {}

  @Public()
  @Get('campaigns')
  async listCampaigns(@Query('category') category?: string) {
    const data = await this.sedekahService.listCampaigns(category);
    return { success: true, data };
  }

  @Public()
  @Get('campaigns/:slug')
  async getCampaignDetail(@Param('slug') slug: string) {
    const data = await this.sedekahService.getCampaignDetail(slug);
    return { success: true, data };
  }

  @Post('donations')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  async createDonation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDonationDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.sedekahService.createDonationIntent(user.sub, user.role, dto, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Permintaan donasi dicatat menunggu verifikasi pembayaran.', data };
  }

  @Post('donations/:id/check-payment')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async checkDonationPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') donationId: string,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.sedekahService.checkShopeePayDonationPayment(
      user.sub,
      user.role,
      donationId,
      {
        correlationId: req.correlationId,
        ip: req.ip,
        ua: req.headers['user-agent'],
      },
    );
    return { success: true, data };
  }

  @Get('donations/history')
  async getDonationHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.sedekahService.getUserDonations(
      user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
    return { success: true, data };
  }

  @Public()
  @Post('payments/webhook')
  @HttpCode(HttpStatus.OK)
  async paymentWebhook(
    @Body() dto: PaymentWebhookDto,
    @Headers('x-payment-signature') signature: string | undefined,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.sedekahService.processPaymentWebhook(dto, signature, {
      correlationId: req.correlationId,
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    return { success: true, message: 'Callback pembayaran terverifikasi.', data };
  }
}
