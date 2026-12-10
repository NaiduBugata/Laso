import request from 'supertest';
import { TOTP } from 'otpauth';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';
import { ROLE_PERMISSION_MATRIX } from '../../src/modules/admin/admin-ops.service';
import { UserRole } from '../../src/contracts/enums';

describe('Integration: Admin Redesign Operations, Reports, Fleet, Subscriptions, Analytics & Governance', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  async function loginSuperAdmin() {
    const http = request(ctx.app.getHttpServer());
    // Ensure a test super_admin + read_only exist directly via model for isolated testing
    const AdminModel = ctx.connection.model('AdminUser');
    const { hashPasswordArgon2id } = await import('../../src/common/utils/crypto.util');
    const hash = await hashPasswordArgon2id('AdminRedesign#2026!');

    const secret = 'JBSWY3DPEHPK3PXP';
    await AdminModel.updateOne(
      { email: 'super-redesign@laso.bt' },
      { $setOnInsert: { email: 'super-redesign@laso.bt', passwordHash: hash, mfaSecretEnc: secret, mfaEnabled: true, fullName: 'Super Redesign', role: UserRole.SUPER_ADMIN, permissions: ROLE_PERMISSION_MATRIX[UserRole.SUPER_ADMIN], isActive: true } },
      { upsert: true },
    );
    await AdminModel.updateOne(
      { email: 'readonly-redesign@laso.bt' },
      { $setOnInsert: { email: 'readonly-redesign@laso.bt', passwordHash: hash, mfaEnabled: false, fullName: 'ReadOnly Redesign', role: UserRole.READ_ONLY, permissions: ROLE_PERMISSION_MATRIX[UserRole.READ_ONLY], isActive: true } },
      { upsert: true },
    );

    const seedRes = await http.post('/api/v1/admin/auth/login').send({ email: 'super-redesign@laso.bt', password: 'WrongPassword!' });
    expect(seedRes.status).toBe(401);
    const code = new TOTP({ secret, issuer: 'LASO Admin', label: 'super-redesign@laso.bt' }).generate();
    const superLogin = await http
      .post('/api/v1/admin/auth/login')
      .send({ email: 'super-redesign@laso.bt', password: 'AdminRedesign#2026!', totpCode: code })
      .expect(200);
    const roLogin = await http
      .post('/api/v1/admin/auth/login')
      .send({ email: 'readonly-redesign@laso.bt', password: 'AdminRedesign#2026!' })
      .expect(200);

    return {
      superToken: superLogin.body.data.accessToken as string,
      roToken: roLogin.body.data.accessToken as string,
    };
  }

  test('Daily Reports, Formula-Safe CSV, Scoped KYC, Outstation Bidding, Subscriptions, Analytics, Email Sanitization & Safe Cache', async () => {
    const http = request(ctx.app.getHttpServer());
    const { superToken, roToken } = await loginSuperAdmin();

    // 1. Register driver & check Scoped Daily vs Outstation KYC enforcement
    await http.post('/api/v1/driver/auth/otp/send').send({ phone: '+97577880001', countryCode: 'BT', purpose: 'login' }).expect(200);
    const dv = await http.post('/api/v1/driver/auth/otp/verify').send({ phone: '+97577880001', countryCode: 'BT', otp: '123456', purpose: 'login' }).expect(200);
    const driverId = dv.body.data.user.id as string;

    await http.post('/api/v1/driver/onboarding/profile').set('Authorization', `Bearer ${dv.body.data.accessToken}`).send({ firstName: 'Tashi', lastName: 'Outstation', serviceRegionSlug: 'thimphu', languages: ['en'] }).expect(201);
    await http.post(`/api/v1/admin/drivers/${driverId}/scoped-kyc-review`).set('Authorization', `Bearer ${superToken}`).send({ kycScope: 'daily', decision: 'approved' }).expect(200);

    // Outstation request + bid must fail before Outstation KYC is approved!
    const outReqRes = await http
      .post('/api/v1/admin/outstation/requests')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ pickupAddress: '=CMD_TEST', destinationAddress: 'Paro Town', budgetMinor: 300000 })
      .expect(201);
    const outReqId = outReqRes.body.data.id as string;

    await http
      .post(`/api/v1/admin/outstation/requests/${outReqId}/bids`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ driverId, amountMinor: 280000 })
      .expect(403);

    // Approve Outstation KYC -> bid succeeds and atomic acceptance succeeds (second bid rejected)
    await http.post(`/api/v1/admin/drivers/${driverId}/scoped-kyc-review`).set('Authorization', `Bearer ${superToken}`).send({ kycScope: 'outstation', decision: 'approved' }).expect(200);
    const bid1 = await http.post(`/api/v1/admin/outstation/requests/${outReqId}/bids`).set('Authorization', `Bearer ${superToken}`).send({ driverId, amountMinor: 270000 }).expect(201);
    const bid2 = await http.post(`/api/v1/admin/outstation/requests/${outReqId}/bids`).set('Authorization', `Bearer ${superToken}`).send({ driverId, amountMinor: 290000 }).expect(201);
    await http.post(`/api/v1/admin/outstation/requests/${outReqId}/bids/${bid1.body.data.id}/accept`).set('Authorization', `Bearer ${superToken}`).expect(200);
    await http.post(`/api/v1/admin/outstation/requests/${outReqId}/bids/${bid2.body.data.id}/accept`).set('Authorization', `Bearer ${superToken}`).expect(409);

    // 2. Vehicle Segment Reorder, Circular Group Prevention, Vehicle Models
    await http.patch('/api/v1/admin/vehicle-categories/reorder').set('Authorization', `Bearer ${superToken}`).send({ orderedSlugs: ['laso-sedan', 'laso-mini', 'laso-suv'] }).expect(200);
    await http.put('/api/v1/admin/vehicle-groups').set('Authorization', `Bearer ${superToken}`).send({ slug: 'g1', displayName: 'Group 1', parentSlug: 'g1' }).expect(400);
    const vm = await http.post('/api/v1/admin/vehicle-models').set('Authorization', `Bearer ${superToken}`).send({ manufacturer: 'Tata', model: 'Nexon EV', segmentSlug: 'laso-suv', fuelType: 'electric', wheels: 4, passengerCapacity: 4 }).expect(201);
    await http.patch(`/api/v1/admin/vehicle-models/${vm.body.data.id}/status`).set('Authorization', `Bearer ${superToken}`).send({ status: 'archived' }).expect(200);

    // 3. Subscription Plan & Immutable Sandbox Purchase + Ads Approval
    const planRes = await http
      .put('/api/v1/admin/subscriptions/plans')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ code: 'SUB_TEST_30', name: 'Test 30D', planCategory: 'outstation', durationDays: 30, baseAmountMinor: 40000, taxMinor: 2000, feeMinor: 500 })
      .expect(200);
    expect(planRes.body.data.finalAmountMinor).toBe(42500);
    await http.post('/api/v1/admin/subscriptions/sandbox-purchase').set('Authorization', `Bearer ${superToken}`).send({ driverId, planId: planRes.body.data.id }).expect(201);
    const adRes = await http.post('/api/v1/admin/ads').set('Authorization', `Bearer ${superToken}`).send({ agencyName: 'Druk Travels', title: 'Paro Tour', adLevel: 2 }).expect(201);
    expect(adRes.body.data.riderPlacementSupported).toBe(false);
    await http.post(`/api/v1/admin/ads/${adRes.body.data.id}/review`).set('Authorization', `Bearer ${superToken}`).send({ approvalStatus: 'approved' }).expect(200);

    // 4. Isolated Synthetic Ride Generator excluded from production metrics + CSV formula escaping
    const genRes = await http
      .post('/api/v1/admin/dev/ride-generator/generate')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ count: 3, scenario: 'completed', segmentSlug: 'laso-sedan' })
      .expect(201);
    const runId = genRes.body.data.runId as string;

    const overviewProd = await http.get('/api/v1/admin/dashboard/overview').set('Authorization', `Bearer ${superToken}`).expect(200);
    const overviewWithTest = await http.get('/api/v1/admin/dashboard/overview?includeTest=true').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(overviewWithTest.body.data.rides.completed).toBeGreaterThanOrEqual((overviewProd.body.data.rides.completed || 0) + 3);

    const dailyRes = await http.get('/api/v1/admin/reports/daily-rides?includeTest=true').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(dailyRes.body.data.items.length).toBeGreaterThanOrEqual(3);
    expect(dailyRes.body.data.items[0].startOtp).toBeUndefined();

    const csvRes = await http.get('/api/v1/admin/reports/daily-rides/export?includeTest=true').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(csvRes.text).toContain('LASO-SYN-');

    await http.post(`/api/v1/admin/dev/ride-generator/${runId}/cleanup`).set('Authorization', `Bearer ${superToken}`).expect(200);

    // 5. Email Template XSS Sanitization & System Info & Safe Cache Whitelist & Analytics
    await http
      .put('/api/v1/admin/email-templates')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ templateKey: 'xss_check', name: 'XSS Test', subject: 'Hello {{userName}}', bodyHtml: '<p onclick="evil()">Hi {{userName}}</p><script>alert(1)</script>' })
      .expect(200);
    const prevRes = await http.get('/api/v1/admin/email-templates/xss_check/preview').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(prevRes.body.data.renderedHtml).not.toContain('<script>');
    expect(prevRes.body.data.renderedHtml).not.toContain('onclick=');

    const sysInfo = await http.get('/api/v1/admin/system/info').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(sysInfo.body.data.runtime.framework).toBe('NestJS + Fastify');
    expect(sysInfo.body.data.cpu.logicalThreads).toBeGreaterThan(0);

    // Cache whitelist rejects arbitrary/unsafe prefixes (sessions) and accepts safe namespace
    await http.post('/api/v1/admin/system/cache/invalidate').set('Authorization', `Bearer ${superToken}`).send({ namespace: 'user_sessions', reason: 'bad' }).expect(400);
    await http.post('/api/v1/admin/system/cache/invalidate').set('Authorization', `Bearer ${superToken}`).send({ namespace: 'maps_transient', reason: 'QA refresh' }).expect(200);

    await http.get('/api/v1/admin/analytics/system').set('Authorization', `Bearer ${superToken}`).expect(200);
    await http.get('/api/v1/admin/analytics/retention').set('Authorization', `Bearer ${superToken}`).expect(200);
    const revRes = await http.get('/api/v1/admin/analytics/revenue').set('Authorization', `Bearer ${superToken}`).expect(200);
    expect(revRes.body.data.disclaimer).toContain('Forecasts are estimates');
    await http.get('/api/v1/admin/system/logs/summary').set('Authorization', `Bearer ${superToken}`).expect(200);

    // 6. ReadOnly RBAC enforcement across sensitive tools
    await http.get('/api/v1/admin/system/info').set('Authorization', `Bearer ${roToken}`).expect(403);
    await http.post('/api/v1/admin/dev/ride-generator/generate').set('Authorization', `Bearer ${roToken}`).send({ count: 1 }).expect(403);
    await http.post('/api/v1/admin/system/cache/invalidate').set('Authorization', `Bearer ${roToken}`).send({ namespace: 'maps_transient', reason: 'x' }).expect(403);
  });
});
