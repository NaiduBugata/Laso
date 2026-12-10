import request from 'supertest';
import { TOTP } from 'otpauth';
import { Types } from 'mongoose';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';
import { hashPasswordArgon2id } from '../../src/common/utils/crypto.util';
import { ROLE_PERMISSION_MATRIX } from '../../src/modules/admin/admin-ops.service';
import { UserRole } from '../../src/contracts/enums';

describe('Driver & Admin Complete Backend Flows + RBAC + Settlement + Reports', () => {
  let ctx: IsolatedTestEnv;
  let superAdminToken: string;
  let readOnlyToken: string;
  let financeToken: string;
  let kycToken: string;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();

    const adminModel = ctx.connection.model('AdminUser');
    const pwHash = await hashPasswordArgon2id('TestAdmin#2026!');
    await adminModel.create([
      {
        email: 'super@laso.bt',
        fullName: 'Super Ops',
        role: UserRole.SUPER_ADMIN,
        permissions: ROLE_PERMISSION_MATRIX[UserRole.SUPER_ADMIN],
        passwordHash: pwHash,
        isActive: true,
        mfaEnabled: false,
      },
      {
        email: 'readonly@laso.bt',
        fullName: 'Audit Viewer',
        role: UserRole.READ_ONLY,
        permissions: ROLE_PERMISSION_MATRIX[UserRole.READ_ONLY],
        passwordHash: pwHash,
        isActive: true,
        mfaEnabled: false,
      },
      {
        email: 'finance@laso.bt',
        fullName: 'Finance Officer',
        role: UserRole.FINANCE,
        permissions: ROLE_PERMISSION_MATRIX[UserRole.FINANCE],
        passwordHash: pwHash,
        isActive: true,
        mfaEnabled: false,
      },
      {
        email: 'kyc@laso.bt',
        fullName: 'KYC Reviewer',
        role: UserRole.KYC_REVIEWER,
        permissions: ROLE_PERMISSION_MATRIX[UserRole.KYC_REVIEWER],
        passwordHash: pwHash,
        isActive: true,
        mfaEnabled: false,
      },
    ]);

    const http = request(ctx.app.getHttpServer());
    superAdminToken = (
      await http.post('/api/v1/admin/auth/login').send({ email: 'super@laso.bt', password: 'TestAdmin#2026!' }).expect(200)
    ).body.data.accessToken;
    readOnlyToken = (
      await http.post('/api/v1/admin/auth/login').send({ email: 'readonly@laso.bt', password: 'TestAdmin#2026!' }).expect(200)
    ).body.data.accessToken;
    financeToken = (
      await http.post('/api/v1/admin/auth/login').send({ email: 'finance@laso.bt', password: 'TestAdmin#2026!' }).expect(200)
    ).body.data.accessToken;
    kycToken = (
      await http.post('/api/v1/admin/auth/login').send({ email: 'kyc@laso.bt', password: 'TestAdmin#2026!' }).expect(200)
    ).body.data.accessToken;
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  async function createRider(phone: string) {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);
    const v = await http.post('/api/v1/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login' }).expect(200);
    const reg = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${v.body.data.onboardingToken}`)
      .send({
        firstName: 'Tashi',
        lastName: 'Rider',
        acceptedTermsVersion: '2026-01',
        acceptedPrivacyVersion: '2026-01',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })
      .expect(201);
    return { user: reg.body.data.user, token: reg.body.data.accessToken as string };
  }

  test('Admin Auth: TOTP MFA Setup, Enforcement, Password Change & RBAC Restrictions', async () => {
    const http = request(ctx.app.getHttpServer());

    // 1. Wrong admin password fails
    await http.post('/api/v1/admin/auth/login').send({ email: 'super@laso.bt', password: 'WrongPassword!' }).expect(401);

    // 2. Setup TOTP MFA on finance account
    const mfaSetup = await http
      .post('/api/v1/admin/auth/mfa/setup')
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    const secretBase32 = mfaSetup.body.data.secretBase32 as string;
    expect(secretBase32).toBeTruthy();

    const code = new TOTP({ secret: secretBase32, issuer: 'LASO Admin', label: 'finance@laso.bt' }).generate();
    await http
      .post('/api/v1/admin/auth/mfa/verify')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ totpCode: code })
      .expect(200);

    // Login without TOTP now fails when MFA is enabled
    await http.post('/api/v1/admin/auth/login').send({ email: 'finance@laso.bt', password: 'TestAdmin#2026!' }).expect(401);
    // Login with valid TOTP succeeds
    const nextCode = new TOTP({ secret: secretBase32, issuer: 'LASO Admin', label: 'finance@laso.bt' }).generate();
    const finLogin = await http
      .post('/api/v1/admin/auth/login')
      .send({ email: 'finance@laso.bt', password: 'TestAdmin#2026!', totpCode: nextCode })
      .expect(200);
    expect(finLogin.body.data.admin.mfaEnabled).toBe(true);

    // 3. RBAC enforcement
    await http
      .post('/api/v1/admin/wallet/adjustments')
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .send({ ownerType: 'user', ownerId: new Types.ObjectId().toString(), amountMinor: 1000, currencyCode: 'BTN', reason: 'test', idempotencyKey: 'rbac-1' })
      .expect(403);

    await http.get('/api/v1/admin/admin-users').set('Authorization', `Bearer ${financeToken}`).expect(403);
    await http.get('/api/v1/admin/roles').set('Authorization', `Bearer ${readOnlyToken}`).expect(200);
  });

  test('Driver Auth, KYC Document Resubmission, Expiry Blocking, Multi-Vehicle Activation & Ride Receipt', async () => {
    const http = request(ctx.app.getHttpServer());
    const phone = '+97577220001';

    await http.post('/api/v1/driver/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);
    const v = await http.post('/api/v1/driver/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login' }).expect(200);
    const drvAccess = v.body.data.accessToken as string;
    const drvRefresh = v.body.data.refreshToken as string;
    const driverId = v.body.data.user.id as string;

    // Driver token rotation
    const rotated = await http.post('/api/v1/driver/auth/token/refresh').send({ refreshToken: drvRefresh }).expect(200);
    expect(rotated.body.data.accessToken).toBeTruthy();

    // Update profile, bank info & emergency contact
    await http
      .post('/api/v1/driver/onboarding/profile')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ firstName: 'Dorji', lastName: 'Pemba', serviceRegionSlug: 'thimphu', languages: ['en', 'dz'] })
      .expect(201);

    await http
      .patch('/api/v1/driver/me')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({
        address: 'Norzin Lam, Thimphu',
        experienceYears: 5,
        emergencyContacts: [{ name: 'Pema', phoneE164: '+97517110000', relationship: 'Spouse' }],
        bankAccount: { bankName: 'Bank of Bhutan', accountHolderName: 'Dorji Pemba', accountNumberMasked: '100200300999', branchCode: 'TH01' },
      })
      .expect(200);

    // KYC checklist check
    const reqs = await http.get('/api/v1/driver/kyc/requirements?countryCode=BT').set('Authorization', `Bearer ${drvAccess}`).expect(200);
    expect(reqs.body.data.requiredDocs).toContain('license');

    // Register expired document -> admin rejects -> driver resubmits non-expired -> admin approves
    const expiredDocRes = await http
      .post('/api/v1/driver/onboarding/documents')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ docType: 'license', documentNumber: 'BT-DL-8811', fileKey: 'driver_docs/dl1.jpg', expiryDate: '2020-01-01T00:00:00.000Z' })
      .expect(201);

    await http
      .post(`/api/v1/admin/drivers/${driverId}/documents/${expiredDocRes.body.data._id}/review`)
      .set('Authorization', `Bearer ${kycToken}`)
      .send({ decision: 'resubmission_required', rejectionReason: 'Expired driving license' })
      .expect(200);

    const resubDocRes = await http
      .post('/api/v1/driver/onboarding/documents')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ docType: 'license', documentNumber: 'BT-DL-8811', fileKey: 'driver_docs/dl2.jpg', expiryDate: '2030-01-01T00:00:00.000Z' })
      .expect(201);
    expect(resubDocRes.body.data.resubmissionCount).toBe(1);

    await http
      .post(`/api/v1/admin/drivers/${driverId}/documents/${resubDocRes.body.data._id}/review`)
      .set('Authorization', `Bearer ${kycToken}`)
      .send({ decision: 'approved' })
      .expect(200);

    // Register 2 vehicles: Prime Sedan + Cargo Van
    const v1 = await http
      .post('/api/v1/driver/onboarding/vehicles')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ categorySlug: 'laso-prime-sedan', plateNumber: 'BP-1-P100', makeModel: 'Toyota Corolla' })
      .expect(201);

    const v2 = await http
      .post('/api/v1/driver/onboarding/vehicles')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ categorySlug: 'cargo_van', plateNumber: 'BP-1-V200', makeModel: 'Suzuki Carry' })
      .expect(201);

    // Before KYC approval, driver cannot go online
    await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ onlineStatus: 'online', latitude: 27.4712, longitude: 89.6339 })
      .expect(403);

    const v1Id = (v1.body.data._id || v1.body.data.id) as string;
    const v2Id = (v2.body.data._id || v2.body.data.id) as string;

    // Approve both vehicles & Driver KYC via Admin endpoints
    await http
      .post(`/api/v1/admin/vehicles/${v1Id}/review`)
      .set('Authorization', `Bearer ${kycToken}`)
      .send({ decision: 'approved' })
      .expect(200);
    await http
      .post(`/api/v1/admin/vehicles/${v2Id}/review`)
      .set('Authorization', `Bearer ${kycToken}`)
      .send({ decision: 'approved' })
      .expect(200);
    await http
      .post(`/api/v1/admin/drivers/${driverId}/kyc-review`)
      .set('Authorization', `Bearer ${kycToken}`)
      .send({ decision: 'approved' })
      .expect(200);

    // Switch active vehicle to Prime Sedan, go online & complete ride
    await http.patch(`/api/v1/driver/vehicles/${v1Id}/activate`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ onlineStatus: 'online', latitude: 27.4712, longitude: 89.6339 })
      .expect(200);

    const rider = await createRider('+97517220001');
    const quoteRes = await http
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${rider.token}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4894,
        destinationLongitude: 89.635,
        destinationAddress: 'Tashichho Dzong',
        rideType: 10,
        vehicleCategorySlug: 'laso-prime-sedan',
      })
      .expect(200);

    const rideRes = await http
      .post('/api/v1/rides')
      .set('Authorization', `Bearer ${rider.token}`)
      .set('Idempotency-Key', 'drv-full-ride-1')
      .send({
        fareQuoteToken: quoteRes.body.data.quotes[0].fareQuoteToken,
        vehicleCategorySlug: 'laso-prime-sedan',
        rideType: 10,
        paymentMethod: 'cash',
      })
      .expect(201);

    const ride = rideRes.body.data;

    // Driver sees offer, accepts, arrives, verifies OTP, completes
    const offers = await http.get('/api/v1/driver/offers').set('Authorization', `Bearer ${drvAccess}`).expect(200);
    expect(Array.isArray(offers.body.data.rideOffers)).toBe(true);

    await http.post(`/api/v1/driver/rides/${ride.id}/accept`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    await http.post(`/api/v1/driver/rides/${ride.id}/arrived`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    await http.post(`/api/v1/driver/rides/${ride.id}/verify-otp`).set('Authorization', `Bearer ${drvAccess}`).send({ otp: ride.startOtp }).expect(200);
    await http
      .post('/api/v1/driver/me/location')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ latitude: 27.48, longitude: 89.6345, heading: 90, speedMps: 8 })
      .expect(200);
    await http.post(`/api/v1/driver/rides/${ride.id}/complete`).set('Authorization', `Bearer ${drvAccess}`).send({ actualDistanceMeters: 2500 }).expect(200);

    // Receipt, history, earnings, payout reject reversal + approve
    const receiptRes = await http.get(`/api/v1/driver/rides/${ride.id}`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    expect(receiptRes.body.data.rideNumber).toBe(ride.rideNumber);

    const earningsRes = await http.get('/api/v1/driver/earnings?period=daily').set('Authorization', `Bearer ${drvAccess}`).expect(200);
    expect(earningsRes.body.data.recentTripsCount).toBeGreaterThanOrEqual(1);

    // Credit driver wallet so we can test payout hold -> reject reversal -> approve flow
    await http
      .post('/api/v1/admin/wallet/adjustments')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ ownerType: 'driver', ownerId: driverId, amountMinor: 50000, currencyCode: 'BTN', reason: 'Incentive bonus', idempotencyKey: 'bonus-drv-1' })
      .expect(201);

    const p1 = await http
      .post('/api/v1/driver/payouts')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ amountMinor: 20000, currencyCode: 'BTN' })
      .expect(201);
    const p1Id = (p1.body.data._id || p1.body.data.payoutId) as string;

    await http
      .post(`/api/v1/admin/payouts/${p1Id}/reject`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'Verify bank branch' })
      .expect(200);

    const p2 = await http
      .post('/api/v1/driver/payouts')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ amountMinor: 20000, currencyCode: 'BTN' })
      .expect(201);
    const p2Id = (p2.body.data._id || p2.body.data.payoutId) as string;

    await http
      .post(`/api/v1/admin/payouts/${p2Id}/approve`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ bankReference: 'BOB-TXN-999' })
      .expect(200);

    // Heavy parcel capacity enforcement: Prime Sedan rejects heavy crate, Cargo Van succeeds!
    const heavyParcel = await http
      .post('/api/v1/parcels')
      .set('Authorization', `Bearer ${rider.token}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.654,
        destinationAddress: 'Babesa',
        senderName: 'Tashi',
        senderPhone: '+97517220001',
        recipientName: 'Karma',
        recipientPhone: '+97517330001',
        vehicleType: 'cargo_van',
        paymentMethod: 'cash',
        shipmentEntries: [{ label: 'Heavy Generator', quantity: 2, weightKg: 200, size: 'large', lengthCm: 100, widthCm: 80, heightCm: 80 }],
      })
      .expect(201);

    // Active vehicle is Prime Sedan -> driver cannot accept Cargo Van shipment
    await http.post(`/api/v1/driver/parcels/${heavyParcel.body.data.id}/accept`).set('Authorization', `Bearer ${drvAccess}`).expect(400);
    // Switch active vehicle to Cargo Van -> now accepts cleanly
    await http.patch(`/api/v1/driver/vehicles/${v2Id}/activate`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    await http.post(`/api/v1/driver/parcels/${heavyParcel.body.data.id}/accept`).set('Authorization', `Bearer ${drvAccess}`).expect(200);
    await http
      .post(`/api/v1/driver/parcels/${heavyParcel.body.data.id}/status`)
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ status: 'picked_up', otp: heavyParcel.body.data.pickupOtp })
      .expect(200);
    await http
      .post(`/api/v1/driver/parcels/${heavyParcel.body.data.id}/status`)
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ status: 'failed', reason: 'Recipient unavailable at gate' })
      .expect(200);

    // Driver account deletion request
    await http
      .post('/api/v1/driver/me/deletion-request')
      .set('Authorization', `Bearer ${drvAccess}`)
      .send({ reason: 'Moving abroad' })
      .expect(200);

    // Admin Dashboard, Promos, Service Categories, Pricing, Support, SOS, Reports & CSV Export
    const dash = await http.get('/api/v1/admin/dashboard/metrics?preset=today').set('Authorization', `Bearer ${superAdminToken}`).expect(200);
    expect(dash.body.data.completedRides).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(dash.body.data.byCurrency)).toBe(true);

    const promo = await http
      .post('/api/v1/admin/promotions')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ code: 'LASOTEST25', discountType: 'percentage', discountValue: 25, maxUses: 100, currencyCode: 'BTN', isActive: true })
      .expect(201);
    expect(promo.body.data.code).toBe('LASOTEST25');

    const report = await http.get('/api/v1/admin/reports/summary').set('Authorization', `Bearer ${readOnlyToken}`).expect(200);
    expect(report.body.data.rideByStatus).toBeDefined();

    const csv = await http.get('/api/v1/admin/reports/export?dataset=rides').set('Authorization', `Bearer ${superAdminToken}`).expect(200);
    expect(csv.text).toContain('rideNumber');
  });
});
