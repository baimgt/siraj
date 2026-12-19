import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { Public } from '../../common/decorators/public.decorator';

const MONGO_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  /**
   * Liveness probe (PRD §13.6)
   */
  @Public()
  @Get()
  check() {
    const dbState = MONGO_STATE_LABELS[this.connection.readyState] || 'unknown';
    return {
      success: true,
      service: 'siraj-backend',
      version: '1.1.0',
      phase: 'Phase 5 -- Production Ready (19 Modules Active)',
      status: dbState === 'connected' ? 'healthy' : 'degraded',
      database: {
        status: dbState,
      },
      uptimeSeconds: Math.floor(process.uptime()),
      serverTimestamp: new Date().toISOString(),
    };
  }

  /**
   * Readiness probe for container orchestrators (returns 503 if DB is not connected)
   */
  @Public()
  @Get('ready')
  ready() {
    if (this.connection.readyState !== 1) {
      throw new ServiceUnavailableException('Database belum siap menerima trafik.');
    }
    return {
      success: true,
      ready: true,
      serverTimestamp: new Date().toISOString(),
    };
  }
}
