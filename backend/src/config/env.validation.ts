import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum PaymentProvider {
  Webhook = 'webhook',
  ShopeePayGateway = 'shopeepay_gateway',
}

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Staging = 'staging',
  Production = 'production',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  @IsOptional()
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  @IsOptional()
  API_PREFIX: string = 'api';

  @IsString()
  @MinLength(10)
  MONGODB_URI!: string;

  @IsString()
  @IsOptional()
  CORS_ORIGINS: string = 'http://localhost:8081,http://localhost:19006';

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_ACCESS_EXPIRES_IN: string = '15m';

  @IsString()
  @MinLength(32)
  JWT_REFRESH_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_REFRESH_EXPIRES_IN: string = '7d';

  @IsString()
  @MinLength(32)
  AUDIT_HMAC_SECRET!: string;

  @IsString()
  @MinLength(32)
  @IsOptional()
  PAYMENT_WEBHOOK_SECRET: string = 'dev-payment-webhook-hmac-secret-minimum-32-chars';

  @IsString()
  @Matches(/^[0-9a-fA-F]{64}$/, {
    message: 'DATA_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)',
  })
  DATA_ENCRYPTION_KEY!: string;

  @IsInt()
  @Min(1000)
  @IsOptional()
  THROTTLE_TTL_MS: number = 60000;

  @IsInt()
  @Min(1)
  @IsOptional()
  THROTTLE_LIMIT: number = 100;

  @IsInt()
  @Min(1)
  @IsOptional()
  AUTH_THROTTLE_LIMIT: number = 10;

  @IsInt()
  @Min(3)
  @IsOptional()
  MAX_FAILED_LOGIN_ATTEMPTS: number = 5;

  @IsInt()
  @Min(1)
  @IsOptional()
  LOCKOUT_DURATION_MINUTES: number = 15;

  @IsString()
  @IsOptional()
  MAX_BODY_SIZE: string = '256kb';

  @IsString()
  @IsOptional()
  GEMINI_API_KEY?: string;

  @IsString()
  @IsOptional()
  GEMINI_MODEL?: string;

  @IsString()
  @IsOptional()
  PUBLIC_BASE_URL?: string;

  @IsString()
  @IsOptional()
  RESEND_API_KEY?: string;

  @IsString()
  @IsOptional()
  RESEND_FROM_EMAIL?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_SECRET?: string;

  @IsString()
  @IsOptional()
  GOOGLE_REDIRECT_URI?: string;

  @IsString()
  @IsOptional()
  GOOGLE_MOBILE_REDIRECT?: string;

  @IsEnum(PaymentProvider)
  @IsOptional()
  PAYMENT_PROVIDER: PaymentProvider = PaymentProvider.Webhook;

  @IsString()
  @IsOptional()
  SHOPEEPAY_GATEWAY_URL?: string;

  @IsString()
  @IsOptional()
  SHOPEEPAY_GATEWAY_API_KEY?: string;

  @IsString()
  @IsOptional()
  SHOPEE_TOKEN?: string;

  @IsString()
  @IsOptional()
  QRIS_STATIC?: string;

  @IsInt()
  @Min(1000)
  @Max(30000)
  @IsOptional()
  SHOPEEPAY_GATEWAY_TIMEOUT_MS: number = 8000;

  @IsInt()
  @Min(5)
  @Max(60)
  @IsOptional()
  SHOPEEPAY_PAYMENT_EXPIRY_MINUTES: number = 15;

  @IsString()
  @IsOptional()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_KEY?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_SECRET?: string;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const normalized: Record<string, unknown> = { ...config };
  const intKeys = [
    'PORT',
    'THROTTLE_TTL_MS',
    'THROTTLE_LIMIT',
    'AUTH_THROTTLE_LIMIT',
    'MAX_FAILED_LOGIN_ATTEMPTS',
    'LOCKOUT_DURATION_MINUTES',
    'SHOPEEPAY_GATEWAY_TIMEOUT_MS',
    'SHOPEEPAY_PAYMENT_EXPIRY_MINUTES',
  ];
  for (const key of intKeys) {
    if (normalized[key] !== undefined && normalized[key] !== '') {
      normalized[key] = Number(normalized[key]);
    }
  }

  const validated = plainToInstance(EnvironmentVariables, normalized, {
    enableImplicitConversion: false,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid SIRAJ backend environment configuration: ${details}`);
  }

  if (validated.NODE_ENV === NodeEnv.Production) {
    const placeholders = ['replace-with', 'changeme', 'secret-key'];
    const secretsToCheck = [
      validated.JWT_ACCESS_SECRET,
      validated.JWT_REFRESH_SECRET,
      validated.AUDIT_HMAC_SECRET,
    ];
    for (const secret of secretsToCheck) {
      if (placeholders.some((p) => secret.toLowerCase().includes(p))) {
        throw new Error(
          'Production environment cannot boot with placeholder secrets. Use a Secret Manager / KMS.',
        );
      }
    }
    if (validated.JWT_ACCESS_SECRET === validated.JWT_REFRESH_SECRET) {
      throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct.');
    }
    if (validated.AUDIT_HMAC_SECRET === validated.JWT_ACCESS_SECRET) {
      throw new Error('AUDIT_HMAC_SECRET must be isolated from JWT secrets.');
    }
  }

  if (validated.SHOPEEPAY_GATEWAY_URL) {
    let parsed: URL;
    try {
      parsed = new URL(validated.SHOPEEPAY_GATEWAY_URL);
    } catch {
      throw new Error('SHOPEEPAY_GATEWAY_URL must be a valid URL.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('SHOPEEPAY_GATEWAY_URL must use http:// or https://.');
    }
    if (validated.NODE_ENV === NodeEnv.Production && parsed.protocol !== 'https:') {
      throw new Error('SHOPEEPAY_GATEWAY_URL must use https:// in production.');
    }
  }

  return validated;
}
