export default () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  apiPrefix: process.env.API_PREFIX || 'api',
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(
    /\/+$/,
    '',
  ),
  mongodbUri: process.env.MONGODB_URI,
  corsOrigins: (
    process.env.CORS_ORIGINS ||
    'http://localhost:8081,http://localhost:19006,http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  mail: {
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFrom: process.env.RESEND_FROM_EMAIL || 'SIRAJ <onboarding@resend.dev>',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
    mobileRedirect: process.env.GOOGLE_MOBILE_REDIRECT || 'siraj://auth/google-callback',
  },
  payment: {
    provider: (process.env.PAYMENT_PROVIDER || 'webhook').trim().toLowerCase(),
    shopeePayGatewayUrl: (process.env.SHOPEEPAY_GATEWAY_URL || '').trim().replace(/\/+$/, ''),
    shopeePayGatewayApiKey: (process.env.SHOPEEPAY_GATEWAY_API_KEY || '').trim(),
    shopeeToken: (process.env.SHOPEE_TOKEN || process.env.SHOPEEPAY_TOKEN || '').trim(),
    qrisStatic: (process.env.QRIS_STATIC || '').trim(),
    shopeePayGatewayTimeoutMs: Number(process.env.SHOPEEPAY_GATEWAY_TIMEOUT_MS || 8000),
    shopeePayExpiryMinutes: Number(process.env.SHOPEEPAY_PAYMENT_EXPIRY_MINUTES || 15),
  },
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
  security: {
    auditHmacSecret: process.env.AUDIT_HMAC_SECRET,
    paymentWebhookSecret:
      process.env.PAYMENT_WEBHOOK_SECRET || 'dev-payment-webhook-hmac-secret-minimum-32-chars',
    dataEncryptionKey: process.env.DATA_ENCRYPTION_KEY,
    throttleTtlMs: Number(process.env.THROTTLE_TTL_MS || 60000),
    throttleLimit: Number(process.env.THROTTLE_LIMIT || 100),
    authThrottleLimit: Number(process.env.AUTH_THROTTLE_LIMIT || 10),
    maxFailedLoginAttempts: Number(process.env.MAX_FAILED_LOGIN_ATTEMPTS || 5),
    lockoutDurationMinutes: Number(process.env.LOCKOUT_DURATION_MINUTES || 15),
    maxBodySize: process.env.MAX_BODY_SIZE || '256kb',
  },
});
