import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../constants/roles.enum';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

/**
 * RBAC Guard (PRD §2.3 & §8.12: Least Privilege + Deny by Default)
 * Enforces explicit role checks and requires MFA verification for privileged Admin/Auditor roles.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user || !user.role || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Anda tidak memiliki hak akses untuk melakukan tindakan ini.');
    }

    if (
      (user.role === Role.Admin || user.role === Role.SecurityAuditor) &&
      user.mfaVerified !== true
    ) {
      throw new ForbiddenException(
        'Verifikasi Multi-Factor Authentication (MFA) wajib aktif untuk akses peran administratif.',
      );
    }

    return true;
  }
}
