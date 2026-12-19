import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

export const SESSION_VALIDATOR_TOKEN = 'SIRAJ_SESSION_VALIDATOR';

export interface SessionValidator {
  isSessionActive(userId: string, sessionId: string): Promise<boolean>;
}

/**
 * Global JWT Authentication Guard (PRD §8.11 & §8.12: Deny by Default)
 * Every endpoint requires a valid, non-revoked access token unless explicitly marked @Public().
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Optional()
    @Inject(SESSION_VALIDATOR_TOKEN)
    private readonly sessionValidator?: SessionValidator,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractBearerToken(request);

    if (isPublic) {
      if (token) {
        try {
          const payload = await this.jwtService.verifyAsync<AuthenticatedUser>(token, {
            secret: this.configService.get<string>('jwt.accessSecret'),
          });
          if (payload?.sub && payload?.sessionId) {
            const active = this.sessionValidator
              ? await this.sessionValidator.isSessionActive(payload.sub, payload.sessionId)
              : true;
            if (active) {
              request.user = payload;
            }
          }
        } catch {
          // Ignore invalid optional token on public route; proceed as guest
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException('Autentikasi diperlukan untuk mengakses layanan ini.');
    }

    try {
      const payload = await this.jwtService.verifyAsync<AuthenticatedUser>(token, {
        secret: this.configService.get<string>('jwt.accessSecret'),
      });

      if (!payload?.sub || !payload?.sessionId) {
        throw new UnauthorizedException('Token sesi tidak valid.');
      }

      if (this.sessionValidator) {
        const active = await this.sessionValidator.isSessionActive(payload.sub, payload.sessionId);
        if (!active) {
          throw new UnauthorizedException('Sesi Anda telah dicabut atau berakhir. Silakan login kembali.');
        }
      }

      request.user = payload;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException('Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.');
    }
  }

  private extractBearerToken(request: Request): string | undefined {
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') return undefined;
    const [scheme, token] = authHeader.split(' ');
    return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
  }
}
