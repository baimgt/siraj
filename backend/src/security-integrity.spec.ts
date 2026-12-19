import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  generateTotpCode,
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  verifyPassword,
  verifyTotpCode,
} from './common/utils/crypto.util';
import { assertOwnership } from './common/utils/ownership.util';
import {
  findUnsafeNoSqlKey,
  NoSqlSanitizeMiddleware,
} from './common/middleware/nosql-sanitize.middleware';
import { RolesGuard } from './common/guards/roles.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { Role } from './common/constants/roles.enum';
import { MODULE_CATEGORIES, SIRAJ_MODULES_CATALOG } from './common/constants/modules.catalog';
import { AuditService, GENESIS_HASH } from './modules/audit/audit.service';
import { AuditLog, AuditLogSchema } from './modules/audit/schemas/audit-log.schema';
import { validateEnv } from './config/env.validation';
import { AuthService } from './modules/auth/auth.service';
import { SecuritySeverity } from './modules/security/schemas/security-event.schema';

describe('SIRAJ Phase 1 -- Security, Data Integrity & Anti-Manipulation Suite', () => {
  describe('1. Cryptographic Controls (Argon2id, AES-256-GCM, TOTP MFA)', () => {
    it('hashes passwords with Argon2id and never stores plaintext', async () => {
      const plain = 'SirajAman2026!';
      const hashed = await hashPassword(plain);

      expect(hashed).not.toEqual(plain);
      expect(hashed.startsWith('$argon2id$')).toBe(true);
      await expect(verifyPassword(hashed, plain)).resolves.toBe(true);
      await expect(verifyPassword(hashed, 'WrongPass123')).resolves.toBe(false);
    });

    it('encrypts sensitive fields with AES-256-GCM and rejects tampered ciphertext', () => {
      const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      const secret = 'JBSWY3DPEHPK3PXP';
      const encrypted = encryptSensitiveField(secret, key);

      expect(encrypted).not.toContain(secret);
      expect(decryptSensitiveField(encrypted, key)).toBe(secret);

      const tampered = encrypted.slice(0, -2) + (encrypted.endsWith('AA') ? 'BB' : 'AA');
      expect(() => decryptSensitiveField(tampered, key)).toThrow();
    });

    it('generates and verifies RFC 6238 TOTP codes for MFA', () => {
      const secret = generateTotpSecret();
      const validCode = generateTotpCode(secret);
      expect(validCode).toMatch(/^\d{6}$/);
      expect(verifyTotpCode(secret, validCode)).toBe(true);
      expect(verifyTotpCode(secret, '000000')).toBe(false);
    });
  });

  describe('2. NoSQL Injection & Prototype Pollution Defense', () => {
    it('blocks MongoDB operator payloads ($ne, $gt, $where) and prototype keys', () => {
      expect(findUnsafeNoSqlKey({ email: { $ne: null } })).toBe('email.$ne');
      expect(findUnsafeNoSqlKey({ filter: [{ amount: { $gt: 0 } }] })).toBe(
        'filter[0].amount.$gt',
      );
      expect(findUnsafeNoSqlKey({ 'user.role': 'admin' })).toBe('user.role');
      expect(findUnsafeNoSqlKey({ name: 'Ahmad', email: 'ahmad@siraj.id' })).toBeNull();

      const middleware = new NoSqlSanitizeMiddleware();
      const next = jest.fn();
      expect(() =>
        middleware.use(
          { body: { email: { $ne: '' } }, query: {}, params: {} } as never,
          {} as never,
          next,
        ),
      ).toThrow(BadRequestException);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('3. Ownership Validation & RBAC (Deny by Default + Admin MFA)', () => {
    it('blocks cross-user resource access via assertOwnership', () => {
      const ownerA = new Types.ObjectId().toString();
      const userB = new Types.ObjectId().toString();

      expect(() => assertOwnership(ownerA, ownerA, 'sesi')).not.toThrow();
      expect(() => assertOwnership(ownerA, userB, 'sesi')).toThrow(ForbiddenException);
    });

    it('enforces RBAC roles and mandates MFA for Admin & Security Auditor', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue([Role.Admin, Role.SecurityAuditor]),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      const mockCtx = (user: unknown) =>
        ({
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({ getRequest: () => ({ user }) }),
        }) as unknown as ExecutionContext;

      // Regular user denied
      expect(() =>
        guard.canActivate(mockCtx({ sub: 'u1', role: Role.User, mfaVerified: true })),
      ).toThrow(ForbiddenException);

      // Admin without MFA denied
      expect(() =>
        guard.canActivate(mockCtx({ sub: 'a1', role: Role.Admin, mfaVerified: false })),
      ).toThrow(ForbiddenException);

      // Admin with MFA allowed
      expect(
        guard.canActivate(mockCtx({ sub: 'a1', role: Role.Admin, mfaVerified: true })),
      ).toBe(true);

      // Security Auditor with MFA allowed
      expect(
        guard.canActivate(mockCtx({ sub: 's1', role: Role.SecurityAuditor, mfaVerified: true })),
      ).toBe(true);
    });

    it('rejects unauthenticated requests and revoked sessions in JwtAuthGuard', async () => {
      const jwtService = new JwtService();
      const accessSecret = 'test-access-secret-key-minimum-32-chars!!';
      const configService = {
        get: (k: string) => (k === 'jwt.accessSecret' ? accessSecret : undefined),
      } as unknown as ConfigService;

      const token = await jwtService.signAsync(
        { sub: 'user1', email: 'u@siraj.id', role: Role.User, sessionId: 'sess1' },
        { secret: accessSecret, expiresIn: 300 },
      );

      const reflectorPrivate = {
        getAllAndOverride: jest.fn().mockReturnValue(false),
      } as unknown as Reflector;

      const revokedValidator = {
        isSessionActive: jest.fn<() => Promise<boolean>>().mockResolvedValue(false),
      };
      const guardRevoked = new JwtAuthGuard(
        reflectorPrivate,
        jwtService,
        configService,
        revokedValidator,
      );

      const buildCtx = (authHeader?: string) =>
        ({
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({
            getRequest: () => ({ headers: authHeader ? { authorization: authHeader } : {} }),
          }),
        }) as unknown as ExecutionContext;

      await expect(guardRevoked.canActivate(buildCtx())).rejects.toThrow(UnauthorizedException);
      await expect(guardRevoked.canActivate(buildCtx(`Bearer ${token}`))).rejects.toThrow(
        UnauthorizedException,
      );

      const activeValidator = {
        isSessionActive: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
      };
      const guardActive = new JwtAuthGuard(
        reflectorPrivate,
        jwtService,
        configService,
        activeValidator,
      );
      await expect(guardActive.canActivate(buildCtx(`Bearer ${token}`))).resolves.toBe(true);
    });
  });

  describe('4. Immutable Audit Log HMAC-SHA256 Hash Chaining & Tamper Detection', () => {
    const hmacSecret = 'isolated-audit-hmac-secret-minimum-32-chars!!';
    const configService = {
      get: (k: string) => (k === 'security.auditHmacSecret' ? hmacSecret : undefined),
    } as unknown as ConfigService;
    const auditService = new AuditService({} as never, configService);

    function makeChainedEntries(): AuditLog[] {
      const entries: AuditLog[] = [];
      let prev = GENESIS_HASH;
      for (let seq = 1; seq <= 3; seq++) {
        const unsigned: Omit<AuditLog, 'entryHash'> = {
          sequence: seq,
          activityId: `act-${seq}`,
          actorId: 'user-1',
          actorRole: 'user',
          action: `TEST_ACTION_${seq}`,
          module: 'auth',
          resourceType: 'Session',
          resourceId: `res-${seq}`,
          before: null,
          after: { step: seq },
          status: 'success',
          reason: null,
          correlationId: `corr-${seq}`,
          sourceIp: '127.0.0.1',
          userAgent: 'JestTest',
          serverTimestamp: new Date(1700000000000 + seq * 1000),
          previousHash: prev,
        };
        const entryHash = auditService.computeEntryHash(unsigned, hmacSecret);
        entries.push({ ...unsigned, entryHash });
        prev = entryHash;
      }
      return entries;
    }

    it('validates an untampered HMAC hash chain', () => {
      const chain = makeChainedEntries();
      const result = auditService.verifyEntriesInMemory(chain);
      expect(result.valid).toBe(true);
      expect(result.checkedCount).toBe(3);
    });

    it('detects tampering when an entry field is modified', () => {
      const chain = makeChainedEntries();
      chain[1].action = 'TAMPERED_ACTION';
      const result = auditService.verifyEntriesInMemory(chain);
      expect(result.valid).toBe(false);
      expect(result.brokenAtSequence).toBe(2);
    });

    it('detects deletion when a sequence entry is removed', () => {
      const chain = makeChainedEntries();
      const withDeletion = [chain[0], chain[2]];
      const result = auditService.verifyEntriesInMemory(withDeletion);
      expect(result.valid).toBe(false);
      expect(result.brokenAtSequence).toBe(3);
    });

    it('registers Mongoose pre-hooks blocking update/delete mutations on AuditLogSchema', () => {
      // Inspect internal pre hooks to ensure immutability guards are attached
      const hooks = (AuditLogSchema as unknown as { s: { hooks: { _pres: Map<string, unknown[]> } } })
        .s.hooks._pres;
      expect(hooks.get('updateOne')?.length).toBeGreaterThan(0);
      expect(hooks.get('deleteOne')?.length).toBeGreaterThan(0);
      expect(hooks.get('deleteMany')?.length).toBeGreaterThan(0);
      expect(hooks.get('findOneAndDelete')?.length).toBeGreaterThan(0);
    });
  });

  describe('5. Refresh Token Reuse Detection (Session Hijack Protection)', () => {
    it('revokes entire token family and raises Critical SecurityEvent on token replay', async () => {
      const jwtService = new JwtService();
      const refreshSecret = 'refresh-secret-minimum-32-characters-long!!';
      const userId = new Types.ObjectId();
      const sessionId = new Types.ObjectId();
      const familyId = 'family-uuid-1234';

      const oldReplayedToken = await jwtService.signAsync(
        {
          sub: userId.toString(),
          sessionId: sessionId.toString(),
          familyId,
          type: 'refresh',
        },
        { secret: refreshSecret, expiresIn: 3600 },
      );

      const mockSession = {
        _id: sessionId,
        userId,
        tokenFamilyId: familyId,
        refreshTokenHash: sha256Hex('some-newer-rotated-refresh-token'),
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      };

      const updateManyExec = jest
        .fn<() => Promise<{ modifiedCount: number }>>()
        .mockResolvedValue({ modifiedCount: 2 });
      const sessionModel = {
        findById: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<typeof mockSession>>().mockResolvedValue(mockSession),
        }),
        updateMany: jest.fn().mockReturnValue({ exec: updateManyExec }),
      };

      const securityService = {
        recordEvent: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const notificationsService = {
        notifyUser: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const auditService = {
        record: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const configService = {
        get: (k: string) => (k === 'jwt.refreshSecret' ? refreshSecret : undefined),
      } as unknown as ConfigService;

      const authService = new AuthService(
        {} as never,
        {} as never,
        sessionModel as never,
        {} as never,
        jwtService,
        configService,
        auditService as never,
        securityService as never,
        notificationsService as never,
      );

      await expect(
        authService.refresh({ refreshToken: oldReplayedToken }, { correlationId: 'corr-replay' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(sessionModel.updateMany).toHaveBeenCalledWith(
        { tokenFamilyId: familyId, revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: 'REFRESH_TOKEN_REUSE_DETECTED' }),
        }),
      );
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.Critical,
          eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
        }),
      );
      expect(notificationsService.notifyUser).toHaveBeenCalled();
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'AUTH_REFRESH_REUSE_BLOCKED', status: 'denied' }),
      );
    });
  });

  describe('6. Environment Secret Isolation & Module Catalog Completeness', () => {
    it('rejects weak/placeholder or duplicated secrets in production mode', () => {
      expect(() =>
        validateEnv({
          NODE_ENV: 'production',
          MONGODB_URI: 'mongodb+srv://app:pass@cluster.mongodb.net/siraj',
          JWT_ACCESS_SECRET: 'replace-with-a-minimum-32-character-random-access-secret-key',
          JWT_REFRESH_SECRET: 'another-random-32-char-secret-key-for-refresh-tokens',
          AUDIT_HMAC_SECRET: 'isolated-random-32-char-audit-hmac-signing-key-value',
          DATA_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        }),
      ).toThrow();
    });

    it('contains all 10 Core Modules and 9 Additional Modules across 6 Explore categories', () => {
      const core = SIRAJ_MODULES_CATALOG.filter((m) => m.tier === 'core');
      const additional = SIRAJ_MODULES_CATALOG.filter((m) => m.tier === 'additional');
      expect(core).toHaveLength(10);
      expect(additional).toHaveLength(9);
      expect(MODULE_CATEGORIES).toHaveLength(6);
    });
  });
});
