import { generateKeyPairSync } from 'crypto';
import { resetCachedEnvForTests } from '../../src/config/env.config';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateNumericOtp,
  hashPasswordArgon2id,
  hmacSha256Hex,
  signJwtToken,
  timingSafeEqualHex,
  verifyJwtToken,
  verifyPasswordArgon2id,
} from '../../src/common/utils/crypto.util';
import { normalizeAndValidatePhone } from '../../src/common/utils/phone.util';
import { assertNonNegativeSafeInt, toMajorUnits, toMinorUnits } from '../../src/contracts/money.types';
import { haversineDistanceKm, isValidLatLng, toGeoJsonPoint } from '../../src/contracts/geo.types';

describe('Unit: Core Utilities, Money, Phone & Crypto', () => {
  beforeAll(() => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://localhost:27017/laso_unit';
    process.env.OTP_HMAC_SECRET = 'unit-test-secret-0123456789abcdef';
    process.env.JWT_PRIVATE_KEY_PEM = privateKey;
    process.env.JWT_PUBLIC_KEY_PEM = publicKey;
    resetCachedEnvForTests();
  });

  test('normalizeAndValidatePhone normalizes Bhutan (+975) and India (+91) numbers and rejects invalid ones', () => {
    const bt = normalizeAndValidatePhone('17112233', 'BT');
    expect(bt.valid).toBe(true);
    expect(bt.isMobile).toBe(true);
    expect(bt.e164).toBe('+97517112233');
    expect(bt.countryCode).toBe('BT');

    const ind = normalizeAndValidatePhone('+919876543210', 'BT');
    expect(ind.valid).toBe(true);
    expect(ind.countryCode).toBe('IN');
    expect(ind.e164).toBe('+919876543210');

    const bad = normalizeAndValidatePhone('123', 'BT');
    expect(bad.valid).toBe(false);
  });

  test('monetary conversion uses exact minor units per currency decimal rules', () => {
    expect(toMinorUnits(100.5, 'BTN')).toBe(10050);
    expect(toMajorUnits(10050, 'BTN')).toBe(100.5);
    expect(toMinorUnits(500, 'JPY')).toBe(500);
    expect(toMinorUnits(1.234, 'BHD')).toBe(1234);
    expect(() => assertNonNegativeSafeInt(-10, 'fare')).toThrow();
    expect(() => assertNonNegativeSafeInt(10.5, 'fare')).toThrow();
  });

  test('GeoJSON helper enforces [longitude, latitude] ordering and validates coordinates', () => {
    expect(isValidLatLng(27.4728, 89.6393)).toBe(true);
    expect(isValidLatLng(91, 89.6393)).toBe(false);
    const point = toGeoJsonPoint({ latitude: 27.4728, longitude: 89.6393 });
    expect(point).toEqual({ type: 'Point', coordinates: [89.6393, 27.4728] });

    const km = haversineDistanceKm(
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4032, longitude: 89.4246 },
    );
    expect(km).toBeGreaterThan(18);
    expect(km).toBeLessThan(26);
  });

  test('EdDSA JWT signing/verification, Argon2id, AES-GCM & HMAC OTP checks work cleanly', async () => {
    const jwt = await signJwtToken({ sub: 'user123', role: 'consumer', sid: 'sess1', type: 'access' }, '5m');
    const verified = await verifyJwtToken(jwt);
    expect(verified.sub).toBe('user123');
    expect(verified.role).toBe('consumer');

    const hash = await hashPasswordArgon2id('StrongAdminPass#2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPasswordArgon2id(hash, 'StrongAdminPass#2026')).toBe(true);
    expect(await verifyPasswordArgon2id(hash, 'wrong')).toBe(false);

    const enc = encryptAesGcm('4826', 'unit-test-secret-0123456789abcdef');
    expect(decryptAesGcm(enc, 'unit-test-secret-0123456789abcdef')).toBe('4826');

    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
    const h1 = hmacSha256Hex(otp, 'secret');
    const h2 = hmacSha256Hex(otp, 'secret');
    expect(timingSafeEqualHex(h1, h2)).toBe(true);
  });
});
