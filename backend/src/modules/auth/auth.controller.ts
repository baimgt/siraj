import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  GoogleExchangeDto,
  GoogleIdTokenDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  VerifyMfaDto,
  VerifyOtpDto,
} from './dto/auth.dto';

function getRequestOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('providers')
  getProviders() {
    return { success: true, data: this.authService.getAuthProvidersStatus() };
  }

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(@Body() dto: RegisterDto, @Req() req: Request & { correlationId?: string }) {
    const data = await this.authService.register(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return {
      success: true,
      message: 'Kode verifikasi OTP 6 digit telah dikirim ke email Anda. Akun baru akan dibuat setelah kode OTP diverifikasi.',
      data,
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Body() dto: LoginDto, @Req() req: Request & { correlationId?: string }) {
    const data = await this.authService.login(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Login berhasil.', data };
  }

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async sendOtp(@Body() dto: SendOtpDto, @Req() req: Request & { correlationId?: string }) {
    const data = await this.authService.sendOtp(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, ...data };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request & { correlationId?: string }) {
    const data = await this.authService.refresh(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, data };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    await this.authService.logout(user.sub, user.role, user.sessionId, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Logout berhasil. Sesi perangkat ini telah dicabut.' };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.authService.forgotPassword(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, ...data };
  }

  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request & { correlationId?: string }) {
    const data = await this.authService.verifyOtp(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, data };
  }

  // === Google OAuth 2.0 (Secure Server-Side Code Exchange + One-Time Ticket) ===
  @Public()
  @Get('google/start')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async googleStart(
    @Query('redirect') redirect: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const url = await this.authService.buildGoogleAuthorizationUrl(redirect, getRequestOrigin(req));
    return res.redirect(302, url);
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request & { correlationId?: string },
    @Res() res: Response,
  ) {
    const result = await this.authService.handleGoogleOAuthCallback({
      code,
      state,
      error,
      requestOrigin: getRequestOrigin(req),
      meta: {
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    const safeHref = result.redirectUrl.replace(/"/g, '&quot;');
    const title = result.ok ? 'Login Google Berhasil!' : 'Login Google Gagal';
    const desc = result.ok
      ? 'Anda akan diarahkan kembali ke aplikasi SIRAJ secara otomatis.'
      : result.errorMessage || 'Silakan kembali ke aplikasi SIRAJ dan coba lagi.';

    // Meta refresh + clickable deep link (CSP-compliant, zero inline scripts)
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="refresh" content="0;url=${safeHref}" />
  <title>${title} — SIRAJ</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#064E3B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;">
  <div style="max-width:380px;width:100%;background:#FFFFFF;border-radius:20px;padding:28px;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,0.25);">
    <div style="font-size:12px;font-weight:800;letter-spacing:1.2px;color:#047857;">SIRAJ ECOSYSTEM</div>
    <h1 style="margin:10px 0 8px;font-size:21px;color:#0F1F1B;">${title}</h1>
    <p style="margin:0 0 22px;font-size:14px;line-height:1.5;color:#445C54;">${desc}</p>
    <a href="${safeHref}" style="display:inline-block;background:#047857;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:15px;padding:14px 26px;border-radius:12px;">Buka Aplikasi SIRAJ</a>
  </div>
</body>
</html>`);
  }

  @Public()
  @Post('google/exchange')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async googleExchange(
    @Body() dto: GoogleExchangeDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.authService.exchangeGoogleTicket(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Login dengan Google berhasil.', data };
  }

  @Public()
  @Post('google/id-token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async googleIdToken(
    @Body() dto: GoogleIdTokenDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.authService.loginWithGoogleIdToken(dto, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Login dengan Google berhasil.', data };
  }

  @Get('sessions')
  async getSessions(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.authService.listUserSessions(user.sub, user.sessionId);
    return { success: true, data };
  }

  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sessionId: string,
    @Req() req: Request & { correlationId?: string },
  ) {
    await this.authService.revokeSessionById(user.sub, user.role, sessionId, {
      correlationId: req.correlationId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { success: true, message: 'Sesi perangkat berhasil dicabut.' };
  }

  @Post('mfa/setup')
  async setupMfa(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.authService.setupMfa(user.sub);
    return { success: true, data };
  }

  @Post('mfa/enable')
  @HttpCode(HttpStatus.OK)
  async enableMfa(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyMfaDto,
    @Req() req: Request & { correlationId?: string },
  ) {
    const data = await this.authService.enableMfa(
      user.sub,
      user.role,
      user.sessionId,
      dto.code,
      {
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    return { success: true, message: 'MFA berhasil diaktifkan.', data };
  }
}
