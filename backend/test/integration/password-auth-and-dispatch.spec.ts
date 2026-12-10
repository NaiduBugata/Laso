import request from 'supertest';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';
import { hashPasswordArgon2id } from '../../src/common/utils/crypto.util';
import { ROLE_PERMISSION_MATRIX } from '../../src/modules/admin/admin-ops.service';
import { UserRole } from '../../src/contracts/enums';

const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Integration: Password Auth, Storage Uploads, Admin Approvals & Parcel Dispatch', () => {
  let ctx: IsolatedTestEnv;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('Rider & Driver password registration/login (BT & IN), no SMS OTP required, phoneVerified stays false', async () => {
    const http = request(ctx.app.getHttpServer());

    // Reject password mismatch
    await http
      .post('/api/v1/auth/password/register')
      .send({
        fullName: 'Pema Wangchuk',
        phone: '17665544',
        countryCode: 'BT',
        password: 'Password123!',
        confirmPassword: 'Mismatch123!',
        acceptedTerms: true,
      })
      .expect(400);

    // Reject non-BT/IN for rider
    await http
      .post('/api/v1/auth/password/register')
      .send({
        fullName: 'Outside User',
        phone: '2025550101',
        countryCode: 'US',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptedTerms: true,
      })
      .expect(400);

    // Register BT rider with password
    const btReg = await http
      .post('/api/v1/auth/password/register')
      .send({
        fullName: 'Pema Wangchuk',
        phone: '17665544',
        countryCode: 'BT',
        email: 'pema.pw@example.com',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptedTerms: true,
      })
      .expect(201);

    expect(btReg.body.data.accessToken).toBeTruthy();
    expect(btReg.body.data.refreshToken).toBeTruthy();
    expect(btReg.body.data.user.phoneVerified).toBe(false);
    expect(btReg.body.data.user.phoneE164).toBe('+97517665544');

    // Duplicate registration returns 409
    await http
      .post('/api/v1/auth/password/register')
      .send({
        fullName: 'Duplicate Rider',
        phone: '17665544',
        countryCode: 'BT',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptedTerms: true,
      })
      .expect(409);

    // Register IN rider
    const inReg = await http
      .post('/api/v1/auth/password/register')
      .send({
        fullName: 'Arjun Sharma',
        phone: '9876501234',
        countryCode: 'IN',
        password: 'IndiaPass123!',
        confirmPassword: 'IndiaPass123!',
        acceptedTerms: true,
      })
      .expect(201);
    expect(inReg.body.data.user.phoneE164).toBe('+919876501234');
    expect(inReg.body.data.user.phoneVerified).toBe(false);

    // Wrong password login rejected
    await http
      .post('/api/v1/auth/login')
      .send({ phone: '17665544', countryCode: 'BT', password: 'WrongPassword!' })
      .expect(401);

    // Valid password login succeeds
    const loginRes = await http
      .post('/api/v1/auth/login')
      .send({ phone: '17665544', countryCode: 'BT', password: 'Password123!' })
      .expect(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.user.phoneVerified).toBe(false);

    // Unauthenticated password enrollment fails (no phone-only account takeover)
    await http
      .post('/api/v1/auth/password/enroll')
      .send({ password: 'Takeover999!', confirmPassword: 'Takeover999!' })
      .expect(401);

    // Fresh rider dashboard/history starts empty (no mock trips/parcels/wallet funds)
    const [ridesRes, parcelsRes, walletRes] = await Promise.all([
      http.get('/api/v1/rides').set('Authorization', `Bearer ${loginRes.body.data.accessToken}`).expect(200),
      http.get('/api/v1/parcels').set('Authorization', `Bearer ${loginRes.body.data.accessToken}`).expect(200),
      http.get('/api/v1/wallet').set('Authorization', `Bearer ${loginRes.body.data.accessToken}`).expect(200),
    ]);
    expect(ridesRes.body.data.items || []).toHaveLength(0);
    expect(parcelsRes.body.data || []).toHaveLength(0);
    expect(walletRes.body.data.availableBalanceMinor).toBe(0);
  });

  test('Driver password auth, real KYC/vehicle upload, Admin approval unlocking dispatch, and parcel offer + OTP brute-force lockout', async () => {
    const http = request(ctx.app.getHttpServer());
    const adminModel = ctx.connection.model('AdminUser');
    await adminModel.create({
      email: 'ops.super@laso.bt',
      fullName: 'Ops Admin',
      role: UserRole.SUPER_ADMIN,
      permissions: ROLE_PERMISSION_MATRIX[UserRole.SUPER_ADMIN],
      passwordHash: await hashPasswordArgon2id('TestAdmin#2026!'),
      isActive: true,
      mfaEnabled: false,
    });
    const adminLogin = await http
      .post('/api/v1/admin/auth/login')
      .send({ email: 'ops.super@laso.bt', password: 'TestAdmin#2026!' })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    // Driver register with password
    const drvReg = await http
      .post('/api/v1/driver/auth/register')
      .send({
        fullName: 'Sangay Driver',
        phone: '17889900',
        countryCode: 'BT',
        password: 'DriverPass123!',
        confirmPassword: 'DriverPass123!',
        acceptedTerms: true,
      })
      .expect(201);

    const drvToken = drvReg.body.data.accessToken as string;
    const drvId = drvReg.body.data.user.id as string;
    expect(drvReg.body.data.user.kycStatus).toBe('not_submitted');
    expect(drvReg.body.data.user.phoneVerified).toBe(false);

    // Driver cannot go online before KYC + vehicle approval
    await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${drvToken}`)
      .send({ onlineStatus: 'online', latitude: 27.4712, longitude: 89.6339 })
      .expect(403);

    // Upload real PNG doc via storage upload endpoint
    const upDoc = await http
      .post('/api/v1/driver/onboarding/documents/upload')
      .set('Authorization', `Bearer ${drvToken}`)
      .send({ mimeType: 'image/png', base64Data: TINY_PNG_B64 })
      .expect(201);
    expect(upDoc.body.data.fileKey).toBeTruthy();
    expect(upDoc.body.data.viewUrl).toContain('/api/v1/storage/view');

    // Signed view URL works; tampered signature fails
    await http.get(upDoc.body.data.viewUrl).expect(200);
    await http.get(`${upDoc.body.data.viewUrl}0`).expect(401);

    // Register document & pending vehicle
    await http
      .post('/api/v1/driver/onboarding/documents')
      .set('Authorization', `Bearer ${drvToken}`)
      .send({
        docType: 'license',
        documentNumber: 'BT-DL-2026-88',
        fileKey: upDoc.body.data.fileKey,
      })
      .expect(201);

    const vehRes = await http
      .post('/api/v1/driver/onboarding/vehicles')
      .set('Authorization', `Bearer ${drvToken}`)
      .send({
        categorySlug: 'laso-mini',
        plateNumber: 'BP-1-A9988',
        makeModel: 'Hyundai i10',
        color: 'White',
        year: 2024,
      })
      .expect(201);
    const vehicleId = vehRes.body.data._id as string;

    // Pending vehicle did NOT pre-activate activeVehicleId or grant eligibility
    const drvDetailBefore = await http
      .get(`/api/v1/admin/drivers/${drvId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(drvDetailBefore.body.data.driver.activeVehicleId).toBeNull();
    expect(drvDetailBefore.body.data.documents[0].viewUrl).toContain('/api/v1/storage/view');

    // Admin approves KYC and vehicle
    await http
      .post(`/api/v1/admin/drivers/${drvId}/kyc-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);
    await http
      .post(`/api/v1/admin/vehicles/${vehicleId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);

    // Now driver goes online with real GPS coordinates
    const onlineRes = await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${drvToken}`)
      .send({ onlineStatus: 'online', latitude: 27.4712, longitude: 89.6339 })
      .expect(200);
    expect(onlineRes.body.data.onlineStatus).toBe('online');

    // Rider books a mini_car parcel -> transitions to searching and dispatches offer to eligible driver
    const riderLogin = await http
      .post('/api/v1/auth/login')
      .send({ phone: '17665544', countryCode: 'BT', password: 'Password123!' })
      .expect(200);
    const riderToken = riderLogin.body.data.accessToken as string;

    const pclCreate = await http
      .post('/api/v1/parcels')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4715,
        pickupLongitude: 89.6341,
        pickupAddress: 'Clock Tower Square',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.654,
        destinationAddress: 'Babesa Expressway',
        senderName: 'Pema Wangchuk',
        senderPhone: '+97517665544',
        recipientName: 'Kinley',
        recipientPhone: '+97517554433',
        vehicleType: 'mini_car',
        paymentMethod: 'cash',
        shipmentEntries: [{ label: 'Documents Box', quantity: 1, weightKg: 2, size: 'small', lengthCm: 20, widthCm: 20, heightCm: 10 }],
      })
      .expect(201);

    const parcelId = pclCreate.body.data.id as string;
    expect(pclCreate.body.data.status).toBe('searching');

    // Driver sees pending parcel offer via GET /driver/offers & accepts
    const offersRes = await http
      .get('/api/v1/driver/offers')
      .set('Authorization', `Bearer ${drvToken}`)
      .expect(200);
    expect(offersRes.body.data.parcelOffers.some((p: any) => p.parcelId === parcelId)).toBe(true);

    await http
      .post(`/api/v1/driver/parcels/${parcelId}/accept`)
      .set('Authorization', `Bearer ${drvToken}`)
      .expect(200);

    // 5 failed pickup OTP attempts lock pickup verification (429 on 6th)
    for (let i = 0; i < 5; i += 1) {
      await http
        .post(`/api/v1/driver/parcels/${parcelId}/status`)
        .set('Authorization', `Bearer ${drvToken}`)
        .send({ status: 'picked_up', otp: '0000' })
        .expect(401);
    }
    await http
      .post(`/api/v1/driver/parcels/${parcelId}/status`)
      .set('Authorization', `Bearer ${drvToken}`)
      .send({ status: 'picked_up', otp: pclCreate.body.data.pickupOtp })
      .expect(429);
  });
});
