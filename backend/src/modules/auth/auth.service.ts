import * as crypto from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Profile, ProfileDocument } from '../users/schemas/profile.schema';
import { Session, SessionDocument } from './schemas/session.schema';
import { OtpRecord, OtpRecordDocument } from './schemas/otp-record.schema';
import { OAuthState, OAuthStateDocument } from './schemas/oauth-state.schema';
import { ResendMailService, OtpEmailPurpose } from './resend-mail.service';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { SecuritySeverity } from '../security/schemas/security-event.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationCategory } from '../notifications/schemas/notification.schema';
import { Role } from '../../common/constants/roles.enum';
import { SessionValidator } from '../../common/guards/jwt-auth.guard';
import { assertOwnership } from '../../common/utils/ownership.util';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  generateNumericOtp,
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  timingSafeEqualHex,
  verifyPassword,
  verifyTotpCode,
} from '../../common/utils/crypto.util';
import {
  ForgotPasswordDto,
  GoogleExchangeDto,
  GoogleIdTokenDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

export interface RequestMeta {
  correlationId?: string;
  ipAddress?: string;
  userAgent?: string;
}

interface RefreshJwtPayload {
  sub: string;
  sessionId: string;
  familyId: string;
  type: 'refresh';
}

export function parseDurationSeconds(duration: string, fallbackSeconds: number): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) return fallbackSeconds;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === 's') return amount;
  if (unit === 'm') return amount * 60;
  if (unit === 'h') return amount * 3600;
  if (unit === 'd') return amount * 86400;
  return fallbackSeconds;
}

@Injectable()
export class AuthService implements SessionValidator {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Profile.name) private readonly profileModel: Model<ProfileDocument>,
    @InjectModel(Session.name) private readonly sessionModel: Model<SessionDocument>,
    @InjectModel(OtpRecord.name) private readonly otpModel: Model<OtpRecordDocument>,
    @InjectModel(OAuthState.name) private readonly oauthStateModel: Model<OAuthStateDocument>,
    private readonly resendMailService: ResendMailService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
    private readonly notificationsService: NotificationsService,
  ) { }

  async isSessionActive(userId: string, sessionId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sessionId)) {
      return false;
    }
    const [session, user] = await Promise.all([
      this.sessionModel
        .findOne({
          _id: new Types.ObjectId(sessionId),
          userId: new Types.ObjectId(userId),
          revokedAt: null,
          expiresAt: { $gt: new Date() },
        })
        .select({ _id: 1 })
        .lean()
        .exec(),
      this.userModel
        .findOne({ _id: new Types.ObjectId(userId), isActive: true, deletedAt: null })
        .select({ _id: 1 })
        .lean()
        .exec(),
    ]);
    return Boolean(session && user);
  }

  async register(dto: RegisterDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.userModel
      .findOne({ email, deletedAt: null })
      .select({ _id: 1 })
      .lean()
      .exec();

    if (existing) {
      throw new ConflictException('Email sudah terdaftar. Silakan gunakan email lain atau login.');
    }

    // Do NOT create User or Profile in MongoDB yet!
    // Hold hashed password & name only inside short-lived TTL otp_records until OTP is verified.
    const passwordHash = await hashPassword(dto.password);
    const trimmedName = dto.name.trim();

    // Invalidate previous unconsumed registration OTPs for this email
    await this.otpModel
      .updateMany(
        { email, purpose: 'email_verification', consumedAt: null },
        { $set: { consumedAt: new Date() } },
      )
      .exec();

    const emailOtpResult = await this.dispatchEmailOtp(email, 'email_verification', trimmedName, {
      pendingName: trimmedName,
      pendingPasswordHash: passwordHash,
    });

    await this.auditService.record({
      actorId: 'pending-registration',
      actorRole: Role.Guest,
      action: 'AUTH_REGISTER_OTP_SENT',
      module: 'auth',
      resourceType: 'OtpRecord',
      resourceId: sha256Hex(email).slice(0, 16),
      after: {
        emailHash: sha256Hex(email).slice(0, 16),
        delivered: emailOtpResult.delivered,
        provider: emailOtpResult.provider,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      requiresEmailVerification: true,
      email,
      emailVerificationSent: emailOtpResult.delivered,
      expiresInMinutes: 10,
    };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userModel
      .findOne({ email, deletedAt: null })
      .select('+passwordHash +mfaSecretEncrypted')
      .exec();

    if (!user || !user.isActive) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Low,
        eventType: 'LOGIN_FAILED_UNKNOWN_OR_INACTIVE',
        summary: 'Percobaan login gagal pada akun tidak dikenal atau nonaktif.',
        details: { emailHash: sha256Hex(email).slice(0, 16) },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Email atau kata sandi tidak valid.');
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Medium,
        eventType: 'LOGIN_ATTEMPT_WHILE_LOCKED',
        userId: user._id.toString(),
        summary: 'Percobaan login saat akun sedang terkunci sementara.',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException(
        `Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${minutesLeft} menit.`,
      );
    }

    const passwordValid = await verifyPassword(user.passwordHash, dto.password);
    if (!passwordValid) {
      await this.handleFailedLogin(user, meta);
      throw new UnauthorizedException('Email atau kata sandi tidak valid.');
    }

    if (!user.emailVerified && user.authProvider === 'local') {
      throw new UnauthorizedException(
        'Email Anda belum diverifikasi dengan kode OTP. Silakan masukkan kode OTP yang dikirim ke email Anda terlebih dahulu.',
      );
    }

    let mfaVerified = false;
    if (user.mfaEnabled) {
      if (!dto.mfaCode) {
        throw new UnauthorizedException('Kode MFA (6 digit) diperlukan untuk menyelesaikan login.');
      }
      if (!user.mfaSecretEncrypted) {
        throw new UnauthorizedException('Konfigurasi MFA akun tidak valid. Hubungi administrator.');
      }
      const encKey = this.configService.get<string>('security.dataEncryptionKey')!;
      const secret = decryptSensitiveField(user.mfaSecretEncrypted, encKey);
      if (!verifyTotpCode(secret, dto.mfaCode)) {
        await this.handleFailedLogin(user, meta, 'INVALID_MFA_CODE');
        throw new UnauthorizedException('Kode MFA tidak valid atau kedaluwarsa.');
      }
      mfaVerified = true;
    }

    // Detect new device login before creating session (PRD §8.11 & §11.3)
    const deviceName = dto.deviceName || 'Mobile Device';
    const existingDevice = await this.sessionModel
      .findOne({
        userId: user._id,
        deviceName,
        ipAddress: meta.ipAddress ?? null,
      })
      .select({ _id: 1 })
      .lean()
      .exec();

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();
    user.lastLoginIp = meta.ipAddress ?? null;
    await user.save();

    const sessionBundle = await this.issueSessionTokens(user, {
      deviceName,
      platform: dto.platform || 'mobile',
      mfaVerified,
      meta,
    });

    if (!existingDevice) {
      await this.notificationsService.notifyUser({
        userId: user._id.toString(),
        category: NotificationCategory.Security,
        title: 'Login dari Perangkat Baru',
        body: `Terdeteksi login baru pada perangkat "${deviceName}" (${meta.ipAddress || 'IP tidak diketahui'}). Jika ini bukan Anda, segera cabut sesi di Pusat Keamanan.`,
        isSensitive: true,
        lockScreenPreview: 'Aktivitas login baru terdeteksi pada akun SIRAJ Anda.',
      });
    }

    await this.auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      module: 'auth',
      resourceType: 'Session',
      resourceId: sessionBundle.sessionId,
      after: { deviceName, mfaVerified },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      user: this.serializeUser(user),
      sessionId: sessionBundle.sessionId,
      mfaRequiredForPrivilegedOps:
        (user.role === Role.Admin || user.role === Role.SecurityAuditor) && !mfaVerified,
      tokens: sessionBundle.tokens,
    };
  }

  /**
   * Refresh Token Rotation with Reuse Detection (PRD §8.11)
   */
  async refresh(dto: RefreshTokenDto, meta: RequestMeta) {
    let payload: RefreshJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshJwtPayload>(dto.refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token tidak valid atau telah kedaluwarsa.');
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.sessionId) {
      throw new UnauthorizedException('Format refresh token tidak valid.');
    }

    const session = await this.sessionModel.findById(payload.sessionId).exec();
    if (!session || session.userId.toString() !== payload.sub) {
      throw new UnauthorizedException('Sesi tidak ditemukan. Silakan login kembali.');
    }

    const incomingHash = sha256Hex(dto.refreshToken);
    const hashMatches = timingSafeEqualHex(session.refreshTokenHash, incomingHash);

    if (session.revokedAt !== null || !hashMatches) {
      // Reuse of a rotated/revoked refresh token -> revoke entire token family!
      const now = new Date();
      await this.sessionModel
        .updateMany(
          { tokenFamilyId: session.tokenFamilyId, revokedAt: null },
          { $set: { revokedAt: now, revokedReason: 'REFRESH_TOKEN_REUSE_DETECTED' } },
        )
        .exec();

      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
        userId: session.userId.toString(),
        summary:
          'Indikasi pengambilalihan sesi: refresh token lama digunakan ulang. Seluruh keluarga sesi telah dicabut.',
        details: { sessionId: session._id.toString(), tokenFamilyId: session.tokenFamilyId },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });

      await this.notificationsService.notifyUser({
        userId: session.userId.toString(),
        category: NotificationCategory.Security,
        title: 'Peringatan Keamanan: Aktivitas Sesi Mencurigakan',
        body: 'Sistem mendeteksi penggunaan ulang token sesi dan telah mencabut sesi terkait demi keamanan akun Anda. Silakan login kembali dan ganti kata sandi bila perlu.',
        isSensitive: true,
        lockScreenPreview: 'Peringatan keamanan penting pada akun SIRAJ Anda.',
      });

      await this.auditService.record({
        actorId: session.userId.toString(),
        actorRole: 'unknown',
        action: 'AUTH_REFRESH_REUSE_BLOCKED',
        module: 'auth',
        resourceType: 'Session',
        resourceId: session._id.toString(),
        status: 'denied',
        reason: 'Refresh token reuse detected; token family revoked',
        correlationId: meta.correlationId,
        sourceIp: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      throw new UnauthorizedException(
        'Terdeteksi penggunaan token sesi tidak sah. Seluruh sesi terkait telah dihentikan. Silakan login ulang.',
      );
    }

    if (session.expiresAt <= new Date()) {
      session.revokedAt = new Date();
      session.revokedReason = 'EXPIRED';
      await session.save();
      throw new UnauthorizedException('Sesi telah berakhir. Silakan login kembali.');
    }

    const user = await this.userModel
      .findOne({ _id: session.userId, isActive: true, deletedAt: null })
      .exec();
    if (!user) {
      throw new UnauthorizedException('Akun pengguna tidak aktif.');
    }

    const accessSeconds = parseDurationSeconds(
      this.configService.get<string>('jwt.accessExpiresIn') || '15m',
      900,
    );
    const refreshSeconds = parseDurationSeconds(
      this.configService.get<string>('jwt.refreshExpiresIn') || '7d',
      604800,
    );

    const newRefreshToken = await this.jwtService.signAsync(
      {
        sub: user._id.toString(),
        sessionId: session._id.toString(),
        familyId: session.tokenFamilyId,
        type: 'refresh',
        jti: crypto.randomUUID(),
      },
      {
        secret: this.configService.get<string>('jwt.refreshSecret'),
        expiresIn: refreshSeconds,
      },
    );

    const newAccessToken = await this.jwtService.signAsync(
      {
        sub: user._id.toString(),
        email: user.email,
        role: user.role,
        sessionId: session._id.toString(),
        mfaVerified: session.mfaVerified,
      },
      {
        secret: this.configService.get<string>('jwt.accessSecret'),
        expiresIn: accessSeconds,
      },
    );

    session.previousRefreshTokenHash = session.refreshTokenHash;
    session.refreshTokenHash = sha256Hex(newRefreshToken);
    session.lastUsedAt = new Date();
    session.expiresAt = new Date(Date.now() + refreshSeconds * 1000);
    await session.save();

    return {
      sessionId: session._id.toString(),
      tokens: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: accessSeconds,
      },
    };
  }

  async logout(userId: string, userRole: string, sessionId: string, meta: RequestMeta) {
    await this.sessionModel
      .updateOne(
        { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT' } },
      )
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'AUTH_LOGOUT',
      module: 'auth',
      resourceType: 'Session',
      resourceId: sessionId,
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async sendOtp(dto: SendOtpDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();

    // Anti-spam cooldown: max 1 OTP per email per 45 seconds
    const recent = await this.otpModel
      .findOne({
        email,
        purpose: dto.purpose,
        createdAt: { $gt: new Date(Date.now() - 45_000) },
      })
      .select({ _id: 1 })
      .lean()
      .exec();

    if (recent) {
      throw new BadRequestException(
        'Kode OTP baru saja dikirim. Mohon tunggu 45 detik sebelum meminta kode ulang.',
      );
    }

    const user = await this.userModel
      .findOne({ email, isActive: true, deletedAt: null })
      .select({ _id: 1, name: 1, role: 1 })
      .lean()
      .exec();

    let delivered = false;
    if (user) {
      const sent = await this.dispatchEmailOtp(email, dto.purpose, user.name);
      delivered = sent.delivered;

      await this.auditService.record({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'AUTH_OTP_SENT',
        module: 'auth',
        resourceType: 'User',
        resourceId: user._id.toString(),
        after: { purpose: dto.purpose, provider: sent.provider, delivered },
        status: 'success',
        correlationId: meta.correlationId,
        sourceIp: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } else if (dto.purpose === 'email_verification') {
      // Support resending OTP for pending registration (account NOT created in users yet!)
      const pendingReg = await this.otpModel
        .findOne({
          email,
          purpose: 'email_verification',
          pendingPasswordHash: { $ne: null },
          expiresAt: { $gt: new Date() },
        })
        .sort({ createdAt: -1 })
        .exec();

      if (pendingReg && pendingReg.pendingName && pendingReg.pendingPasswordHash) {
        await this.otpModel
          .updateMany(
            { email, purpose: 'email_verification', consumedAt: null },
            { $set: { consumedAt: new Date() } },
          )
          .exec();

        const sent = await this.dispatchEmailOtp(
          email,
          'email_verification',
          pendingReg.pendingName,
          {
            pendingName: pendingReg.pendingName,
            pendingPasswordHash: pendingReg.pendingPasswordHash,
          },
        );
        delivered = sent.delivered;
      }
    }

    return {
      sent: true,
      delivered,
      expiresInMinutes: 10,
      message:
        'Jika email terdaftar di SIRAJ, kode OTP 6 digit telah dikirim melalui email dan berlaku selama 10 menit.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMeta) {
    return this.sendOtp({ email: dto.email, purpose: 'password_reset' }, meta);
  }

  async verifyOtp(dto: VerifyOtpDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const filter: Record<string, unknown> = {
      email,
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    };
    if (dto.purpose) {
      filter.purpose = dto.purpose;
    }

    const otpRecord = await this.otpModel.findOne(filter).sort({ createdAt: -1 }).exec();

    if (!otpRecord || otpRecord.attempts >= otpRecord.maxAttempts) {
      throw new BadRequestException('Kode OTP tidak valid, telah digunakan, atau kedaluwarsa.');
    }

    const incomingHash = sha256Hex(`${email}:${dto.otp}`);
    if (!timingSafeEqualHex(otpRecord.otpHash, incomingHash)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      throw new BadRequestException('Kode OTP tidak sesuai.');
    }

    otpRecord.consumedAt = new Date();
    await otpRecord.save();

    // 3. Email Verification -> ONLY NOW create the User & Profile in MongoDB!
    if (otpRecord.purpose === 'email_verification') {
      let user = await this.userModel.findOne({ email, deletedAt: null }).exec();

      if (!user) {
        if (!otpRecord.pendingName || !otpRecord.pendingPasswordHash) {
          throw new BadRequestException(
            'Data pendaftaran telah kedaluwarsa. Silakan ulangi proses pendaftaran.',
          );
        }

        try {
          user = await this.userModel.create({
            name: otpRecord.pendingName,
            email,
            passwordHash: otpRecord.pendingPasswordHash,
            role: Role.User,
            isActive: true,
            emailVerified: true,
            authProvider: 'local',
            lastLoginAt: new Date(),
            lastLoginIp: meta.ipAddress ?? null,
          });

          await this.profileModel.create({
            userId: user._id,
            displayName: user.name,
            privacyConsentAt: new Date(),
          });
        } catch (err) {
          if ((err as { code?: number })?.code === 11000) {
            throw new ConflictException('Email sudah terdaftar. Silakan login ke akun Anda.');
          }
          throw err;
        }

        // Scrub sensitive pending password hash from otp_records immediately after user creation
        otpRecord.pendingPasswordHash = null;
        await otpRecord.save();
      } else {
        if (!user.isActive) {
          throw new UnauthorizedException('Akun pengguna tidak aktif.');
        }
        user.emailVerified = true;
        user.failedLoginAttempts = 0;
        user.lockUntil = null;
        user.lastLoginAt = new Date();
        user.lastLoginIp = meta.ipAddress ?? null;
        await user.save();
      }

      const sessionBundle = await this.issueSessionTokens(user, {
        deviceName: dto.deviceName || 'Mobile Device',
        platform: dto.platform || 'mobile',
        mfaVerified: false,
        meta,
      });

      await this.notificationsService.notifyUser({
        userId: user._id.toString(),
        category: NotificationCategory.Security,
        title: 'Selamat Datang di SIRAJ',
        body: 'Email Anda telah terverifikasi via OTP. Akun baru Anda berhasil dibuat dengan enkripsi Argon2id, sesi terpantau, dan audit log berantai.',
        isSensitive: false,
      });

      await this.auditService.record({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'AUTH_REGISTER',
        module: 'auth',
        resourceType: 'User',
        resourceId: user._id.toString(),
        after: { email: user.email, role: user.role, emailVerified: true },
        status: 'success',
        correlationId: meta.correlationId,
        sourceIp: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        verified: true,
        emailVerified: true,
        passwordUpdated: false,
        user: this.serializeUser(user),
        sessionId: sessionBundle.sessionId,
        tokens: sessionBundle.tokens,
      };
    }

    const user = await this.userModel.findOne({ email, isActive: true, deletedAt: null }).exec();
    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    // 1. Password Reset via OTP
    if (dto.newPassword) {
      user.passwordHash = await hashPassword(dto.newPassword);
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.emailVerified = true;
      await user.save();

      await this.sessionModel
        .updateMany(
          { userId: user._id, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' } },
        )
        .exec();

      await this.notificationsService.notifyUser({
        userId: user._id.toString(),
        category: NotificationCategory.Security,
        title: 'Kata Sandi Berhasil Diubah',
        body: 'Kata sandi akun SIRAJ Anda telah diperbarui melalui OTP email dan seluruh sesi perangkat sebelumnya dicabut.',
        isSensitive: true,
        lockScreenPreview: 'Perubahan keamanan pada akun SIRAJ Anda.',
      });

      await this.auditService.record({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'AUTH_PASSWORD_RESET_COMPLETED',
        module: 'auth',
        resourceType: 'User',
        resourceId: user._id.toString(),
        status: 'success',
        correlationId: meta.correlationId,
        sourceIp: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { verified: true, passwordUpdated: true };
    }

    // 2. Passwordless Email OTP Login
    if (otpRecord.purpose === 'login_otp') {
      user.emailVerified = true;
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.lastLoginAt = new Date();
      user.lastLoginIp = meta.ipAddress ?? null;
      await user.save();

      const sessionBundle = await this.issueSessionTokens(user, {
        deviceName: dto.deviceName || 'Mobile Device (OTP)',
        platform: dto.platform || 'mobile',
        mfaVerified: false,
        meta,
      });

      await this.auditService.record({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'AUTH_OTP_LOGIN',
        module: 'auth',
        resourceType: 'Session',
        resourceId: sessionBundle.sessionId,
        status: 'success',
        correlationId: meta.correlationId,
        sourceIp: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        verified: true,
        emailVerified: true,
        user: this.serializeUser(user),
        sessionId: sessionBundle.sessionId,
        tokens: sessionBundle.tokens,
      };
    }

    return { verified: true, passwordUpdated: false };
  }

  getAuthProvidersStatus() {
    const googleClientId = this.configService.get<string>('google.clientId')?.trim();
    const googleClientSecret = this.configService.get<string>('google.clientSecret')?.trim();
    return {
      emailPassword: true,
      emailOtpResend: this.resendMailService.isConfigured(),
      googleOAuth: Boolean(googleClientId && googleClientSecret),
    };
  }

  async buildGoogleAuthorizationUrl(requestedRedirect: string | undefined, requestOrigin: string) {
    const clientId = this.configService.get<string>('google.clientId')?.trim();
    const clientSecret = this.configService.get<string>('google.clientSecret')?.trim();
    if (!clientId || !clientSecret) {
      throw new BadRequestException(
        'Login Google belum dikonfigurasi di server. Set GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET pada Render.',
      );
    }

    const defaultMobileRedirect =
      this.configService.get<string>('google.mobileRedirect') || 'siraj://auth/google-callback';
    const safeRedirect = this.resolveAllowedMobileRedirect(requestedRedirect, defaultMobileRedirect);

    const state = crypto.randomBytes(24).toString('base64url');
    await this.oauthStateModel.create({
      tokenHash: sha256Hex(state),
      kind: 'state',
      provider: 'google',
      redirectUri: safeRedirect,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const callbackUri = this.resolveGoogleCallbackUri(requestOrigin);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleGoogleOAuthCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    requestOrigin: string;
    meta: RequestMeta;
  }): Promise<{ redirectUrl: string; ok: boolean; errorMessage?: string }> {
    const fallbackRedirect =
      this.configService.get<string>('google.mobileRedirect') || 'siraj://auth/google-callback';

    if (params.error) {
      return {
        ok: false,
        errorMessage: 'Login Google dibatalkan oleh pengguna.',
        redirectUrl: `${fallbackRedirect}?error=${encodeURIComponent(params.error)}`,
      };
    }

    if (!params.code || !params.state) {
      return {
        ok: false,
        errorMessage: 'Parameter otorisasi Google tidak lengkap.',
        redirectUrl: `${fallbackRedirect}?error=invalid_callback`,
      };
    }

    const stateDoc = await this.oauthStateModel
      .findOne({
        tokenHash: sha256Hex(params.state),
        kind: 'state',
        consumedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .exec();

    if (!stateDoc) {
      return {
        ok: false,
        errorMessage: 'Sesi otorisasi Google tidak valid atau kedaluwarsa (anti-CSRF).',
        redirectUrl: `${fallbackRedirect}?error=invalid_state`,
      };
    }

    stateDoc.consumedAt = new Date();
    await stateDoc.save();
    const targetRedirect = stateDoc.redirectUri || fallbackRedirect;

    const clientId = this.configService.get<string>('google.clientId')?.trim() || '';
    const clientSecret = this.configService.get<string>('google.clientSecret')?.trim() || '';
    const callbackUri = this.resolveGoogleCallbackUri(params.requestOrigin);

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: params.code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUri,
          grant_type: 'authorization_code',
        }).toString(),
      });

      if (!tokenRes.ok) {
        this.logger.error(`Google token exchange failed (${tokenRes.status})`);
        return {
          ok: false,
          errorMessage: 'Gagal memverifikasi kode otorisasi Google.',
          redirectUrl: `${targetRedirect}?error=token_exchange_failed`,
        };
      }

      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return {
          ok: false,
          errorMessage: 'Token akses Google tidak ditemukan.',
          redirectUrl: `${targetRedirect}?error=missing_access_token`,
        };
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });

      if (!profileRes.ok) {
        return {
          ok: false,
          errorMessage: 'Gagal mengambil profil akun Google.',
          redirectUrl: `${targetRedirect}?error=userinfo_failed`,
        };
      }

      const profile = (await profileRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      if (!profile.sub || !profile.email || !profile.email_verified) {
        return {
          ok: false,
          errorMessage: 'Email akun Google belum terverifikasi.',
          redirectUrl: `${targetRedirect}?error=email_unverified`,
        };
      }

      const user = await this.upsertGoogleUser({
        googleId: profile.sub,
        email: profile.email,
        name: profile.name || profile.email.split('@')[0],
        picture: profile.picture || null,
        meta: params.meta,
      });

      // Issue 60-second single-use ticket (NEVER expose JWT tokens directly in redirect URL)
      const ticket = crypto.randomBytes(32).toString('base64url');
      await this.oauthStateModel.create({
        tokenHash: sha256Hex(ticket),
        kind: 'ticket',
        provider: 'google',
        userId: user._id,
        expiresAt: new Date(Date.now() + 90 * 1000),
      });

      return {
        ok: true,
        redirectUrl: `${targetRedirect}?ticket=${encodeURIComponent(ticket)}`,
      };
    } catch (err) {
      this.logger.error(`Google OAuth callback error: ${(err as Error).message}`);
      return {
        ok: false,
        errorMessage: 'Terjadi kesalahan saat memproses login Google.',
        redirectUrl: `${targetRedirect}?error=oauth_error`,
      };
    }
  }

  async exchangeGoogleTicket(dto: GoogleExchangeDto, meta: RequestMeta) {
    const ticketDoc = await this.oauthStateModel
      .findOne({
        tokenHash: sha256Hex(dto.ticket),
        kind: 'ticket',
        consumedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .exec();

    if (!ticketDoc || !ticketDoc.userId) {
      throw new UnauthorizedException('Tiket login Google tidak valid atau telah kedaluwarsa.');
    }

    ticketDoc.consumedAt = new Date();
    await ticketDoc.save();

    const user = await this.userModel
      .findOne({ _id: ticketDoc.userId, isActive: true, deletedAt: null })
      .exec();

    if (!user) {
      throw new UnauthorizedException('Akun pengguna tidak aktif.');
    }

    return this.finalizeGoogleSession(user, dto.deviceName || 'Android (Google Sign-In)', dto.platform || 'android', meta);
  }

  async loginWithGoogleIdToken(dto: GoogleIdTokenDto, meta: RequestMeta) {
    const clientId = this.configService.get<string>('google.clientId')?.trim();
    if (!clientId) {
      throw new BadRequestException('GOOGLE_CLIENT_ID belum dikonfigurasi di server.');
    }

    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.idToken)}`,
    );
    if (!res.ok) {
      throw new UnauthorizedException('Google ID Token tidak valid atau kedaluwarsa.');
    }

    const payload = (await res.json()) as {
      aud?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
    };

    if (payload.aud !== clientId) {
      throw new UnauthorizedException('Google ID Token audience tidak cocok dengan aplikasi SIRAJ.');
    }
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    if (!payload.sub || !payload.email || !emailVerified) {
      throw new UnauthorizedException('Akun Google belum memiliki email terverifikasi.');
    }

    const user = await this.upsertGoogleUser({
      googleId: payload.sub,
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || null,
      meta,
    });

    return this.finalizeGoogleSession(
      user,
      dto.deviceName || 'Mobile Device (Google)',
      dto.platform || 'mobile',
      meta,
    );
  }

  private async dispatchEmailOtp(
    email: string,
    purpose: OtpEmailPurpose,
    recipientName?: string,
    pendingRegistration?: { pendingName: string; pendingPasswordHash: string },
  ) {
    const otp = generateNumericOtp(6);
    const otpHash = sha256Hex(`${email}:${otp}`);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.otpModel.create({
      email,
      otpHash,
      purpose,
      expiresAt,
      pendingName: pendingRegistration?.pendingName ?? null,
      pendingPasswordHash: pendingRegistration?.pendingPasswordHash ?? null,
    });

    return this.resendMailService.sendOtpEmail({
      to: email,
      otp,
      purpose,
      recipientName,
      expiresMinutes: 10,
    });
  }

  private async upsertGoogleUser(input: {
    googleId: string;
    email: string;
    name: string;
    picture: string | null;
    meta: RequestMeta;
  }): Promise<UserDocument> {
    const email = input.email.trim().toLowerCase();
    let user = await this.userModel
      .findOne({ $or: [{ googleId: input.googleId }, { email }], deletedAt: null })
      .exec();

    if (user) {
      if (!user.isActive) {
        throw new UnauthorizedException('Akun SIRAJ Anda sedang dinonaktifkan.');
      }
      user.googleId = input.googleId;
      user.emailVerified = true;
      user.authProvider = user.authProvider === 'local' ? 'hybrid' : user.authProvider || 'google';
      if (!user.profileImage && input.picture) {
        user.profileImage = input.picture;
      }
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.lastLoginAt = new Date();
      user.lastLoginIp = input.meta.ipAddress ?? null;
      await user.save();
      return user;
    }

    const randomSecretPassword = crypto.randomBytes(32).toString('hex') + 'Aa1!';
    const passwordHash = await hashPassword(randomSecretPassword);

    user = await this.userModel.create({
      name: input.name.trim().slice(0, 100) || 'Pengguna SIRAJ',
      email,
      passwordHash,
      role: Role.User,
      profileImage: input.picture,
      googleId: input.googleId,
      authProvider: 'google',
      isActive: true,
      emailVerified: true,
      lastLoginAt: new Date(),
      lastLoginIp: input.meta.ipAddress ?? null,
    });

    await this.profileModel.create({
      userId: user._id,
      displayName: user.name,
      privacyConsentAt: new Date(),
    });

    await this.notificationsService.notifyUser({
      userId: user._id.toString(),
      category: NotificationCategory.Security,
      title: 'Selamat Datang di SIRAJ via Google',
      body: 'Akun SIRAJ Anda berhasil dibuat dengan autentikasi Google terverifikasi dan sesi terpantau.',
      isSensitive: false,
    });

    return user;
  }

  private async finalizeGoogleSession(
    user: UserDocument,
    deviceName: string,
    platform: string,
    meta: RequestMeta,
  ) {
    const sessionBundle = await this.issueSessionTokens(user, {
      deviceName,
      platform,
      mfaVerified: false,
      meta,
    });

    await this.auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'AUTH_GOOGLE_LOGIN',
      module: 'auth',
      resourceType: 'Session',
      resourceId: sessionBundle.sessionId,
      after: { deviceName, provider: 'google' },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      user: this.serializeUser(user),
      sessionId: sessionBundle.sessionId,
      tokens: sessionBundle.tokens,
    };
  }

  private resolveGoogleCallbackUri(requestOrigin: string): string {
    const explicit = this.configService.get<string>('google.redirectUri')?.trim();
    if (explicit) return explicit;
    const publicBase = this.configService.get<string>('publicBaseUrl')?.trim() || requestOrigin;
    const apiPrefix = this.configService.get<string>('apiPrefix') || 'api';
    return `${publicBase.replace(/\/+$/, '')}/${apiPrefix}/auth/google/callback`;
  }

  private resolveAllowedMobileRedirect(requested: string | undefined, fallback: string): string {
    if (!requested) return fallback;
    if (requested.startsWith('siraj://auth/')) return requested;
    return fallback;
  }

  async listUserSessions(userId: string, currentSessionId: string) {
    const sessions = await this.sessionModel
      .find({
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastUsedAt: -1 })
      .lean()
      .exec();

    return sessions.map((s) => ({
      id: s._id.toString(),
      deviceName: s.deviceName,
      platform: s.platform,
      ipAddress: s.ipAddress,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      mfaVerified: s.mfaVerified,
      isCurrent: s._id.toString() === currentSessionId,
    }));
  }

  async revokeSessionById(
    userId: string,
    userRole: string,
    sessionId: string,
    meta: RequestMeta & { reason?: string },
  ) {
    if (!Types.ObjectId.isValid(sessionId)) {
      throw new NotFoundException('Sesi tidak ditemukan.');
    }

    const session = await this.sessionModel.findById(sessionId).exec();
    if (!session) {
      throw new NotFoundException('Sesi tidak ditemukan.');
    }

    // Strict ownership validation (PRD §8.4)
    assertOwnership(session.userId, userId, 'sesi perangkat');

    if (!session.revokedAt) {
      session.revokedAt = new Date();
      session.revokedReason = meta.reason || 'USER_REVOKED';
      await session.save();
    }

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'SESSION_REVOKED',
      module: 'auth',
      resourceType: 'Session',
      resourceId: sessionId,
      status: 'success',
      reason: meta.reason || 'User revoked device session',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async revokeAllSessions(
    userId: string,
    userRole: string,
    meta: RequestMeta & { reason?: string },
  ) {
    const now = new Date();
    const res = await this.sessionModel
      .updateMany(
        { userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: now, revokedReason: meta.reason || 'USER_REVOKED_ALL' } },
      )
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'ALL_SESSIONS_REVOKED',
      module: 'auth',
      resourceType: 'Session',
      resourceId: userId,
      after: { revokedCount: res.modifiedCount },
      status: 'success',
      reason: meta.reason || 'User logged out all devices',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { revokedCount: res.modifiedCount };
  }

  async setupMfa(userId: string) {
    const user = await this.userModel.findOne({ _id: userId, deletedAt: null }).exec();
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan.');

    const secret = generateTotpSecret();
    const encKey = this.configService.get<string>('security.dataEncryptionKey')!;
    user.mfaSecretEncrypted = encryptSensitiveField(secret, encKey);
    await user.save();

    const issuer = encodeURIComponent('SIRAJ');
    const account = encodeURIComponent(user.email);
    const otpAuthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

    return {
      secret,
      otpAuthUrl,
      message: 'Simpan secret ini pada aplikasi Authenticator Anda, lalu verifikasi kode 6 digit.',
    };
  }

  async enableMfa(userId: string, userRole: string, sessionId: string, code: string, meta: RequestMeta) {
    const user = await this.userModel
      .findOne({ _id: userId, deletedAt: null })
      .select('+mfaSecretEncrypted')
      .exec();

    if (!user || !user.mfaSecretEncrypted) {
      throw new BadRequestException('Silakan jalankan inisialisasi setup MFA terlebih dahulu.');
    }

    const encKey = this.configService.get<string>('security.dataEncryptionKey')!;
    const secret = decryptSensitiveField(user.mfaSecretEncrypted, encKey);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException('Kode MFA tidak valid.');
    }

    user.mfaEnabled = true;
    await user.save();

    await this.sessionModel
      .updateOne({ _id: new Types.ObjectId(sessionId) }, { $set: { mfaVerified: true } })
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MFA_ENABLED',
      module: 'auth',
      resourceType: 'User',
      resourceId: userId,
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { mfaEnabled: true };
  }

  private async issueSessionTokens(
    user: UserDocument,
    opts: { deviceName: string; platform: string; mfaVerified: boolean; meta: RequestMeta },
  ) {
    const accessSeconds = parseDurationSeconds(
      this.configService.get<string>('jwt.accessExpiresIn') || '15m',
      900,
    );
    const refreshSeconds = parseDurationSeconds(
      this.configService.get<string>('jwt.refreshExpiresIn') || '7d',
      604800,
    );

    const sessionId = new Types.ObjectId();
    const tokenFamilyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + refreshSeconds * 1000);

    const refreshToken = await this.jwtService.signAsync(
      {
        sub: user._id.toString(),
        sessionId: sessionId.toString(),
        familyId: tokenFamilyId,
        type: 'refresh',
        jti: crypto.randomUUID(),
      },
      {
        secret: this.configService.get<string>('jwt.refreshSecret'),
        expiresIn: refreshSeconds,
      },
    );

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user._id.toString(),
        email: user.email,
        role: user.role,
        sessionId: sessionId.toString(),
        mfaVerified: opts.mfaVerified,
      },
      {
        secret: this.configService.get<string>('jwt.accessSecret'),
        expiresIn: accessSeconds,
      },
    );

    await this.sessionModel.create({
      _id: sessionId,
      userId: user._id,
      tokenFamilyId,
      refreshTokenHash: sha256Hex(refreshToken),
      deviceName: opts.deviceName,
      platform: opts.platform,
      ipAddress: opts.meta.ipAddress ?? null,
      userAgent: opts.meta.userAgent ? opts.meta.userAgent.slice(0, 250) : null,
      mfaVerified: opts.mfaVerified,
      lastUsedAt: new Date(),
      expiresAt,
    });

    return {
      sessionId: sessionId.toString(),
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: accessSeconds,
      },
    };
  }

  private async handleFailedLogin(
    user: UserDocument,
    meta: RequestMeta,
    reason = 'INVALID_PASSWORD',
  ) {
    const maxAttempts = this.configService.get<number>('security.maxFailedLoginAttempts') || 5;
    const lockoutMinutes = this.configService.get<number>('security.lockoutDurationMinutes') || 15;

    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    let locked = false;
    if (user.failedLoginAttempts >= maxAttempts) {
      user.lockUntil = new Date(Date.now() + lockoutMinutes * 60 * 1000);
      locked = true;
    }
    await user.save();

    await this.securityService.recordEvent({
      severity: locked ? SecuritySeverity.High : SecuritySeverity.Low,
      eventType: locked ? 'ACCOUNT_LOCKED_BRUTE_FORCE' : 'LOGIN_FAILED',
      userId: user._id.toString(),
      summary: locked
        ? `Akun dikunci sementara setelah ${user.failedLoginAttempts} percobaan login gagal.`
        : `Percobaan login gagal (${reason}).`,
      details: { failedAttempts: user.failedLoginAttempts, locked },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    await this.auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      module: 'auth',
      resourceType: 'User',
      resourceId: user._id.toString(),
      status: 'failure',
      reason: locked ? 'Account temporarily locked after repeated failures' : reason,
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  private serializeUser(user: UserDocument) {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
    };
  }
}
