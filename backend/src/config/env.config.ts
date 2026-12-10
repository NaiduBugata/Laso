import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production', 'staging']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_API_URL: z.string().default('http://localhost:3000'),
  PUBLIC_APP_URL: z.string().default('laso://'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:8081,http://10.0.2.2:3000'),

  MONGODB_URI: z.string().min(10, 'MONGODB_URI is required'),
  MONGODB_DB_NAME: z.string().min(1).default('laso_dev'),

  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  ENABLE_WORKERS: z.string().default('true').transform((v) => v === 'true'),

  JWT_ALGORITHM: z.enum(['EdDSA', 'RS256']).default('EdDSA'),
  JWT_ISSUER: z.string().default('https://api.laso.bt'),
  JWT_AUDIENCE: z.string().default('laso-platform'),
  JWT_PRIVATE_KEY_PEM: z.string().optional(),
  JWT_PUBLIC_KEY_PEM: z.string().optional(),
  JWT_PRIVATE_KEY_PATH: z.string().default('./keys/jwt-private.pem'),
  JWT_PUBLIC_KEY_PATH: z.string().default('./keys/jwt-public.pem'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL: z.string().default('30d'),

  OTP_HMAC_SECRET: z.string().min(16, 'OTP_HMAC_SECRET must be >= 16 chars'),
  TEST_OTP_MODE: z.string().default('false').transform((v) => v === 'true'),
  TEST_OTP_FIXED_CODE: z.string().optional(),

  SMS_PROVIDER: z.enum(['test', 'twilio', 'msg91', 'disabled']).default('test'),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_ID: z.string().default('LASO'),

  MAPS_PROVIDER: z.enum(['google', 'fallback', 'mock']).default('fallback'),
  ROUTES_PROVIDER: z.enum(['google', 'fallback', 'mock']).default('fallback'),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional(),
  GOOGLE_MAPS_REGION: z.string().default('BT'),
  GOOGLE_MAPS_LANGUAGE: z.string().default('en'),
  GOOGLE_MAPS_TRAFFIC_AWARE: z.string().default('false').transform((v) => v === 'true'),
  GOOGLE_MAPS_DAILY_QUOTA_LIMIT: z.coerce.number().int().positive().default(5000),
  GOOGLE_MAPS_USER_RPM_LIMIT: z.coerce.number().int().positive().default(30),
  GOOGLE_MAPS_TIMEOUT_MS: z.coerce.number().int().positive().default(4500),
  GOOGLE_MAPS_SHORTLIST_LIMIT: z.coerce.number().int().min(1).max(25).default(5),
  MAPS_ALLOW_FALLBACK_ON_ERROR: z.string().default('true').transform((v) => v === 'true'),

  PAYMENT_PROVIDER: z.enum(['sandbox', 'razorpay', 'stripe', 'rma']).default('sandbox'),
  PAYMENT_API_KEY: z.string().optional(),
  PAYMENT_API_SECRET: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().default('sandbox-webhook-secret'),

  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_REGION: z.string().default('ap-south-1'),
  STORAGE_BUCKET: z.string().default('laso-dev'),
  STORAGE_ACCESS_KEY: z.string().optional(),
  STORAGE_SECRET_KEY: z.string().optional(),

  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CREDENTIALS_PATH: z.string().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),

  CALLING_PROVIDER: z.enum(['disabled', 'twilio_proxy', 'test']).default('disabled'),
  CALLING_API_KEY: z.string().optional(),

  OTEL_SERVICE_NAME: z.string().default('laso-backend'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type AppEnv = z.infer<typeof envSchema> & {
  jwtPrivateKey: string;
  jwtPublicKey: string;
  allowedOriginsList: string[];
};

let cachedEnv: AppEnv | null = null;

function resolveKey(pemValue?: string, filePath?: string): string {
  if (pemValue && pemValue.trim().length > 0) {
    return pemValue.replace(/\\n/g, '\n');
  }
  if (filePath) {
    const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
    if (fs.existsSync(resolved)) {
      return fs.readFileSync(resolved, 'utf8');
    }
  }
  throw new Error(`Missing JWT key material (${filePath || 'PEM'})`);
}

export function loadEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Environment validation failed: ${issues}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === 'production' && data.TEST_OTP_MODE) {
    throw new Error('SECURITY VIOLATION: TEST_OTP_MODE cannot be enabled in production.');
  }
  if (data.NODE_ENV === 'production' && data.PAYMENT_PROVIDER === 'sandbox') {
    throw new Error('SECURITY VIOLATION: PAYMENT_PROVIDER=sandbox is forbidden in production.');
  }

  const isLocalMongo =
    data.MONGODB_URI.includes('127.0.0.1') ||
    data.MONGODB_URI.includes('localhost') ||
    data.MONGODB_URI.startsWith('mongodb://mongo');
  const usesTls =
    data.MONGODB_URI.startsWith('mongodb+srv://') ||
    data.MONGODB_URI.includes('tls=true') ||
    data.MONGODB_URI.includes('ssl=true');

  if (!isLocalMongo && !usesTls) {
    throw new Error('SECURITY VIOLATION: Remote MongoDB connections must enforce TLS (mongodb+srv:// or tls=true).');
  }

  const jwtPrivateKey = resolveKey(data.JWT_PRIVATE_KEY_PEM, data.JWT_PRIVATE_KEY_PATH);
  const jwtPublicKey = resolveKey(data.JWT_PUBLIC_KEY_PEM, data.JWT_PUBLIC_KEY_PATH);

  cachedEnv = {
    ...data,
    jwtPrivateKey,
    jwtPublicKey,
    allowedOriginsList: data.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
  };
  return cachedEnv;
}

export function resetCachedEnvForTests(): void {
  cachedEnv = null;
}
