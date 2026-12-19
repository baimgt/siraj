import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { validateEnv } from './config/env.validation';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { CorrelationIdInterceptor } from './common/interceptors/correlation-id.interceptor';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { StructuredLoggingInterceptor } from './common/interceptors/structured-logging.interceptor';
import { TimeoutInterceptor } from './common/interceptors/timeout.interceptor';
import { NoSqlSanitizeMiddleware } from './common/middleware/nosql-sanitize.middleware';
import {
  IdempotencyRecord,
  IdempotencyRecordSchema,
} from './common/schemas/idempotency-record.schema';
import { AuditModule } from './modules/audit/audit.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SecurityModule } from './modules/security/security.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { ZakatModule } from './modules/zakat/zakat.module';
import { FaraidhModule } from './modules/faraidh/faraidh.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { IbadahModule } from './modules/ibadah/ibadah.module';
import { AiModule } from './modules/ai/ai.module';
import { MuhasabahModule } from './modules/muhasabah/muhasabah.module';
import { SedekahModule } from './modules/sedekah/sedekah.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { GreenIslamModule } from './modules/green-islam/green-islam.module';
import { IntegrityModule } from './modules/integrity/integrity.module';
import { QuranHadithModule } from './modules/quran-hadith/quran-hadith.module';
import { HalalWakafModule } from './modules/halal-wakaf/halal-wakaf.module';
import { CommunityModule } from './modules/community/community.module';
import { FamilyFinanceModule } from './modules/family-finance/family-finance.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('mongodbUri'),
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 30000,
        autoIndex: configService.get<string>('nodeEnv') !== 'production',
        // NOTE: Do NOT enable global sanitizeFilter:true in Mongoose 9 here — it wraps
        // trusted server-side operators like { expiresAt: { $gt: new Date() } } into $eq
        // and throws CastError 500. Untrusted NoSQL injection is strictly blocked at the
        // HTTP boundary by NoSqlSanitizeMiddleware + ValidationPipe(forbidNonWhitelisted).
      }),
    }),
    MongooseModule.forFeature([
      { name: IdempotencyRecord.name, schema: IdempotencyRecordSchema },
    ]),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: configService.get<number>('security.throttleTtlMs') || 60000,
          limit: configService.get<number>('security.throttleLimit') || 100,
        },
      ],
    }),
    AuditModule,
    NotificationsModule,
    SecurityModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    DashboardModule,
    HealthModule,
    ZakatModule,
    FaraidhModule,
    AccountingModule,
    IbadahModule,
    AiModule,
    MuhasabahModule,
    SedekahModule,
    ModerationModule,
    GreenIslamModule,
    IntegrityModule,
    QuranHadithModule,
    HalalWakafModule,
    CommunityModule,
    FamilyFinanceModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: CorrelationIdInterceptor },
    { provide: APP_INTERCEPTOR, useClass: StructuredLoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(NoSqlSanitizeMiddleware).forRoutes('*');
  }
}
