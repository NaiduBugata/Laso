import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createIsolatedTestApp, IsolatedTestEnv } from '../test-harness';
import { encodePolyline } from '../../src/contracts/geo.types';
import { resetCachedEnvForTests } from '../../src/config/env.config';

describe('Integration: Advanced Maps, Places New, Routes v2, Dispatch Matrix, Deviation & Compatibility', () => {
  let ctx: IsolatedTestEnv;
  let fetchSpy: jest.SpyInstance;

  beforeAll(async () => {
    ctx = await createIsolatedTestApp();
  });

  afterAll(async () => {
    if (fetchSpy) fetchSpy.mockRestore();
    if (ctx) await ctx.close();
  });

  afterEach(() => {
    if (fetchSpy) {
      fetchSpy.mockRestore();
    }
    process.env.MAPS_PROVIDER = 'fallback';
    process.env.ROUTES_PROVIDER = 'fallback';
    delete process.env.GOOGLE_MAPS_SERVER_API_KEY;
    resetCachedEnvForTests();
  });

  async function registerConsumer(phone: string) {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);
    const v = await http
      .post('/api/v1/auth/otp/verify')
      .send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login', deviceUuid: `dev-${phone}` })
      .expect(200);
    const reg = await http
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${v.body.data.onboardingToken}`)
      .send({
        firstName: 'Maps',
        lastName: 'Tester',
        preferredLocale: 'en',
        acceptedTermsVersion: '2026-01',
        acceptedPrivacyVersion: '2026-01',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })
      .expect(201);
    return reg.body.data.accessToken as string;
  }

  async function createApprovedDriver(phone: string, plate: string, lat: number, lng: number) {
    const http = request(ctx.app.getHttpServer());
    await http.post('/api/v1/driver/auth/otp/send').send({ phone, countryCode: 'BT', purpose: 'login' }).expect(200);
    const ver = await http.post('/api/v1/driver/auth/otp/verify').send({ phone, countryCode: 'BT', otp: '123456', purpose: 'login' }).expect(200);
    const token = ver.body.data.accessToken as string;
    const driverId = ver.body.data.user.id as string;

    await http
      .post('/api/v1/driver/onboarding/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Driver', lastName: plate, serviceRegionSlug: 'thimphu', languages: ['en'] })
      .expect(201);
    const veh = await http
      .post('/api/v1/driver/onboarding/vehicles')
      .set('Authorization', `Bearer ${token}`)
      .send({ categorySlug: 'laso-sedan', plateNumber: plate, makeModel: 'Hyundai Aura' })
      .expect(201);

    await ctx.connection.model('Driver').updateOne({ _id: driverId }, { $set: { kycStatus: 'approved', eligibleCategorySlugs: ['laso-sedan'] } });
    await ctx.connection.model('Vehicle').updateOne({ _id: veh.body.data._id }, { $set: { inspectionStatus: 'approved' } });
    await http
      .patch('/api/v1/driver/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ onlineStatus: 'online', latitude: lat, longitude: lng })
      .expect(200);

    return { token, driverId };
  }

  test('Places Autocomplete, Details, Forward/Reverse Geocode & Routes v2 with mocked Google responses & fallback honesty', async () => {
    const http = request(ctx.app.getHttpServer());
    const riderToken = await registerConsumer('+97517550001');

    // Enable Google mode cleanly for mocked Google API verification
    process.env.MAPS_PROVIDER = 'google';
    process.env.ROUTES_PROVIDER = 'google';
    process.env.GOOGLE_MAPS_SERVER_API_KEY = 'AIzaTestFakeIntegrationKey0001';
    process.env.GOOGLE_MAPS_TRAFFIC_AWARE = 'true';
    resetCachedEnvForTests();

    const realPolyline = encodePolyline([
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4510, longitude: 89.5300 },
      { latitude: 27.4032, longitude: 89.4246 },
    ]);

    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('places:autocomplete')) {
        return new Response(
          JSON.stringify({
            suggestions: [{ placePrediction: { placeId: 'ChIJ_ktm_1', distanceMeters: 410000 } }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/places/ChIJ_ktm_1')) {
        return new Response(
          JSON.stringify({
            id: 'ChIJ_ktm_1',
            displayName: { text: 'Tribhuvan International Airport' },
            formattedAddress: 'Kathmandu 44600, Nepal',
            location: { latitude: 27.6966, longitude: 85.3591 },
            addressComponents: [
              { longText: 'Kathmandu', types: ['locality'] },
              { shortText: 'NP', types: ['country'] },
              { longText: '44600', types: ['postal_code'] },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('geocode/json') && url.includes('address=')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            results: [
              {
                place_id: 'ChIJ_paro_fwd',
                formatted_address: 'Paro International Airport, Paro, Bhutan',
                geometry: { location: { lat: 27.4032, lng: 89.4246 } },
                address_components: [
                  { long_name: 'Paro', types: ['locality'] },
                  { short_name: 'BT', types: ['country'] },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('geocode/json') && url.includes('latlng=')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            results: [
              {
                place_id: 'ChIJ_rev_thimphu',
                formatted_address: 'Norzin Lam, Thimphu, Bhutan',
                address_components: [
                  { long_name: 'Thimphu', types: ['locality'] },
                  { short_name: 'BT', types: ['country'] },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('v2:computeRoutes')) {
        return new Response(
          JSON.stringify({
            routes: [
              {
                distanceMeters: 52400,
                duration: '4320s',
                staticDuration: '3900s',
                polyline: { encodedPolyline: realPolyline },
                routeLabels: ['DEFAULT_ROUTE'],
                travelAdvisory: { tollInfo: { estimatedPrice: [{ currencyCode: 'BTN', units: '40' }] } },
              },
              {
                distanceMeters: 49800,
                duration: '4600s',
                staticDuration: '4200s',
                polyline: { encodedPolyline: realPolyline },
                routeLabels: ['SHORTER_DISTANCE'],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    // 1. Autocomplete + Place details
    const acRes = await http
      .get('/api/v1/geo/places/autocomplete?query=Airport&latitude=27.4712&longitude=89.6339&sessionToken=tok1')
      .set('Authorization', `Bearer ${riderToken}`)
      .expect(200);
    expect(acRes.body.data.provider).toBe('google_places_new');
    expect(acRes.body.data.suggestions.some((s: { countryCode: string }) => s.countryCode === 'NP')).toBe(true);

    // 2. Forward & Reverse Geocode + invalid coordinates rejected
    const fwdRes = await http
      .get('/api/v1/geo/geocode/forward?address=Paro+Airport')
      .set('Authorization', `Bearer ${riderToken}`)
      .expect(200);
    expect(fwdRes.body.data.latitude).toBeCloseTo(27.4032, 4);

    const revRes = await http
      .get('/api/v1/geo/geocode/reverse?latitude=27.4712&longitude=89.6339')
      .set('Authorization', `Bearer ${riderToken}`)
      .expect(200);
    expect(revRes.body.data.countryCode).toBe('BT');
    await http
      .get('/api/v1/geo/geocode/reverse?latitude=95.0&longitude=89.6339')
      .set('Authorization', `Bearer ${riderToken}`)
      .expect(400);

    // 3. Road Route Estimate + Alternatives + Toll + Vehicle Policy
    const routeRes = await http
      .post('/api/v1/geo/routes/estimate')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        destinationLatitude: 27.4032,
        destinationLongitude: 89.4246,
        vehicleCategorySlug: 'truck',
        includeAlternatives: true,
      })
      .expect(201);
    expect(routeRes.body.data.isRoadRoute).toBe(true);
    expect(routeRes.body.data.isApproximate).toBe(false);
    expect(routeRes.body.data.distanceMeters).toBe(52400);
    expect(routeRes.body.data.trafficDelaySeconds).toBe(420);
    expect(routeRes.body.data.alternatives).toHaveLength(1);
    expect(routeRes.body.data.commercialRoutingRequired).toBe(true);
    expect(routeRes.body.data.serviceable).toBe(true);

    // 4. Rider Quotes use authoritative server road distance, toll and persist encodedPolyline
    const quotesRes = await http
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4032,
        destinationLongitude: 89.4246,
        destinationAddress: 'Paro Airport',
        rideType: 10,
        vehicleCategorySlug: 'laso-sedan',
      })
      .expect(200);
    const quote = quotesRes.body.data.quotes[0];
    expect(quote.distanceMeters).toBe(52400);
    expect(quote.isRoadRoute).toBe(true);
    expect(quote.encodedPolyline).toBe(realPolyline);
    expect(quote.breakdown.tollMinor).toBe(4000);

    // 5. Usage stats strictly blocked for consumers
    await http.get('/api/v1/geo/usage-stats').set('Authorization', `Bearer ${riderToken}`).expect(403);
  });

  test('Compute Route Matrix Dispatch Ranking, Destination Change, Tracking Deviation & Parcel Corridor Enforcement', async () => {
    const http = request(ctx.app.getHttpServer());
    const riderToken = await registerConsumer('+97517550002');
    const drvSlow = await createApprovedDriver('+97577550001', 'BP-1-M001', 27.4720, 89.6345);
    const drvFast = await createApprovedDriver('+97577550002', 'BP-1-M002', 27.4760, 89.6390);

    process.env.MAPS_PROVIDER = 'google';
    process.env.ROUTES_PROVIDER = 'google';
    process.env.GOOGLE_MAPS_SERVER_API_KEY = 'AIzaTestFakeIntegrationKey0002';
    resetCachedEnvForTests();

    const routePoly = encodePolyline([
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4894, longitude: 89.6350 },
    ]);
    const destChangedPoly = encodePolyline([
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4328, longitude: 89.6540 },
    ]);

    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('v2:computeRouteMatrix')) {
        // Assign faster road ETA (90s) to drvFast (further straight-line) and slower ETA (600s) to drvSlow
        return new Response(
          JSON.stringify([
            { originIndex: 0, destinationIndex: 0, condition: 'ROUTE_EXISTS', distanceMeters: 2800, duration: '600s', staticDuration: '580s' },
            { originIndex: 1, destinationIndex: 0, condition: 'ROUTE_EXISTS', distanceMeters: 900, duration: '90s', staticDuration: '85s' },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('v2:computeRoutes')) {
        const body = JSON.parse(String(init?.body || '{}')) as { destination?: { location?: { latLng?: { latitude: number } } } };
        const isDestChange = Math.abs((body.destination?.location?.latLng?.latitude || 0) - 27.4328) < 0.005;
        return new Response(
          JSON.stringify({
            routes: [
              {
                distanceMeters: isDestChange ? 5900 : 3200,
                duration: isDestChange ? '720s' : '420s',
                staticDuration: isDestChange ? '690s' : '400s',
                polyline: { encodedPolyline: isDestChange ? destChangedPoly : routePoly },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const qRes = await http
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4894,
        destinationLongitude: 89.6350,
        destinationAddress: 'Tashichho Dzong',
        rideType: 10,
        vehicleCategorySlug: 'laso-sedan',
      })
      .expect(200);

    const rideRes = await http
      .post('/api/v1/rides')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        fareQuoteToken: qRes.body.data.quotes[0].fareQuoteToken,
        vehicleCategorySlug: 'laso-sedan',
        rideType: 10,
        paymentMethod: 'cash',
      })
      .expect(201);
    const ride = rideRes.body.data;
    expect(ride.encodedPolyline).toBe(routePoly);

    // Check DispatchOffer persisted Route Matrix ETAs
    const offers = (await ctx.connection.model('RideDispatchOffer').find({ rideId: ride.id }).lean().exec()) as unknown as Array<{
      driverId: { toString(): string };
      distanceToPickupMeters: number;
      estimatedArrivalSeconds: number;
    }>;
    expect(offers.length).toBe(2);
    const fastOffer = offers.find((o) => o.driverId.toString() === drvFast.driverId)!;
    const slowOffer = offers.find((o) => o.driverId.toString() === drvSlow.driverId)!;
    expect(fastOffer.estimatedArrivalSeconds).toBe(90);
    expect(slowOffer.estimatedArrivalSeconds).toBe(600);

    // Fast driver accepts, marks arrived, verifies OTP -> ONGOING
    await http.post(`/api/v1/driver/rides/${ride.id}/accept`).set('Authorization', `Bearer ${drvFast.token}`).expect(200);
    await http.post('/api/v1/driver/me/location').set('Authorization', `Bearer ${drvFast.token}`).send({ latitude: 27.4712, longitude: 89.6339 }).expect(200);
    await http.post(`/api/v1/driver/rides/${ride.id}/arrived`).set('Authorization', `Bearer ${drvFast.token}`).expect(200);
    await http
      .post(`/api/v1/driver/rides/${ride.id}/verify-otp`)
      .set('Authorization', `Bearer ${drvFast.token}`)
      .send({ otp: ride.startOtp })
      .expect(200);

    // Invalid / future GPS rejected
    await http.post('/api/v1/driver/me/location').set('Authorization', `Bearer ${drvFast.token}`).send({ latitude: 95, longitude: 89.63 }).expect(400);
    await http
      .post('/api/v1/driver/me/location')
      .set('Authorization', `Bearer ${drvFast.token}`)
      .send({ latitude: 27.475, longitude: 89.635, recordedAt: new Date(Date.now() + 600_000).toISOString() })
      .expect(400);

    // Socket listener verifies route deviation recalculation + destination change event
    const socket = ioClient(ctx.baseUrl, { auth: { token: riderToken }, transports: ['websocket'] });
    await new Promise<void>((res) => socket.on('connect', res));
    socket.emit('ride:subscribe', { rideId: ride.id });
    const locEvents: Array<Record<string, unknown>> = [];
    const statusEvents: Array<Record<string, unknown>> = [];
    socket.on('driver_location', (p) => locEvents.push(p));
    socket.on('rideStatus', (p) => statusEvents.push(p));

    // Off-route ping (~1km East of routePoly -> >= 250m deviation)
    const devPing = await http
      .post('/api/v1/driver/me/location')
      .set('Authorization', `Bearer ${drvFast.token}`)
      .send({ latitude: 27.4800, longitude: 89.6460, speedMps: 10 })
      .expect(200);
    expect(devPing.body.data.routeDeviated).toBe(true);
    expect(devPing.body.data.distanceRemainingMeters).toBeGreaterThan(0);
    expect(devPing.body.data.recalculatedPolyline).toBe(routePoly);

    // Mid-ride destination change recalculates route + emits updated polyline
    const destChange = await http
      .post(`/api/v1/rides/${ride.id}/destination-change`)
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ latitude: 27.4328, longitude: 89.6540, address: 'Babesa Express Highway' })
      .expect(200);
    expect(destChange.body.data.estimatedDistanceMeters).toBe(5900);
    expect(destChange.body.data.encodedPolyline).toBe(destChangedPoly);

    await new Promise((r) => setTimeout(r, 150));
    expect(locEvents.some((e) => e.routeDeviated === true)).toBe(true);
    expect(statusEvents.some((e) => e.encodedPolyline === destChangedPoly)).toBe(true);
    socket.disconnect();

    // Parcel quoting returns road route & enforces cross-border unapproved rejection
    const pclQuote = await http
      .post('/api/v1/parcels/quotes')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.4328,
        destinationLongitude: 89.6540,
        destinationAddress: 'Babesa, Thimphu',
        shipmentEntries: [{ label: 'Docs', quantity: 1, weightKg: 1, size: 'small', lengthCm: 20, widthCm: 15, heightCm: 5 }],
      })
      .expect(200);
    expect(pclQuote.body.data.route.isRoadRoute).toBe(true);
    expect(pclQuote.body.data.route.distanceMeters).toBe(5900);

    await http
      .post('/api/v1/parcels/quotes')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickupLatitude: 27.4712,
        pickupLongitude: 89.6339,
        pickupAddress: 'Clock Tower, Thimphu',
        destinationLatitude: 27.7172,
        destinationLongitude: 85.3240,
        destinationAddress: 'Kathmandu, Nepal',
        isInternational: true,
        destinationCountryCode: 'NP',
        shipmentEntries: [{ label: 'Box', quantity: 1, weightKg: 2, size: 'small', lengthCm: 20, widthCm: 15, heightCm: 10 }],
      })
      .expect(422);
  });
});
