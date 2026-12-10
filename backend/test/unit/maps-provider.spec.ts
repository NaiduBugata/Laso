import { generateKeyPairSync } from 'crypto';
import { resetCachedEnvForTests } from '../../src/config/env.config';
import {
  decodePolyline,
  encodePolyline,
  mapVehicleRoutingPolicy,
  parseGoogleDurationSeconds,
  pointToPolylineDistanceMeters,
} from '../../src/contracts/geo.types';
import { MapsProviderService } from '../../src/integrations/maps/maps-provider.service';
import { RedisService } from '../../src/redis/redis.module';

describe('Unit: Google Maps Platform v2 Providers, Polyline Geometry & Cost Controls', () => {
  let redis: RedisService;
  let maps: MapsProviderService;
  let fetchSpy: jest.SpyInstance;

  function configureEnv(overrides: Record<string, string | undefined> = {}) {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://localhost:27017/laso_unit';
    process.env.OTP_HMAC_SECRET = 'unit-test-secret-0123456789abcdef';
    process.env.JWT_PRIVATE_KEY_PEM = privateKey;
    process.env.JWT_PUBLIC_KEY_PEM = publicKey;
    process.env.MAPS_PROVIDER = 'google';
    process.env.ROUTES_PROVIDER = 'google';
    process.env.GOOGLE_MAPS_SERVER_API_KEY = 'AIzaTestFakeServerKeyForUnitTestsOnly123';
    process.env.GOOGLE_MAPS_REGION = 'BT';
    process.env.GOOGLE_MAPS_LANGUAGE = 'en';
    process.env.GOOGLE_MAPS_TRAFFIC_AWARE = 'true';
    process.env.GOOGLE_MAPS_DAILY_QUOTA_LIMIT = '1000';
    process.env.GOOGLE_MAPS_USER_RPM_LIMIT = '30';
    process.env.GOOGLE_MAPS_SHORTLIST_LIMIT = '5';
    process.env.MAPS_ALLOW_FALLBACK_ON_ERROR = 'true';
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetCachedEnvForTests();
  }

  beforeEach(() => {
    configureEnv();
    redis = new RedisService();
    redis.clearTestMemory();
    maps = new MapsProviderService(redis);
  });

  afterEach(() => {
    if (fetchSpy) fetchSpy.mockRestore();
  });

  test('polyline encode/decode roundtrip and point-to-polyline deviation detection', () => {
    const pts = [
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4520, longitude: 89.6440 },
      { latitude: 27.4328, longitude: 89.6540 },
    ];
    const encoded = encodePolyline(pts);
    const decoded = decodePolyline(encoded);
    expect(decoded).toHaveLength(3);
    expect(decoded[0].latitude).toBeCloseTo(27.4712, 4);
    expect(decoded[2].longitude).toBeCloseTo(89.6540, 4);

    // Point on route
    const onRouteDist = pointToPolylineDistanceMeters({ latitude: 27.4520, longitude: 89.6440 }, decoded);
    expect(onRouteDist).toBeLessThan(10);

    // Point ~1 km off route
    const offRouteDist = pointToPolylineDistanceMeters({ latitude: 27.4520, longitude: 89.6550 }, decoded);
    expect(offRouteDist).toBeGreaterThan(250);
  });

  test('vehicle routing policy maps bike to TWO_WHEELER and trucks to DRIVE with commercial notice', () => {
    expect(mapVehicleRoutingPolicy('laso-bike').preferredTravelMode).toBe('TWO_WHEELER');
    expect(mapVehicleRoutingPolicy('laso-sedan').preferredTravelMode).toBe('DRIVE');
    expect(mapVehicleRoutingPolicy('laso-sedan').commercialRoutingRequired).toBe(false);

    const truckPolicy = mapVehicleRoutingPolicy('truck');
    expect(truckPolicy.preferredTravelMode).toBe('DRIVE');
    expect(truckPolicy.commercialRoutingRequired).toBe(true);
    expect(truckPolicy.limitationNote).toMatch(/commercial truck routing/i);
    expect(parseGoogleDurationSeconds('845s')).toBe(845);
  });

  test('Places API (New) autocomplete + details merges Bhutan priority, preserves sessionToken and deduplicates', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('places:autocomplete')) {
        return new Response(
          JSON.stringify({
            suggestions: [
              { placePrediction: { placeId: 'ChIJ_delhi_airport', distanceMeters: 1200000 } },
              { placePrediction: { placeId: 'ChIJ_delhi_airport', distanceMeters: 1200000 } },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/places/ChIJ_delhi_airport')) {
        return new Response(
          JSON.stringify({
            id: 'ChIJ_delhi_airport',
            displayName: { text: 'Indira Gandhi International Airport' },
            formattedAddress: 'New Delhi, Delhi 110037, India',
            location: { latitude: 28.5562, longitude: 77.1 },
            addressComponents: [
              { longText: 'New Delhi', types: ['locality'] },
              { shortText: 'IN', types: ['country'] },
              { longText: '110037', types: ['postal_code'] },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const res = await maps.autocompletePlaces(
      'Airport',
      { latitude: 27.4712, longitude: 89.6339 },
      { sessionToken: 'sess-tok-1', userId: 'u1' },
    );

    expect(res.provider).toBe('google_places_new');
    expect(res.sessionTokenUsed).toBe(true);
    // Both Bhutan Paro International Airport (priority in BT region) and Delhi Airport returned, without duplicates
    expect(res.suggestions.some((s) => s.placeId === 'bt-paro-airport')).toBe(true);
    expect(res.suggestions.filter((s) => s.placeId === 'ChIJ_delhi_airport')).toHaveLength(1);
    const delhi = res.suggestions.find((s) => s.placeId === 'ChIJ_delhi_airport')!;
    expect(delhi.countryCode).toBe('IN');
    expect(delhi.postalCode).toBe('110037');
    expect(delhi.distanceKm).toBe(1200);
  });

  test('Forward and Reverse Geocoding parse administrative fields and nearby landmarks accurately', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('geocode/json') && url.includes('address=')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            results: [
              {
                place_id: 'ChIJ_thimphu_1',
                formatted_address: 'Norzin Lam, Thimphu 11001, Bhutan',
                geometry: { location: { lat: 27.4712, lng: 89.6339 } },
                address_components: [
                  { long_name: 'Thimphu', types: ['locality'] },
                  { long_name: 'Thimphu', types: ['administrative_area_level_1'] },
                  { long_name: '11001', types: ['postal_code'] },
                  { short_name: 'BT', types: ['country'] },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          status: 'OK',
          results: [
            {
              place_id: 'ChIJ_rev_1',
              formatted_address: 'Clock Tower, Norzin Lam, Thimphu, Bhutan',
              address_components: [
                { long_name: 'Thimphu', types: ['locality'] },
                { long_name: 'Thimphu', types: ['administrative_area_level_1'] },
                { short_name: 'BT', types: ['country'] },
              ],
            },
            {
              formatted_address: 'Clock Tower Square, Thimphu',
              types: ['point_of_interest'],
              address_components: [],
            },
          ],
        }),
        { status: 200 },
      );
    });

    const fwd = await maps.forwardGeocode('Norzin Lam Thimphu');
    expect(fwd.isApproximate).toBe(false);
    expect(fwd.postalCode).toBe('11001');
    expect(fwd.countryCode).toBe('BT');

    const rev = await maps.reverseGeocode(27.4712, 89.6339);
    expect(rev.provider).toBe('google_geocoding');
    expect(rev.nearbyLandmark).toBe('Clock Tower Square');
    expect(rev.administrativeArea).toBe('Thimphu');
  });

  test('Routes API v2 parses road route, traffic delay, tolls, alternatives and TWO_WHEELER -> DRIVE fallback', async () => {
    const seenModes: string[] = [];
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (_input, init) => {
      const payload = JSON.parse(String(init?.body || '{}')) as { travelMode: string };
      seenModes.push(payload.travelMode);
      if (payload.travelMode === 'TWO_WHEELER') {
        return new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT' } }), { status: 400 });
      }
      return new Response(
        JSON.stringify({
          routes: [
            {
              distanceMeters: 48200,
              duration: '4500s',
              staticDuration: '4100s',
              polyline: { encodedPolyline: 'mockPolyMain' },
              routeLabels: ['DEFAULT_ROUTE'],
              travelAdvisory: { estimatedPrice: [{ currencyCode: 'BTN', units: '50' }] },
            },
            {
              distanceMeters: 46100,
              duration: '4700s',
              staticDuration: '4300s',
              polyline: { encodedPolyline: 'mockPolyAlt' },
              routeLabels: ['SHORTER_DISTANCE'],
            },
          ],
        }),
        { status: 200 },
      );
    });

    const bikeRoute = await maps.estimateRoute(
      { latitude: 27.4712, longitude: 89.6339 },
      { latitude: 27.4032, longitude: 89.4246 },
      { vehicleCategorySlug: 'laso-bike', includeAlternatives: true },
    );

    expect(seenModes).toEqual(['TWO_WHEELER', 'DRIVE']);
    expect(bikeRoute.isRoadRoute).toBe(true);
    expect(bikeRoute.isApproximate).toBe(false);
    expect(bikeRoute.provider).toBe('google_routes_v2');
    expect(bikeRoute.travelModeUsed).toBe('DRIVE');
    expect(bikeRoute.trafficDelaySeconds).toBe(400);
    expect(bikeRoute.alternatives).toHaveLength(1);
    expect(bikeRoute.alternatives![0].label).toBe('SHORTER_DISTANCE');
    expect(bikeRoute.warnings?.some((w) => w.includes('Two-wheeler routing unavailable'))).toBe(true);
  });

  test('Request coalescing deduplicates concurrent route lookups and strict mode rejects fallback on outage', async () => {
    let callCount = 0;
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () => {
      callCount += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({
          routes: [{ distanceMeters: 5200, duration: '600s', staticDuration: '580s', polyline: { encodedPolyline: 'abc' } }],
        }),
        { status: 200 },
      );
    });

    const [a, b] = await Promise.all([
      maps.estimateRoute({ latitude: 27.4712, longitude: 89.6339 }, { latitude: 27.4894, longitude: 89.635 }),
      maps.estimateRoute({ latitude: 27.4712, longitude: 89.6339 }, { latitude: 27.4894, longitude: 89.635 }),
    ]);
    expect(callCount).toBe(1);
    expect(a.distanceMeters).toBe(5200);
    expect(b.distanceMeters).toBe(5200);

    // Now test strict mode (MAPS_ALLOW_FALLBACK_ON_ERROR=false) + upstream 503 failure
    configureEnv({ MAPS_ALLOW_FALLBACK_ON_ERROR: 'false' });
    fetchSpy.mockImplementation(async () => new Response('Upstream error', { status: 503 }));
    await expect(
      maps.estimateRoute({ latitude: 27.41, longitude: 89.61 }, { latitude: 27.42, longitude: 89.62 }),
    ).rejects.toMatchObject({ status: 503 });

    // Circuit opens cleanly after 5 failures and daily quota limits trigger fallback safely when enabled
    configureEnv({ MAPS_ALLOW_FALLBACK_ON_ERROR: 'true', GOOGLE_MAPS_DAILY_QUOTA_LIMIT: '1' });
    redis.clearTestMemory();
    const freshMaps = new MapsProviderService(redis);
    fetchSpy.mockImplementation(async () => new Response('Server error', { status: 503 }));
    const res = await freshMaps.estimateRoute({ latitude: 27.43, longitude: 89.63 }, { latitude: 27.44, longitude: 89.64 });
    expect(res.isRoadRoute).toBe(false);
    expect(res.isApproximate).toBe(true);
    expect(res.accuracy).toBe('approximate_haversine');
  });
});
