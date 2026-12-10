import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { SignJWT, jwtVerify, importPKCS8, importSPKI, JWTPayload } from 'jose';
import { loadEnv } from '../../config/env.config';

export async function hashPasswordArgon2id(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPasswordArgon2id(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function hmacSha256Hex(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function generateNumericOtp(digits: 4 | 6 = 6): string {
  const max = Math.pow(10, digits);
  const min = Math.pow(10, digits - 1);
  const num = crypto.randomInt(min, max);
  return String(num);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export interface AccessTokenClaims extends JWTPayload {
  sub: string;
  role: string;
  sid: string;
  type: 'access' | 'onboarding';
}

export async function signJwtToken(
  claims: AccessTokenClaims,
  expiresIn: string,
): Promise<string> {
  const env = loadEnv();
  const privateKey = await importPKCS8(env.jwtPrivateKey, env.JWT_ALGORITHM);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: env.JWT_ALGORITHM })
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(privateKey);
}

export async function verifyJwtToken(token: string): Promise<AccessTokenClaims> {
  const env = loadEnv();
  const publicKey = await importSPKI(env.jwtPublicKey, env.JWT_ALGORITHM);
  const { payload } = await jwtVerify(token, publicKey, {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    algorithms: [env.JWT_ALGORITHM],
  });
  return payload as AccessTokenClaims;
}

export function signPayloadToken(payload: Record<string, unknown>): string {
  const env = loadEnv();
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSha256Hex(encoded, env.OTP_HMAC_SECRET);
  return `${encoded}.${sig}`;
}

export function verifyPayloadToken<T extends Record<string, unknown>>(token: string): T | null {
  const env = loadEnv();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = hmacSha256Hex(encoded, env.OTP_HMAC_SECRET);
  if (!timingSafeEqualHex(sig, expectedSig)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function encryptAesGcm(plainText: string, secret: string): string {
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptAesGcm(cipherPayload: string, secret: string): string {
  const [ivB64, tagB64, dataB64] = cipherPayload.split('.');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Invalid encrypted payload');
  const key = crypto.createHash('sha256').update(secret).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const plain = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]);
  return plain.toString('utf8');
}
