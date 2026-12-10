import request from 'supertest';
import { Types } from 'mongoose';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';

describe('Concurrency: Atomic Ride Dispatch (20 Simultaneous Drivers) & Wallet Debits', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('20 simultaneous driver accept requests for the same ride allow EXACTLY 1 winner', async () => {
    const http = request(ctx.app.getHttpServer());

    // Create consumer + booking
    await http.post('/api/v1/auth/otp/send').send({ phone: '+97517333331', countryCode: 'BT' }).expect(200);
    const v = await http.post('/api/v1/auth/otp/verify').send({ phone: '+97517333331', countryCode: 'BT', otp: '123456' }).expect(200);
    const reg = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${v.body.data.onboardingToken}`)
      .send({ firstName: 'Race', lastName: 'Rider', acceptedTermsVersion: '1', acceptedPrivacyVersion: '1', acceptedTerms: true, acceptedPrivacy: true })
      .expect(201);
    const riderToken = reg.body.data.accessToken as string;

    const quote = await http
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower',
        destinationLatitude: 27.4894,
        destinationLongitude: 89.635,
        destinationAddress: 'Dzong',
        rideType: 10,
        vehicleCategorySlug: 'laso-mini',
      })
      .expect(200);

    const rideRes = await http
      .post('/api/v1/rides')
      .set('Authorization', `Bearer ${riderToken}`)
      .set('Idempotency-Key', 'conc-ride-1')
      .send({
        fareQuoteToken: quote.body.data.quotes[0].fareQuoteToken,
        vehicleCategorySlug: 'laso-mini',
        rideType: 10,
        paymentMethod: 'cash',
      })
      .expect(201);
    const rideId = rideRes.body.data.id as string;

    // Create 20 eligible online drivers
    const driverTokens: string[] = [];
    for (let i = 1; i <= 20; i++) {
      const phone = `+9757744${String(i).padStart(4, '0')}`;
      await http.post('/api/v1/driver/auth/otp/send').send({ phone, countryCode: 'BT' }).expect(200);
      const dv = await http.post('/api/v1/driver/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456' }).expect(200);
      const dToken = dv.body.data.accessToken as string;
      const dId = dv.body.data.user.id as string;
      await http.post('/api/v1/driver/onboarding/vehicles').set('Authorization', `Bearer ${dToken}`).send({ categorySlug: 'laso-mini', plateNumber: `BP-1-C${i}`, makeModel: 'Alto' }).expect(201);
      await ctx.connection.model('Driver').updateOne({ _id: new Types.ObjectId(dId) }, { $set: { kycStatus: 'approved', eligibleCategorySlugs: ['laso-mini'] } });
      await ctx.connection.model('Vehicle').updateMany({ driverId: new Types.ObjectId(dId) }, { $set: { inspectionStatus: 'approved' } });
      await http.patch('/api/v1/driver/me/status').set('Authorization', `Bearer ${dToken}`).send({ onlineStatus: 'online', latitude: 27.4712, longitude: 89.6339 }).expect(200);
      driverTokens.push(dToken);
    }

    // Fire 20 simultaneous accept calls
    const results = await Promise.all(
      driverTokens.map((tok) =>
        http.post(`/api/v1/driver/rides/${rideId}/accept`).set('Authorization', `Bearer ${tok}`),
      ),
    );

    const successes = results.filter((r) => r.status === 200);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(19);
  });

  test('Concurrent Ride Pass / Wallet debits never produce negative wallet balance', async () => {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/auth/otp/send').send({ phone: '+97517555551', countryCode: 'BT' }).expect(200);
    const v = await http.post('/api/v1/auth/otp/verify').send({ phone: '+97517555551', countryCode: 'BT', otp: '123456' }).expect(200);
    const reg = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${v.body.data.onboardingToken}`)
      .send({ firstName: 'Wallet', lastName: 'Race', acceptedTermsVersion: '1', acceptedPrivacyVersion: '1', acceptedTerms: true, acceptedPrivacy: true })
      .expect(201);
    const token = reg.body.data.accessToken as string;

    // Fund exact balance for ONLY 1 Ride Pass (19,900 minor units)
    const pay = await http
      .post('/api/v1/wallet/topup/intent')
      .set('Authorization', `Bearer ${token}`)
      .send({ amountMinor: 19900, currencyCode: 'BTN' })
      .expect(201);
    await http.post(`/api/v1/payments/sandbox/${pay.body.data.paymentId}/confirm`).set('Authorization', `Bearer ${token}`).expect(200);

    // Fire 5 simultaneous Ride Pass purchases (different Idempotency-Keys)
    const attempts = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        http
          .post('/api/v1/ride-passes/subscribe')
          .set('Authorization', `Bearer ${token}`)
          .set('Idempotency-Key', `pass-race-${i}`)
          .send({ planCode: 'THIMPHU_COMMUTER_30' }),
      ),
    );

    const okCount = attempts.filter((a) => a.status === 201).length;
    expect(okCount).toBe(1);

    const wallet = await http.get('/api/v1/wallet').set('Authorization', `Bearer ${token}`).expect(200);
    expect(wallet.body.data.availableBalanceMinor).toBe(0);
  });
});
