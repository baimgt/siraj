import * as dns from 'dns';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

// Workaround for Windows PCs where Node's c-ares resolver defaults to loopback (127.0.0.1),
// causing `mongodb+srv://` lookups to fail with querySrv ECONNREFUSED.
if (dns.getServers().every((server) => server === '127.0.0.1' || server === '::1')) {
  dns.setServers(['1.1.1.1', '8.8.8.8']);
}

async function bootstrap() {
  const logger = new Logger('SIRAJBootstrap');
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Trust Railway / PaaS HTTPS reverse proxy headers (X-Forwarded-For, X-Forwarded-Proto)
  const expressApp = app.getHttpAdapter().getInstance() as { set?: (k: string, v: unknown) => void };
  expressApp.set?.('trust proxy', 1);

  const port = configService.get<number>('port') || 3000;
  const apiPrefix = configService.get<string>('apiPrefix') || 'api';
  const corsOrigins = configService.get<string[]>('corsOrigins') || [];
  const maxBodySize = configService.get<string>('security.maxBodySize') || '256kb';

  // Security headers (PRD §8.13)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );

  // Request size limits (PRD §8.13)
  app.use(json({ limit: maxBodySize }));
  app.use(urlencoded({ extended: true, limit: maxBodySize }));

  // Restricted CORS
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow native mobile requests without Origin header or explicitly whitelisted origins
      if (!origin || corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin tidak diizinkan oleh kebijakan CORS SIRAJ.'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'Idempotency-Key'],
    exposedHeaders: ['X-Correlation-Id', 'X-Idempotent-Replayed'],
  });

  // Strict server-side input validation (PRD §8.2)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  app.setGlobalPrefix(apiPrefix);
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.log(`SIRAJ Backend API listening on http://0.0.0.0:${port}/${apiPrefix}`);
}

bootstrap();
