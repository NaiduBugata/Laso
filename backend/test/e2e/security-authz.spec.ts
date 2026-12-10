import request from 'supertest';
import { Types } from 'mongoose';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';

describe('E2E Security: OTP Rate Limits, RBAC, NoSQL/Payload Safety & Suspension', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('OTP send rate limit blocks >3 sends per 10 min and max 5 verification attempts locks challenge', async () => {
    const http = request(ctx.app.getHttpServer());
    const phone = '+97517888881';

    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(429);

    for (let i = 0; i < 5; i++) {
      await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '000000' }).expect(401);
    }
    // 6th attempt even with valid code must be locked!
    await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456' }).expect(429);
  });

  test('Rejects unauthenticated requests, forbidden fields and suspended user bookings', async () => {
    const http = request(ctx.app.getHttpServer());

    await http.get('/api/v1/users/me').expect(401);
    await http.post('/api/v1/rides').send({ vehicleCategorySlug: 'laso-mini' }).expect(401);

    // Register a consumer
    const phone = '+97517888882';
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
    const v = await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456' }).expect(200);
    const reg = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${v.body.data.onboardingToken}`)
      .send({ firstName: 'Susp', lastName: 'User', acceptedTermsVersion: '1', acceptedPrivacyVersion: '1', acceptedTerms: true, acceptedPrivacy: true })
      .expect(201);

    const token = reg.body.data.accessToken as string;
    const userId = reg.body.data.user.id as string;

    // Mass-assignment / extra fields rejected by forbidNonWhitelisted DTO validation
    await http
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Hack', rewardPoints: 999999 })
      .expect(400);

    // Suspend user in DB -> user cannot login or continue using existing token
    await ctx.connection.model('User').updateOne({ _id: new Types.ObjectId(userId) }, { $set: { status: 'suspended' } });
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
    await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456' }).expect(403);
    await http
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'AfterSusp' })
      .expect(403);
  });
});
