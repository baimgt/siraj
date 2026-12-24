import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { Profile, ProfileDocument } from './schemas/profile.schema';
import { RoleRecord, RoleRecordDocument } from './schemas/role.schema';
import { DEFAULT_ROLE_DEFINITIONS } from '../../common/constants/roles.enum';
import { AuditService } from '../audit/audit.service';
import { Session, SessionDocument } from '../auth/schemas/session.schema';
import { UpdateProfileDto } from './dto/users.dto';
import { verifyPassword } from '../../common/utils/crypto.util';
import { validateUploadedFile } from '../../common/utils/file-security.util';
import { CloudinaryService } from './cloudinary.service';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Profile.name) private readonly profileModel: Model<ProfileDocument>,
    @InjectModel(RoleRecord.name) private readonly roleModel: Model<RoleRecordDocument>,
    @InjectModel(Session.name) private readonly sessionModel: Model<SessionDocument>,
    private readonly auditService: AuditService,
    @Optional() private readonly cloudinaryService?: CloudinaryService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const def of DEFAULT_ROLE_DEFINITIONS) {
        await this.roleModel
          .updateOne({ code: def.code }, { $setOnInsert: def }, { upsert: true })
          .exec();
      }
    } catch (err) {
      this.logger.warn(`Skipping role seed (DB may be disconnected): ${(err as Error).message}`);
    }
  }

  async getProfile(userId: string) {
    const [user, profile] = await Promise.all([
      this.userModel.findOne({ _id: userId, deletedAt: null }).lean().exec(),
      this.profileModel.findOne({ userId: new Types.ObjectId(userId) }).lean().exec(),
    ]);

    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage,
      emailVerified: user.emailVerified,
      authProvider: user.authProvider || 'local',
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: (user as unknown as { createdAt?: Date }).createdAt,
      profile: profile
        ? {
            displayName: profile.displayName || user.name,
            phone: profile.phone,
            bio: profile.bio,
            preferences: profile.preferences,
            privacyConsentAt: profile.privacyConsentAt,
          }
        : null,
    };
  }

  async updateProfile(
    userId: string,
    userRole: string,
    dto: UpdateProfileDto,
    meta: { correlationId?: string; ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.userModel.findOne({ _id: userId, deletedAt: null }).exec();
    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    let profile = await this.profileModel.findOne({ userId: user._id }).exec();
    if (!profile) {
      profile = await this.profileModel.create({
        userId: user._id,
        displayName: user.name,
      });
    }

    const before = {
      name: user.name,
      displayName: profile.displayName,
      phone: profile.phone,
      bio: profile.bio,
      preferences: profile.preferences,
    };

    if (dto.name !== undefined) {
      user.name = dto.name;
      await user.save();
    }

    if (dto.displayName !== undefined) profile.displayName = dto.displayName;
    if (dto.phone !== undefined) profile.phone = dto.phone;
    if (dto.bio !== undefined) profile.bio = dto.bio;
    if (dto.preferences) {
      profile.preferences = {
        ...profile.preferences,
        ...dto.preferences,
      };
    }

    await profile.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'PROFILE_UPDATED',
      module: 'users',
      resourceType: 'Profile',
      resourceId: profile._id.toString(),
      before,
      after: {
        name: user.name,
        displayName: profile.displayName,
        phone: profile.phone,
        bio: profile.bio,
        preferences: profile.preferences,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getProfile(userId);
  }

  async uploadAvatar(
    userId: string,
    userRole: string,
    imageDataUrl: string,
    meta: { correlationId?: string; ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.userModel.findOne({ _id: userId, deletedAt: null }).exec();
    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      (imageDataUrl || '').trim(),
    );
    if (!match) {
      throw new BadRequestException(
        'Format foto tidak valid. Gunakan gambar JPEG, PNG, atau WebP.',
      );
    }

    const mimeType = match[1];
    const cleanBase64 = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    const MAX_AVATAR_BYTES = 180 * 1024;
    if (buffer.length > MAX_AVATAR_BYTES) {
      throw new BadRequestException(
        'Ukuran foto profil maksimal 180 KB setelah kompresi.',
      );
    }

    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const validated = validateUploadedFile({
      originalName: `avatar.${extMap[mimeType] || 'jpg'}`,
      mimeType,
      buffer,
    });

    const canonicalDataUrl = `data:${validated.mimeType};base64,${buffer.toString('base64')}`;
    let storage: 'cloudinary' | 'inline_db' = 'inline_db';
    if (this.cloudinaryService?.isConfigured()) {
      const uploaded = await this.cloudinaryService.uploadAvatar(userId, canonicalDataUrl);
      user.profileImage = uploaded.secureUrl;
      storage = 'cloudinary';
    } else {
      user.profileImage = canonicalDataUrl;
    }
    await user.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'PROFILE_AVATAR_UPDATED',
      module: 'users',
      resourceType: 'User',
      resourceId: userId,
      after: { mimeType: validated.mimeType, sizeBytes: validated.sizeBytes, storage },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getProfile(userId);
  }

  async removeAvatar(
    userId: string,
    userRole: string,
    meta: { correlationId?: string; ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.userModel.findOne({ _id: userId, deletedAt: null }).exec();
    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    if (this.cloudinaryService?.isConfigured()) {
      await this.cloudinaryService.deleteAvatar(userId);
    }
    user.profileImage = null;
    await user.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'PROFILE_AVATAR_REMOVED',
      module: 'users',
      resourceType: 'User',
      resourceId: userId,
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getProfile(userId);
  }

  async getSecurityOverview(userId: string, currentSessionId: string) {
    const user = await this.userModel.findOne({ _id: userId, deletedAt: null }).lean().exec();
    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    const activeSessions = await this.sessionModel
      .find({
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastUsedAt: -1 })
      .lean()
      .exec();

    return {
      mfaEnabled: user.mfaEnabled,
      emailVerified: user.emailVerified,
      role: user.role,
      lastLoginAt: user.lastLoginAt,
      activeSessionsCount: activeSessions.length,
      sessions: activeSessions.map((s) => ({
        id: s._id.toString(),
        deviceName: s.deviceName,
        platform: s.platform,
        ipAddress: s.ipAddress,
        lastUsedAt: s.lastUsedAt,
        expiresAt: s.expiresAt,
        isCurrent: s._id.toString() === currentSessionId,
      })),
      protections: {
        passwordHashing: 'Argon2id',
        sessionTokenRotation: true,
        auditLogging: 'HMAC-SHA256 Hash Chained',
        dataEncryption: 'AES-256-GCM',
      },
    };
  }

  async exportPersonalData(
    userId: string,
    userRole: string,
    meta: { correlationId?: string; ipAddress?: string; userAgent?: string },
  ) {
    const profileData = await this.getProfile(userId);
    const activities = await this.auditService.findUserActivity(userId, { page: 1, limit: 50 });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'PERSONAL_DATA_EXPORTED',
      module: 'users',
      resourceType: 'User',
      resourceId: userId,
      status: 'success',
      reason: 'UU PDP Data Portability Request',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      exportedAt: new Date().toISOString(),
      standard: 'SIRAJ Data Portability Export (UU PDP)',
      account: profileData,
      recentActivities: activities.items,
    };
  }

  async deleteAccount(
    userId: string,
    userRole: string,
    password: string,
    reason: string | undefined,
    meta: { correlationId?: string; ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.userModel
      .findOne({ _id: userId, deletedAt: null })
      .select('+passwordHash')
      .exec();

    if (!user) {
      throw new NotFoundException('Akun pengguna tidak ditemukan.');
    }

    if (user.authProvider === 'google') {
      const normalized = password.trim().toLowerCase();
      if (normalized !== 'hapus' && normalized !== user.email.toLowerCase()) {
        throw new BadRequestException(
          'Untuk akun Google, ketik "HAPUS" atau alamat email Anda untuk mengonfirmasi penghapusan akun.',
        );
      }
    } else {
      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) {
        // Use 400 BadRequest (not 401) so client doesn't misinterpret wrong confirmation password as expired JWT session
        throw new BadRequestException('Kata sandi konfirmasi tidak sesuai.');
      }
    }

    // Soft-delete + PII anonymization (preserving audit trail integrity per PRD §8.18)
    if (this.cloudinaryService?.isConfigured()) {
      await this.cloudinaryService.deleteAvatar(userId);
    }
    const now = new Date();
    user.isActive = false;
    user.deletedAt = now;
    user.name = 'Deleted User';
    user.email = `deleted_${user._id.toString()}@anonymized.siraj.local`;
    user.googleId = null;
    user.profileImage = null;
    user.mfaEnabled = false;
    user.mfaSecretEncrypted = null;
    await user.save();

    await this.profileModel
      .updateOne(
        { userId: user._id },
        { $set: { displayName: 'Deleted User', phone: null, bio: null } },
      )
      .exec();

    await this.sessionModel
      .updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: 'ACCOUNT_DELETED' } },
      )
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'ACCOUNT_DELETED_AND_ANONYMIZED',
      module: 'users',
      resourceType: 'User',
      resourceId: userId,
      status: 'success',
      reason: reason || 'User requested account deletion',
      correlationId: meta.correlationId,
      sourceIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { deletedAt: now.toISOString() };
  }
}
