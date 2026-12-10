import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';
import { hmacSha256Hex } from '../../src/common/utils/crypto.util';
import { Types } from 'mongoose';

describe('Integration & E2E: Auth, Rides, Socket.IO, Parcels, Ledger & Security', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  async function registerAndLoginConsumer(phone = '+97517111111') {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);

    // Wrong OTP rejected
    await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '999999', purpose: 'login' }).expect(401);

    const verifyRes = await http
      .post('/api/v1/auth/otp/verify')
      .send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login', deviceUuid: `dev-${phone}` })
      .expect(200);

    expect(verifyRes.body.data.requiresRegistration).toBe(true);
    const onboardingToken = verifyRes.body.data.onboardingToken;

    // Replay same OTP rejected
    await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login' }).expect(400);

    const regRes = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${onboardingToken}`)
      .send({
        firstName: 'Karma',
        lastName: 'Wangchuk',
        preferredLocale: 'en',
        acceptedTermsVersion: '2026-01',
        acceptedPrivacyVersion: '2026-01',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })
      .expect(201);

    return {
      user: regRes.body.data.user,
      accessToken: regRes.body.data.accessToken as string,
      refreshToken: regRes.body.data.refreshToken as string,
    };
  }

  async function createApprovedOnlineDriver(phone = '+97577111111', plate = 'BP-1-A9001', lat = 27.4712, lng = 89.6339) {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/driver/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);
    const ver = await http
      .post('/api/v1/driver/auth/otp/verify')
      .send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login' })
      .expect(200);

    const token = ver.body.data.accessToken as string;
    const driverId = ver.body.data.user.id as string;

    await http
      .post('/api/v1/driver/onboarding/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Sonam', lastName: 'Driver', serviceRegionSlug: 'thimphu' })
      .expect(201);

    await http
      .post('/api/v1/driver/onboarding/vehicles')
      .set('Authorization', `Bearer ${token}`)
      .send({ categorySlug: 'laso-sedan', plateNumber: plate, makeModel: 'Hyundai Aura', color: 'White' })
      .expect(201);

    // Approve driver KYC + vehicle directly in isolated test DB cleanly (equivalent to admin KYC approval)
    await ctx.connection.model('Driver').updateOne({ _id: new Types.ObjectId(driverId) }, { $set: { kycStatus: 'approved', eligibleCategorySlugs: ['laso-sedan', 'laso-mini', 'cargo_van'] } });
    await ctx.connection.model('Vehicle').updateMany({ driverId: new Types.ObjectId(driverId) }, { $set: { inspectionStatus: 'approved' } });

    await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ onlineStatus: 'online', latitude: lat, longitude: lng })
      .expect(200);

    return { driverId, token };
  }

  test('Health, Config, Auth Refresh Rotation & Token Reuse Detection', async () => {
    const http = request(ctx.app.getHttpServer());
    const ready = await http.get('/health/ready').expect(200);
    expect(ready.body.data.mongodb.transactionsSupported).toBe(true);

    const bootstrap = await http.get('/api/v1/config/bootstrap').expect(200);
    expect(bootstrap.body.data.defaultCurrency).toBe('BTN');

    const { accessToken, refreshToken } = await registerAndLoginConsumer('+97517111112');
    expect(accessToken).toBeTruthy();

    // Rotate refresh token
    const rot = await http.post('/api/v1/auth/token/refresh').send({ refreshToken }).expect(200);
    const nextRefresh = rot.body.data.refreshToken;
    expect(nextRefresh).not.toBe(refreshToken);

    // Reuse of OLD refresh token triggers family revocation!
    await http.post('/api/v1/auth/token/refresh').send({ refreshToken }).expect(401);
    await http.post('/api/v1/auth/token/refresh').send({ refreshToken: nextRefresh }).expect(401);
  });

  test('Full Consumer -> Dispatch -> Driver -> Socket.IO -> Wallet Ledger -> Review Lifecycle', async () => {
    const http = request(ctx.app.getHttpServer());
    const rider = await registerAndLoginConsumer('+97517111113');
    const riderB = await registerAndLoginConsumer('+97517111114');
    const driver = await createApprovedOnlineDriver('+97577111113', 'BP-1-A9002');

    // Top-up Rider wallet via signed webhook + verify double-entry journal & deduplication
    const intentRes = await http
      .post('/api/v1/wallet/topup/intent')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .set('Idempotency-Key', 'idem-topup-1')
      .send({ amountMinor: 100000, currencyCode: 'BTN', gateway: 'sandbox' })
      .expect(201);
    const paymentId = intentRes.body.data.paymentId;

    // Invalid webhook signature rejected
    await http
      .post('/api/v1/payments/webhooks/sandbox')
      .set('x-laso-signature', '0'.repeat(64))
      .send({ eventId: 'bad_evt', eventType: 'payment.captured', gatewayOrderId: intentRes.body.data.gatewayOrderId })
      .expect(401);

    // Confirm sandbox webhook & call twice (deduplicated)
    await http
      .post(`/api/v1/payments/sandbox/${paymentId}/confirm`)
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .expect(200);
    await http
      .post(`/api/v1/payments/sandbox/${paymentId}/confirm`)
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .expect(200);

    const walletRes = await http.get('/api/v1/wallet').set('Authorization', `Bearer ${rider.accessToken}`).expect(200);
    expect(walletRes.body.data.availableBalanceMinor).toBe(100000);

    // Connect Rider Socket.IO
    const socket = ioClient(ctx.baseUrl, {
      auth: { token: rider.accessToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()));

    const receivedEvents: Array<{ statusCode: number }> = [];
    socket.on('rideStatus', (evt) => receivedEvents.push(evt));

    // Quote + Book Ride
    const quoteRes = await http
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower Square, Thimphu',
        destinationLatitude: 27.4894,
        destinationLongitude: 89.6350,
        destinationAddress: 'Tashichho Dzong, Thimphu',
        rideType: 10,
        vehicleCategorySlug: 'laso-sedan',
      })
      .expect(200);

    const sedanQuote = quoteRes.body.data.quotes[0];
    expect(sedanQuote.currencyCode).toBe('BTN');

    const bookRes = await http
      .post('/api/v1/rides')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .set('Idempotency-Key', 'book-ride-1')
      .send({
        fareQuoteToken: sedanQuote.fareQuoteToken,
        vehicleCategorySlug: 'laso-sedan',
        rideType: 10,
        paymentMethod: 'wallet',
      })
      .expect(201);

    const ride = bookRes.body.data;
    expect(ride.statusCode).toBe(12);
    expect(ride.startOtp).toMatch(/^\d{4}$/);

    // BOLA check: Rider B cannot read Rider A's ride, nor can Rider invoke Driver/Admin routes
    await http.get(`/api/v1/rides/${ride.id}`).set('Authorization', `Bearer ${riderB.accessToken}`).expect(404);
    await http.get('/api/v1/admin/dashboard/metrics').set('Authorization', `Bearer ${rider.accessToken}`).expect(403);

    // Subscribe socket to ride room
    await new Promise<void>((resolve) => socket.emit('ride:subscribe', { rideId: ride.id }, () => resolve()));

    // Driver accepts
    const acceptRes = await http
      .post(`/api/v1/driver/rides/${ride.id}/accept`)
      .set('Authorization', `Bearer ${driver.token}`)
      .expect(200);
    expect(acceptRes.body.data.statusCode).toBe(14);
    expect(acceptRes.body.data.startOtp).toBeUndefined(); // OTP never returned to driver!

    // Arrived -> Wrong OTP -> Valid OTP -> Complete
    await http.post(`/api/v1/driver/rides/${ride.id}/arrived`).set('Authorization', `Bearer ${driver.token}`).expect(200);
    await http
      .post(`/api/v1/driver/rides/${ride.id}/verify-otp`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ otp: '0000' })
      .expect(401);
    await http
      .post(`/api/v1/driver/rides/${ride.id}/verify-otp`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ otp: ride.startOtp })
      .expect(200);

    // Chat persistence
    await http
      .post(`/api/v1/rides/${ride.id}/messages`)
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({ body: 'Waiting near the fountain.' })
      .expect(201);

    const completeRes = await http
      .post(`/api/v1/driver/rides/${ride.id}/complete`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ actualDistanceMeters: 2800, actualDurationSeconds: 420 })
      .expect(200);
    expect(completeRes.body.data.statusCode).toBe(18);

    // Review & History
    await http
      .post(`/api/v1/rides/${ride.id}/review`)
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({ rating: 5, comment: 'Excellent ride!' })
      .expect(201);

    const history = await http.get('/api/v1/rides').set('Authorization', `Bearer ${rider.accessToken}`).expect(200);
    expect(history.body.data.items.length).toBe(1);
    expect(history.body.data.items[0].statusCode).toBe(18);

    // Verify all double-entry ledger journals balance (debits === credits)
    const journals = await ctx.connection.model('LedgerJournal').find().lean().exec();
    for (const j of journals as unknown as Array<{ entries: Array<{ direction: string; amountMinor: number }> }>) {
      const deb = j.entries.filter((e) => e.direction === 'debit').reduce((s, e) => s + e.amountMinor, 0);
      const cred = j.entries.filter((e) => e.direction === 'credit').reduce((s, e) => s + e.amountMinor, 0);
      expect(deb).toBe(cred);
    }

    await new Promise((r) => setTimeout(r, 150));
    expect(receivedEvents.some((e) => e.statusCode === 18)).toBe(true);
    socket.disconnect();
  });

  test('Parcel & Logistics: Mandatory validation, capacity rejection, vehicle recommendation & POD lifecycle', async () => {
    const http = request(ctx.app.getHttpServer());
    const rider = await registerAndLoginConsumer('+97517111119');
    const driver = await createApprovedOnlineDriver('+97577111119', 'BP-1-A9009');

    // Heavy shipment exceeds bike (5kg max) -> recommends sedan/auto
    const quoteRes = await http
      .post('/api/v1/parcels/quotes')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.6540,
        destinationAddress: 'Babesa, Thimphu',
        shipmentEntries: [
          { label: 'Crate A', quantity: 2, weightKg: 10, size: 'medium', lengthCm: 50, widthCm: 40, heightCm: 40 },
        ],
      })
      .expect(200);

    expect(quoteRes.body.data.totals.totalWeightKg).toBe(20);
    expect(quoteRes.body.data.recommendedVehicleType).toBe('auto');

    // Attempting to force 'bike' fails capacity validation cleanly
    await http
      .post('/api/v1/parcels')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.6540,
        destinationAddress: 'Babesa, Thimphu',
        senderName: 'Karma',
        senderPhone: '+97517111119',
        recipientName: 'Pema',
        recipientPhone: '+97517222229',
        vehicleType: 'bike',
        paymentMethod: 'cash',
        shipmentEntries: [
          { label: 'Crate A', quantity: 2, weightKg: 10, size: 'medium', lengthCm: 50, widthCm: 40, heightCm: 40 },
        ],
      })
      .expect(400);

    // Valid vehicle booking
    const parcelRes = await http
      .post('/api/v1/parcels')
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.6540,
        destinationAddress: 'Babesa, Thimphu',
        senderName: 'Karma',
        senderPhone: '+97517111119',
        recipientName: 'Pema',
        recipientPhone: '+97517222229',
        vehicleType: 'sedan',
        paymentMethod: 'cash',
        shipmentEntries: [
          { label: 'Crate A', quantity: 2, weightKg: 10, size: 'medium', lengthCm: 50, widthCm: 40, heightCm: 40 },
        ],
      })
      .expect(201);

    const parcel = parcelRes.body.data;
    await http.post(`/api/v1/driver/parcels/${parcel.id}/accept`).set('Authorization', `Bearer ${driver.token}`).expect(200);
    await http
      .post(`/api/v1/driver/parcels/${parcel.id}/status`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ status: 'picked_up', otp: parcel.pickupOtp })
      .expect(200);
    await http
      .post(`/api/v1/driver/parcels/${parcel.id}/status`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ status: 'in_transit' })
      .expect(200);
    await http
      .post(`/api/v1/driver/parcels/${parcel.id}/status`)
      .set('Authorization', `Bearer ${driver.token}`)
      .send({ status: 'delivered', otp: parcel.deliveryOtp, photoKeys: ['parcel_pod/sample.jpg'] })
      .expect(200);

    await http
      .post(`/api/v1/parcels/${parcel.id}/claims`)
      .set('Authorization', `Bearer ${rider.accessToken}`)
      .send({ claimType: 'delay', description: 'Arrived 20 mins late' })
      .expect(201);
  });
});
