import request from 'supertest';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';

describe('Integration: Rider Auth Country Restriction (Bhutan +975 & India +91)', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('Consumer Auth allows valid BT (8 digits) and IN (10 digits), rejects other countries and wrong digit lengths, while Driver Auth remains unrestricted', async () => {
    const http = request(ctx.app.getHttpServer());

    // 1. Valid Bhutan 8-digit Consumer OTP + verify
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '+97517112233', countryCode: 'BT', purpose: 'login' })
      .expect(200);
    const btVerify = await http
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '+97517112233', countryCode: 'BT', otp: '123456', purpose: 'login' })
      .expect(200);
    expect(btVerify.body.data.requiresRegistration).toBe(true);
    expect(btVerify.body.data.onboardingToken).toBeTruthy();

    // 2. Valid India 10-digit Consumer OTP + verify
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '+919876543210', countryCode: 'IN', purpose: 'login' })
      .expect(200);
    const inVerify = await http
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '+919876543210', countryCode: 'IN', otp: '123456', purpose: 'login' })
      .expect(200);
    expect(inVerify.body.data.requiresRegistration).toBe(true);

    // 3. Unsupported countries rejected for Rider/Consumer OTP send & verify
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '+12025550123', countryCode: 'US', purpose: 'login' })
      .expect(400);
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '+9779841234567', countryCode: 'NP', purpose: 'login' })
      .expect(400);
    await http
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '+447911123456', countryCode: 'GB', otp: '123456', purpose: 'login' })
      .expect(400);

    // 4. Invalid BT / IN digit lengths rejected
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '1711223', countryCode: 'BT', purpose: 'login' })
      .expect(400);
    await http
      .post('/api/v1/auth/otp/send')
      .send({ phone: '987654321', countryCode: 'IN', purpose: 'login' })
      .expect(400);

    // 5. Driver Auth stays unrestricted internationally
    await http
      .post('/api/v1/driver/auth/otp/send')
      .send({ phone: '+12025550199', countryCode: 'US', purpose: 'login' })
      .expect(200);
  });
});
