import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DomainException } from '../../common/filters/http-exception.filter';
import { loadEnv } from '../../config/env.config';
import {
  encodePolyline,
  haversineDistanceKm,
  isValidLatLng,
  LatLngDto,
  mapVehicleRoutingPolicy,
  parseGoogleDurationSeconds,
} from '../../contracts/geo.types';
import { RedisService } from '../../redis/redis.module';

export interface PlaceSuggestion {
  placeId: string;
  name: string;
  address: string;
  countryCode: string;
  city?: string;
  administrativeArea?: string;
  postalCode?: string;
  plusCode?: string;
  latitude: number;
  longitude: number;
  distanceKm?: number;
  source: 'google_places_v1' | 'google_geocoding' | 'bhutan_poi' | 'fallback';
}

export interface ForwardGeocodeResult {
  placeId?: string;
  address: string;
  city: string;
  administrativeArea?: string;
  postalCode?: string;
  countryCode: string;
  nearbyLandmark?: string;
  latitude: number;
  longitude: number;
  isApproximate: boolean;
  provider: string;
}

export interface ReverseGeocodeResult {
  placeId?: string;
  address: string;
  city: string;
  administrativeArea?: string;
  postalCode?: string;
  countryCode: string;
  nearbyLandmark?: string;
  latitude: number;
  longitude: number;
  isApproximate: boolean;
  provider: string;
}

export interface AlternativeRouteItem {
  label: string;
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds?: number;
  encodedPolyline: string;
}

export interface RouteEstimateOptions {
  vehicleCategorySlug?: string;
  intermediates?: LatLngDto[];
  includeAlternatives?: boolean;
  userId?: string;
  allowApproximation?: boolean;
}

export interface RouteEstimateResult {
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds?: number;
  trafficDelaySeconds?: number;
  encodedPolyline: string;
  isRoadRoute: boolean;
  isApproximate: boolean;
  accuracy: 'exact_road' | 'approximate_haversine';
  provider: string;
  travelModeUsed?: 'DRIVE' | 'TWO_WHEELER';
  commercialRoutingRequired?: boolean;
  warnings?: string[];
  tollEstimate?: { currencyCode: string; amountMinor: number } | null;
  alternatives?: AlternativeRouteItem[];
}

export interface RouteMatrixEntry {
  originIndex: number;
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds?: number;
  isRoadRoute: boolean;
  provider: string;
}

export const VERIFIED_BHUTAN_POIS: Array<{
  placeId: string;
  name: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
}> = [
  { placeId: 'bt-thimphu-clock-tower', name: 'Clock Tower Square', address: 'Norzin Lam, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4712, longitude: 89.6339 },
  { placeId: 'bt-thimphu-tashichho-dzong', name: 'Tashichho Dzong', address: 'Chhogyal Lam, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4894, longitude: 89.6350 },
  { placeId: 'bt-thimphu-jdwnrh', name: 'JDWNRH Hospital', address: 'Menkhang Lam, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4682, longitude: 89.6391 },
  { placeId: 'bt-thimphu-buddha-dordenma', name: 'Buddha Dordenma', address: 'Kuenselphodrang, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4439, longitude: 89.6455 },
  { placeId: 'bt-thimphu-babesa', name: 'Babesa Express Highway', address: 'Babesa, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4328, longitude: 89.6540 },
  { placeId: 'bt-thimphu-motithang', name: 'Motithang', address: 'Motithang, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4795, longitude: 89.6224 },
  { placeId: 'bt-thimphu-changlimithang', name: 'Changlimithang Stadium', address: 'Chubachu, Thimphu, Bhutan', city: 'Thimphu', latitude: 27.4715, longitude: 89.6414 },
  { placeId: 'bt-paro-airport', name: 'Paro International Airport', address: 'Paro Valley, Paro, Bhutan', city: 'Paro', latitude: 27.4032, longitude: 89.4246 },
  { placeId: 'bt-paro-town', name: 'Paro Town Center', address: 'Tshongdue, Paro, Bhutan', city: 'Paro', latitude: 27.4287, longitude: 89.4164 },
  { placeId: 'bt-paro-taktsang', name: 'Paro Taktsang Base', address: 'Ramthangka, Paro, Bhutan', city: 'Paro', latitude: 27.4919, longitude: 89.3635 },
  { placeId: 'bt-punakha-dzong', name: 'Punakha Dzong', address: 'Punakha Valley, Punakha, Bhutan', city: 'Punakha', latitude: 27.5821, longitude: 89.8631 },
  { placeId: 'bt-punakha-khuruthang', name: 'Khuruthang Town', address: 'Khuruthang, Punakha, Bhutan', city: 'Punakha', latitude: 27.5515, longitude: 89.8732 },
  { placeId: 'bt-phuentsholing-gate', name: 'Phuentsholing Bhutan Gate', address: 'Zangto Pelri Lam, Phuentsholing, Bhutan', city: 'Phuentsholing', latitude: 26.8516, longitude: 89.3884 },
  { placeId: 'bt-phuentsholing-bus', name: 'Phuentsholing Bus Terminal', address: 'Phuentsholing, Chukha, Bhutan', city: 'Phuentsholing', latitude: 26.8551, longitude: 89.3860 },
  { placeId: 'bt-gelephu-town', name: 'Gelephu Town Center', address: 'Gelephu, Sarpang, Bhutan', city: 'Gelephu', latitude: 26.8706, longitude: 90.4856 },
  { placeId: 'bt-bumthang-jakar', name: 'Jakar Town', address: 'Chamkhar, Bumthang, Bhutan', city: 'Bumthang', latitude: 27.5491, longitude: 90.7525 },
  { placeId: 'bt-wangdue-town', name: 'Bajo Town Center', address: 'Bajo, Wangdue Phodrang, Bhutan', city: 'Wangdue Phodrang', latitude: 27.4862, longitude: 89.8992 },
  { placeId: 'bt-trongsa-dzong', name: 'Trongsa Dzong', address: 'Trongsa, Bhutan', city: 'Trongsa', latitude: 27.5026, longitude: 90.5072 },
  { placeId: 'bt-mongar-town', name: 'Mongar Town', address: 'Mongar, Bhutan', city: 'Mongar', latitude: 27.2747, longitude: 91.2396 },
  { placeId: 'bt-samdrup-jongkhar', name: 'Samdrup Jongkhar Gate', address: 'Samdrup Jongkhar, Bhutan', city: 'Samdrup Jongkhar', latitude: 26.8007, longitude: 91.5052 },
];

type AddressComponent = {
  longText?: string;
  shortText?: string;
  long_name?: string;
  short_name?: string;
  types: string[];
};

function extractAddressMeta(components?: AddressComponent[]) {
  const find = (types: string[]) =>
    components?.find((c) => types.some((t) => c.types?.includes(t)));
  const country = find(['country']);
  const city = find(['locality', 'postal_town', 'administrative_area_level_2']);
  const admin = find(['administrative_area_level_1']);
  const postal = find(['postal_code']);

  return {
    countryCode: (country?.shortText || country?.short_name || '').toUpperCase() || 'BT',
    city: city?.longText || city?.long_name || '',
    administrativeArea: admin?.longText || admin?.long_name || '',
    postalCode: postal?.longText || postal?.long_name || '',
  };
}

function parseTollMinor(
  tollInfo?: { estimatedPrice?: Array<{ currencyCode?: string; units?: string; nanos?: number }> },
): { currencyCode: string; amountMinor: number } | null {
  const first = tollInfo?.estimatedPrice?.[0];
  if (!first?.currencyCode) return null;
  const units = Number(first.units || 0);
  const nanos = Number(first.nanos || 0);
  const major = units + nanos / 1e9;
  if (!Number.isFinite(major) || major <= 0) return null;
  return {
    currencyCode: first.currencyCode.toUpperCase(),
    amountMinor: Math.round(major * 100),
  };
}

@Injectable()
export class MapsProviderService {
  private readonly logger = new Logger(MapsProviderService.name);
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly cbState = new Map<string, { failures: number; openUntil: number }>();
  private readonly dailyCounters = new Map<string, number>();

  constructor(private readonly redis: RedisService) {}

  private coalesce<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const active = this.inFlight.get(key) as Promise<T> | undefined;
    if (active) return active;
    const promise = fn().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  private isCircuitOpen(service: string): boolean {
    const state = this.cbState.get(service);
    if (!state) return false;
    if (Date.now() > state.openUntil) {
      this.cbState.delete(service);
      return false;
    }
    return state.failures >= 5;
  }

  private recordSuccess(service: string): void {
    this.cbState.delete(service);
  }

  private recordFailure(service: string): void {
    const prev = this.cbState.get(service) || { failures: 0, openUntil: 0 };
    const nextFailures = prev.failures + 1;
    this.cbState.set(service, {
      failures: nextFailures,
      openUntil: nextFailures >= 5 ? Date.now() + 30_000 : 0,
    });
  }

  private async checkUserQuota(userId: string | undefined, bucket: string): Promise<void> {
    if (!userId) return;
    const env = loadEnv();
    const count = await this.redis.incrWithWindow(`maps:rl:${bucket}:${userId}`, 60);
    if (count > env.GOOGLE_MAPS_USER_RPM_LIMIT) {
      throw new DomainException(
        'MAPS_RATE_LIMIT_EXCEEDED',
        'Location search rate limit reached. Please try again in a few seconds.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async reserveDailyQuota(apiName: string): Promise<boolean> {
    const env = loadEnv();
    const day = new Date().toISOString().slice(0, 10);
    const key = `maps:quota:${day}:${apiName}`;
    const count = await this.redis.incrWithWindow(key, 86400);
    this.dailyCounters.set(key, count);
    if (count > env.GOOGLE_MAPS_DAILY_QUOTA_LIMIT) {
      this.logger.warn(`Google Maps daily quota cap (${env.GOOGLE_MAPS_DAILY_QUOTA_LIMIT}) reached for ${apiName}.`);
      return false;
    }
    return true;
  }

  private async fetchGoogleJson<T>(
    serviceName: string,
    url: string,
    init: RequestInit,
  ): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
    const env = loadEnv();
    const maxAttempts = 2; // Strictly bounded: initial attempt + at most 1 retry on 5xx/429/network
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), env.GOOGLE_MAPS_TIMEOUT_MS);
      try {
        const resp = await fetch(url, { ...init, signal: controller.signal });
        clearTimeout(timer);

        if (resp.ok) {
          this.recordSuccess(serviceName);
          return { ok: true, status: resp.status, data: (await resp.json()) as T };
        }

        const errText = await resp.text().catch(() => '');
        const safeErr = errText.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]').slice(0, 240);
        if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
          // Do not retry client / credential / unsupported argument errors
          if (resp.status === 403 || resp.status === 401) {
            this.recordFailure(serviceName);
          }
          return { ok: false, status: resp.status, data: null, errorText: safeErr };
        }

        this.recordFailure(serviceName);
        if (attempt === maxAttempts) {
          return { ok: false, status: resp.status, data: null, errorText: safeErr };
        }
      } catch (err) {
        clearTimeout(timer);
        this.recordFailure(serviceName);
        if (attempt === maxAttempts) {
          return { ok: false, status: 504, data: null, errorText: (err as Error).message };
        }
      }
      await new Promise((r) => setTimeout(r, 150 * attempt));
    }
    return { ok: false, status: 500, data: null };
  }

  private deduplicateSuggestions(items: PlaceSuggestion[]): PlaceSuggestion[] {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const out: PlaceSuggestion[] = [];
    for (const item of items) {
      const normKey = `${item.name.trim().toLowerCase()}|${item.address.trim().toLowerCase()}`;
      if (seenIds.has(item.placeId) || seenKeys.has(normKey)) continue;
      seenIds.add(item.placeId);
      seenKeys.add(normKey);
      out.push(item);
    }
    return out;
  }

  async autocompletePlaces(
    query: string,
    bias?: LatLngDto,
    options?: { sessionToken?: string; regionCode?: string; languageCode?: string; userId?: string },
  ): Promise<{
    suggestions: PlaceSuggestion[];
    provider: string;
    externalMapsConfigured: boolean;
    sessionTokenUsed: boolean;
  }> {
    if (bias && !isValidLatLng(bias.latitude, bias.longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Location bias coordinates are invalid.', HttpStatus.BAD_REQUEST);
    }
    await this.checkUserQuota(options?.userId, 'autocomplete');

    const env = loadEnv();
    const rawQuery = query.trim();
    const q = rawQuery.toLowerCase();
    const regionCode = (options?.regionCode || env.GOOGLE_MAPS_REGION || 'BT').toUpperCase();
    const languageCode = options?.languageCode || env.GOOGLE_MAPS_LANGUAGE || 'en';
    const externalMapsConfigured = Boolean(env.GOOGLE_MAPS_SERVER_API_KEY && env.MAPS_PROVIDER === 'google');

    const cacheKey = `maps:ac:v2:${q}:${regionCode}:${languageCode}:${bias ? `${bias.latitude.toFixed(2)},${bias.longitude.toFixed(2)}` : 'none'}`;
    if (!options?.sessionToken) {
      const cached = await this.redis.getJson<{
        suggestions: PlaceSuggestion[];
        provider: string;
        externalMapsConfigured: boolean;
        sessionTokenUsed: boolean;
      }>(cacheKey);
      if (cached) return cached;
    }

    return this.coalesce(cacheKey, async () => {
      const bhutanMatches: PlaceSuggestion[] = VERIFIED_BHUTAN_POIS.filter((poi) => {
        if (!q) return true;
        return (
          poi.name.toLowerCase().includes(q) ||
          poi.address.toLowerCase().includes(q) ||
          poi.city.toLowerCase().includes(q)
        );
      }).map((poi) => ({
        placeId: poi.placeId,
        name: poi.name,
        address: poi.address,
        countryCode: 'BT',
        city: poi.city,
        latitude: poi.latitude,
        longitude: poi.longitude,
        distanceKm: bias ? Number(haversineDistanceKm(bias, poi).toFixed(2)) : undefined,
        source: 'bhutan_poi',
      }));

      if (rawQuery.length > 0 && externalMapsConfigured && !this.isCircuitOpen('places_autocomplete')) {
        const quotaOk = await this.reserveDailyQuota('places_autocomplete');
        if (quotaOk) {
          const payload: Record<string, unknown> = {
            input: rawQuery,
            languageCode,
            regionCode,
          };
          if (options?.sessionToken) {
            payload.sessionToken = options.sessionToken;
          }
          if (bias) {
            payload.locationBias = {
              circle: {
                center: { latitude: bias.latitude, longitude: bias.longitude },
                radius: 50000.0,
              },
            };
            payload.origin = { latitude: bias.latitude, longitude: bias.longitude };
          }

          const resp = await this.fetchGoogleJson<{
            suggestions?: Array<{
              placePrediction?: {
                placeId?: string;
                text?: { text?: string };
                structuredFormat?: {
                  mainText?: { text?: string };
                  secondaryText?: { text?: string };
                };
                distanceMeters?: number;
              };
            }>;
          }>('places_autocomplete', 'https://places.googleapis.com/v1/places:autocomplete', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': env.GOOGLE_MAPS_SERVER_API_KEY!,
              'X-Goog-FieldMask':
                'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.distanceMeters',
            },
            body: JSON.stringify(payload),
          });

          if (resp.ok && Array.isArray(resp.data?.suggestions)) {
            const preds = resp.data!.suggestions
              .map((s) => s.placePrediction)
              .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
              .slice(0, 6);

            const detailItems = await Promise.all(
              preds.map(async (pred) => {
                const detail = await this.getPlaceDetails(pred.placeId!, {
                  sessionToken: options?.sessionToken,
                  languageCode,
                });
                if (!detail) return null;
                if (typeof pred.distanceMeters === 'number' && pred.distanceMeters >= 0) {
                  detail.distanceKm = Number((pred.distanceMeters / 1000).toFixed(2));
                } else if (bias) {
                  detail.distanceKm = Number(haversineDistanceKm(bias, detail).toFixed(2));
                }
                return detail;
              }),
            );

            const resolved = detailItems.filter((item): item is PlaceSuggestion => Boolean(item));
            // Keep Bhutan POIs ahead when region is BT and local matches exist
            const combined =
              regionCode === 'BT'
                ? this.deduplicateSuggestions([...bhutanMatches, ...resolved])
                : this.deduplicateSuggestions([...resolved, ...bhutanMatches]);

            if (combined.length > 0) {
              const result = {
                suggestions: combined.slice(0, 12),
                provider: 'google_places_new',
                externalMapsConfigured: true,
                sessionTokenUsed: Boolean(options?.sessionToken),
              };
              if (!options?.sessionToken) {
                await this.redis.setJson(cacheKey, result, 300);
              }
              return result;
            }
          }

          // Plus codes / exact postal addresses fallback via Forward Geocoding
          const geocoded = await this.forwardGeocode(rawQuery, { regionCode, languageCode }).catch(() => null);
          if (geocoded && geocoded.provider === 'google_geocoding') {
            const combined = this.deduplicateSuggestions([
              ...bhutanMatches,
              {
                placeId: geocoded.placeId || `geo:${geocoded.latitude.toFixed(5)},${geocoded.longitude.toFixed(5)}`,
                name: geocoded.nearbyLandmark || geocoded.city || rawQuery,
                address: geocoded.address,
                countryCode: geocoded.countryCode,
                city: geocoded.city,
                administrativeArea: geocoded.administrativeArea,
                postalCode: geocoded.postalCode,
                latitude: geocoded.latitude,
                longitude: geocoded.longitude,
                distanceKm: bias ? Number(haversineDistanceKm(bias, geocoded).toFixed(2)) : undefined,
                source: 'google_geocoding',
              },
            ]);
            return {
              suggestions: combined.slice(0, 12),
              provider: 'google_geocoding',
              externalMapsConfigured: true,
              sessionTokenUsed: Boolean(options?.sessionToken),
            };
          }
        }
      }

      if (rawQuery.length > 0 && !env.MAPS_ALLOW_FALLBACK_ON_ERROR && externalMapsConfigured) {
        throw new DomainException(
          'MAPS_PROVIDER_UNAVAILABLE',
          'Location search service is temporarily unavailable.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      const out = {
        suggestions: this.deduplicateSuggestions(bhutanMatches).slice(0, 12),
        provider: 'bhutan_poi_fallback',
        externalMapsConfigured,
        sessionTokenUsed: Boolean(options?.sessionToken),
      };
      await this.redis.setJson(cacheKey, out, 300);
      return out;
    });
  }

  async getPlaceDetails(
    placeId: string,
    options?: { sessionToken?: string; languageCode?: string },
  ): Promise<PlaceSuggestion | null> {
    const cleanId = placeId.trim();
    const local = VERIFIED_BHUTAN_POIS.find((p) => p.placeId === cleanId);
    if (local) {
      return {
        placeId: local.placeId,
        name: local.name,
        address: local.address,
        countryCode: 'BT',
        city: local.city,
        latitude: local.latitude,
        longitude: local.longitude,
        source: 'bhutan_poi',
      };
    }

    const env = loadEnv();
    const languageCode = options?.languageCode || env.GOOGLE_MAPS_LANGUAGE || 'en';
    const cacheKey = `maps:det:v2:${cleanId}:${languageCode}`;
    if (!options?.sessionToken) {
      const cached = await this.redis.getJson<PlaceSuggestion>(cacheKey);
      if (cached) return cached;
    }

    if (env.MAPS_PROVIDER === 'google' && env.GOOGLE_MAPS_SERVER_API_KEY && !this.isCircuitOpen('places_details')) {
      const quotaOk = await this.reserveDailyQuota('places_details');
      if (quotaOk) {
        const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`);
        url.searchParams.set('languageCode', languageCode);
        if (options?.sessionToken) {
          url.searchParams.set('sessionToken', options.sessionToken);
        }

        const resp = await this.fetchGoogleJson<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          shortFormattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          plusCode?: { globalCode?: string };
          addressComponents?: AddressComponent[];
        }>('places_details', url.toString(), {
          method: 'GET',
          headers: {
            'X-Goog-Api-Key': env.GOOGLE_MAPS_SERVER_API_KEY,
            'X-Goog-FieldMask':
              'id,displayName,formattedAddress,shortFormattedAddress,location,plusCode,addressComponents',
          },
        });

        if (resp.ok && resp.data?.location && isValidLatLng(Number(resp.data.location.latitude), Number(resp.data.location.longitude))) {
          const meta = extractAddressMeta(resp.data.addressComponents);
          const detail: PlaceSuggestion = {
            placeId: resp.data.id || cleanId,
            name: resp.data.displayName?.text || resp.data.shortFormattedAddress || resp.data.formattedAddress || cleanId,
            address: resp.data.formattedAddress || resp.data.shortFormattedAddress || '',
            countryCode: meta.countryCode,
            city: meta.city,
            administrativeArea: meta.administrativeArea,
            postalCode: meta.postalCode,
            plusCode: resp.data.plusCode?.globalCode,
            latitude: Number(resp.data.location.latitude),
            longitude: Number(resp.data.location.longitude),
            source: 'google_places_v1',
          };
          if (!options?.sessionToken) {
            await this.redis.setJson(cacheKey, detail, 300);
          }
          return detail;
        }
      }
    }
    return null;
  }

  async forwardGeocode(
    address: string,
    options?: { regionCode?: string; languageCode?: string; userId?: string },
  ): Promise<ForwardGeocodeResult> {
    const cleanAddr = address.trim();
    if (!cleanAddr) {
      throw new DomainException('ADDRESS_REQUIRED', 'Address query is required for forward geocoding.', HttpStatus.BAD_REQUEST);
    }
    await this.checkUserQuota(options?.userId, 'geocode');

    const env = loadEnv();
    const regionCode = (options?.regionCode || env.GOOGLE_MAPS_REGION || 'BT').toUpperCase();
    const languageCode = options?.languageCode || env.GOOGLE_MAPS_LANGUAGE || 'en';
    const cacheKey = `maps:fwd:${cleanAddr.toLowerCase()}:${regionCode}:${languageCode}`;
    const cached = await this.redis.getJson<ForwardGeocodeResult>(cacheKey);
    if (cached) return cached;

    return this.coalesce(cacheKey, async () => {
      if (env.MAPS_PROVIDER === 'google' && env.GOOGLE_MAPS_SERVER_API_KEY && !this.isCircuitOpen('geocoding')) {
        const quotaOk = await this.reserveDailyQuota('geocoding');
        if (quotaOk) {
          const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
          url.searchParams.set('address', cleanAddr);
          url.searchParams.set('region', regionCode);
          url.searchParams.set('language', languageCode);
          url.searchParams.set('key', env.GOOGLE_MAPS_SERVER_API_KEY);

          const resp = await this.fetchGoogleJson<{
            status: string;
            results?: Array<{
              place_id?: string;
              formatted_address: string;
              geometry: { location: { lat: number; lng: number } };
              address_components: AddressComponent[];
            }>;
          }>('geocoding', url.toString(), { method: 'GET' });

          if (resp.ok && resp.data?.status === 'OK' && resp.data.results?.length) {
            const top = resp.data.results[0];
            const meta = extractAddressMeta(top.address_components);
            const result: ForwardGeocodeResult = {
              placeId: top.place_id,
              address: top.formatted_address,
              city: meta.city,
              administrativeArea: meta.administrativeArea,
              postalCode: meta.postalCode,
              countryCode: meta.countryCode,
              latitude: top.geometry.location.lat,
              longitude: top.geometry.location.lng,
              isApproximate: false,
              provider: 'google_geocoding',
            };
            await this.redis.setJson(cacheKey, result, 1800);
            return result;
          }
        }
      }

      const q = cleanAddr.toLowerCase();
      const poi = VERIFIED_BHUTAN_POIS.find(
        (p) => p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.address.toLowerCase().includes(q),
      );
      if (poi) {
        const result: ForwardGeocodeResult = {
          placeId: poi.placeId,
          address: poi.address,
          city: poi.city,
          countryCode: 'BT',
          nearbyLandmark: poi.name,
          latitude: poi.latitude,
          longitude: poi.longitude,
          isApproximate: true,
          provider: 'bhutan_poi_fallback',
        };
        await this.redis.setJson(cacheKey, result, 300);
        return result;
      }

      throw new DomainException('ADDRESS_NOT_FOUND', `Could not resolve address "${cleanAddr}".`, HttpStatus.NOT_FOUND);
    });
  }

  async reverseGeocode(
    latitude: number,
    longitude: number,
    options?: { languageCode?: string; userId?: string },
  ): Promise<ReverseGeocodeResult> {
    if (!isValidLatLng(latitude, longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Invalid latitude or longitude supplied.', HttpStatus.BAD_REQUEST);
    }
    await this.checkUserQuota(options?.userId, 'reverse_geocode');

    const env = loadEnv();
    const languageCode = options?.languageCode || env.GOOGLE_MAPS_LANGUAGE || 'en';
    const cacheKey = `maps:rev:v2:${latitude.toFixed(5)},${longitude.toFixed(5)}:${languageCode}`;
    const cached = await this.redis.getJson<ReverseGeocodeResult>(cacheKey);
    if (cached) return cached;

    return this.coalesce(cacheKey, async () => {
      if (env.MAPS_PROVIDER === 'google' && env.GOOGLE_MAPS_SERVER_API_KEY && !this.isCircuitOpen('geocoding')) {
        const quotaOk = await this.reserveDailyQuota('geocoding');
        if (quotaOk) {
          const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
          url.searchParams.set('latlng', `${latitude},${longitude}`);
          url.searchParams.set('language', languageCode);
          url.searchParams.set('key', env.GOOGLE_MAPS_SERVER_API_KEY);

          const resp = await this.fetchGoogleJson<{
            status: string;
            results?: Array<{
              place_id?: string;
              formatted_address: string;
              types?: string[];
              address_components: AddressComponent[];
            }>;
          }>('geocoding', url.toString(), { method: 'GET' });

          if (resp.ok && resp.data?.status === 'OK' && resp.data.results?.length) {
            const top = resp.data.results[0];
            const meta = extractAddressMeta(top.address_components);
            const landmarkRes = resp.data.results.find(
              (r) => r.types?.includes('point_of_interest') || r.types?.includes('establishment'),
            );
            const result: ReverseGeocodeResult = {
              placeId: top.place_id,
              address: top.formatted_address,
              city: meta.city,
              administrativeArea: meta.administrativeArea,
              postalCode: meta.postalCode,
              countryCode: meta.countryCode,
              nearbyLandmark: landmarkRes?.formatted_address?.split(',')[0],
              latitude,
              longitude,
              isApproximate: false,
              provider: 'google_geocoding',
            };
            await this.redis.setJson(cacheKey, result, 1800);
            return result;
          }
        }
      }

      if (!env.MAPS_ALLOW_FALLBACK_ON_ERROR && env.MAPS_PROVIDER === 'google') {
        throw new DomainException(
          'MAPS_PROVIDER_UNAVAILABLE',
          'Reverse geocoding service is temporarily unavailable.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      // Preserve exact selected coordinates even in fallback mode; only add nearby landmark context if close
      let nearest = VERIFIED_BHUTAN_POIS[0];
      let minKm = Infinity;
      for (const poi of VERIFIED_BHUTAN_POIS) {
        const km = haversineDistanceKm({ latitude, longitude }, poi);
        if (km < minKm) {
          minKm = km;
          nearest = poi;
        }
      }

      const fallback: ReverseGeocodeResult =
        minKm <= 25
          ? {
              address: `Near ${nearest.name}, ${nearest.city}, Bhutan (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
              city: nearest.city,
              countryCode: 'BT',
              nearbyLandmark: nearest.name,
              latitude,
              longitude,
              isApproximate: true,
              provider: 'bhutan_poi_fallback',
            }
          : {
              address: `Pinned location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
              city: '',
              countryCode: 'XX',
              latitude,
              longitude,
              isApproximate: true,
              provider: 'coordinate_fallback',
            };
      await this.redis.setJson(cacheKey, fallback, 300);
      return fallback;
    });
  }

  private async requestGoogleRoutesV2(
    pickup: LatLngDto,
    destination: LatLngDto,
    travelMode: 'DRIVE' | 'TWO_WHEELER',
    options?: RouteEstimateOptions,
  ) {
    const env = loadEnv();
    const hasIntermediates = Boolean(options?.intermediates && options.intermediates.length > 0);
    const routingPreference =
      env.GOOGLE_MAPS_TRAFFIC_AWARE ? 'TRAFFIC_AWARE' : 'TRAFFIC_UNAWARE';
    const wantAlternatives = Boolean(options?.includeAlternatives && !hasIntermediates);

    const body: Record<string, unknown> = {
      origin: { location: { latLng: { latitude: pickup.latitude, longitude: pickup.longitude } } },
      destination: { location: { latLng: { latitude: destination.latitude, longitude: destination.longitude } } },
      travelMode,
      routingPreference,
      computeAlternativeRoutes: wantAlternatives,
      languageCode: env.GOOGLE_MAPS_LANGUAGE || 'en',
      units: 'METRIC',
      extraComputations: ['TOLLS'],
    };

    if (hasIntermediates) {
      body.intermediates = options!.intermediates!.map((pt) => ({
        location: { latLng: { latitude: pt.latitude, longitude: pt.longitude } },
      }));
    }

    const resp = await this.fetchGoogleJson<{
      routes?: Array<{
        distanceMeters?: number;
        duration?: string;
        staticDuration?: string;
        polyline?: { encodedPolyline?: string };
        routeLabels?: string[];
        warnings?: string[];
        travelAdvisory?: {
          tollInfo?: { estimatedPrice?: Array<{ currencyCode?: string; units?: string; nanos?: number }> };
        };
      }>;
    }>('routes_v2', 'https://routes.googleapis.com/routes/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_SERVER_API_KEY!,
        'X-Goog-FieldMask':
          'routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.routeLabels,routes.warnings,routes.travelAdvisory.tollInfo,routes.legs.distanceMeters,routes.legs.duration',
      },
      body: JSON.stringify(body),
    });

    return resp;
  }

  async estimateRoute(
    pickup: LatLngDto,
    destination: LatLngDto,
    options?: RouteEstimateOptions,
  ): Promise<RouteEstimateResult> {
    if (!isValidLatLng(pickup.latitude, pickup.longitude) || !isValidLatLng(destination.latitude, destination.longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Pickup and destination must use valid coordinates.', HttpStatus.BAD_REQUEST);
    }
    if (options?.intermediates) {
      for (const stop of options.intermediates) {
        if (!isValidLatLng(stop.latitude, stop.longitude)) {
          throw new DomainException('INVALID_COORDINATES', 'Intermediate stop contains invalid coordinates.', HttpStatus.BAD_REQUEST);
        }
      }
    }

    const env = loadEnv();
    const policy = mapVehicleRoutingPolicy(options?.vehicleCategorySlug);
    const stopsKey = options?.intermediates?.map((s) => `${s.latitude.toFixed(4)},${s.longitude.toFixed(4)}`).join('|') || 'none';
    const cacheKey = `maps:rt:v2:${policy.preferredTravelMode}:${Boolean(options?.includeAlternatives)}:${pickup.latitude.toFixed(4)},${pickup.longitude.toFixed(4)}:${destination.latitude.toFixed(4)},${destination.longitude.toFixed(4)}:${stopsKey}`;

    const cached = await this.redis.getJson<RouteEstimateResult>(cacheKey);
    if (cached) return cached;

    return this.coalesce(cacheKey, async () => {
      const googleRoutesEnabled = Boolean(env.ROUTES_PROVIDER === 'google' && env.GOOGLE_MAPS_SERVER_API_KEY);
      if (googleRoutesEnabled && !this.isCircuitOpen('routes_v2')) {
        const quotaOk = await this.reserveDailyQuota('routes_v2');
        if (quotaOk) {
          let activeMode: 'DRIVE' | 'TWO_WHEELER' = policy.preferredTravelMode;
          let resp = await this.requestGoogleRoutesV2(pickup, destination, activeMode, options);
          const extraWarnings: string[] = [];

          // Two-wheeler mode may not be supported in all regions; safely fall back to DRIVE
          if ((!resp.ok || !resp.data?.routes?.length) && activeMode === 'TWO_WHEELER') {
            this.logger.debug('TWO_WHEELER route unavailable; falling back to DRIVE mode.');
            activeMode = 'DRIVE';
            resp = await this.requestGoogleRoutesV2(pickup, destination, activeMode, options);
            extraWarnings.push('Two-wheeler routing unavailable in this region; standard driving route applied.');
          }

          if (resp.ok && resp.data?.routes && resp.data.routes.length > 0) {
            const primary = resp.data.routes[0];
            const distanceMeters = Math.max(0, Number(primary.distanceMeters || 0));
            const durationSeconds = parseGoogleDurationSeconds(primary.duration);
            const staticDurationSeconds = parseGoogleDurationSeconds(primary.staticDuration) || durationSeconds;
            const trafficDelaySeconds = Math.max(0, durationSeconds - staticDurationSeconds);
            const encodedPolyline = primary.polyline?.encodedPolyline || '';

            if (policy.limitationNote) {
              extraWarnings.push(policy.limitationNote);
            }
            if (primary.warnings?.length) {
              extraWarnings.push(...primary.warnings);
            }

            const alternatives: AlternativeRouteItem[] | undefined =
              options?.includeAlternatives && resp.data.routes.length > 1
                ? resp.data.routes.slice(1).map((alt, idx) => ({
                    label: alt.routeLabels?.[0] || `ALTERNATIVE_${idx + 1}`,
                    distanceMeters: Number(alt.distanceMeters || 0),
                    durationSeconds: parseGoogleDurationSeconds(alt.duration),
                    staticDurationSeconds: parseGoogleDurationSeconds(alt.staticDuration),
                    encodedPolyline: alt.polyline?.encodedPolyline || '',
                  }))
                : undefined;

            const result: RouteEstimateResult = {
              distanceMeters,
              durationSeconds,
              staticDurationSeconds,
              trafficDelaySeconds,
              encodedPolyline,
              isRoadRoute: true,
              isApproximate: false,
              accuracy: 'exact_road',
              provider: 'google_routes_v2',
              travelModeUsed: activeMode,
              commercialRoutingRequired: policy.commercialRoutingRequired,
              warnings: extraWarnings.length ? extraWarnings : undefined,
              tollEstimate: parseTollMinor(primary.travelAdvisory?.tollInfo),
              alternatives,
            };
            await this.redis.setJson(cacheKey, result, 300);
            return result;
          }
        }
      }

      if (googleRoutesEnabled && (!env.MAPS_ALLOW_FALLBACK_ON_ERROR || options?.allowApproximation === false)) {
        throw new DomainException(
          'MAPS_ROUTE_UNAVAILABLE',
          'Real road routing is currently unavailable for this origin and destination.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      // Compute multi-segment Haversine approximation cleanly if intermediates exist
      const points = [pickup, ...(options?.intermediates || []), destination];
      let straightKm = 0;
      for (let i = 0; i < points.length - 1; i++) {
        straightKm += haversineDistanceKm(points[i], points[i + 1]);
      }
      const estKm = straightKm === 0 ? 0.5 : Math.max(1.2, straightKm * 1.35);
      const distanceMeters = Math.round(estKm * 1000);
      const durationSeconds = Math.max(120, Math.round((estKm / 28) * 3600));
      const warnings = ['Approximate straight-line distance (1.35x factor); not an actual road route.'];
      if (policy.limitationNote) warnings.push(policy.limitationNote);

      const fallback: RouteEstimateResult = {
        distanceMeters,
        durationSeconds,
        staticDurationSeconds: durationSeconds,
        trafficDelaySeconds: 0,
        encodedPolyline: encodePolyline(points),
        isRoadRoute: false,
        isApproximate: true,
        accuracy: 'approximate_haversine',
        provider: 'haversine_approximation',
        travelModeUsed: 'DRIVE',
        commercialRoutingRequired: policy.commercialRoutingRequired,
        warnings,
        tollEstimate: null,
      };
      await this.redis.setJson(cacheKey, fallback, 300);
      return fallback;
    });
  }

  async computeRouteMatrix(
    origins: LatLngDto[],
    destination: LatLngDto,
    vehicleCategorySlug?: string,
  ): Promise<RouteMatrixEntry[]> {
    if (!isValidLatLng(destination.latitude, destination.longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Invalid matrix destination coordinates.', HttpStatus.BAD_REQUEST);
    }
    if (origins.length === 0) return [];

    const env = loadEnv();
    const shortlist = origins.slice(0, env.GOOGLE_MAPS_SHORTLIST_LIMIT);
    const policy = mapVehicleRoutingPolicy(vehicleCategorySlug);

    if (
      env.ROUTES_PROVIDER === 'google' &&
      env.GOOGLE_MAPS_SERVER_API_KEY &&
      !this.isCircuitOpen('route_matrix')
    ) {
      const quotaOk = await this.reserveDailyQuota('route_matrix');
      if (quotaOk) {
        const body = {
          origins: shortlist.map((pt) => ({
            waypoint: { location: { latLng: { latitude: pt.latitude, longitude: pt.longitude } } },
          })),
          destinations: [
            {
              waypoint: { location: { latLng: { latitude: destination.latitude, longitude: destination.longitude } } },
            },
          ],
          travelMode: policy.preferredTravelMode === 'TWO_WHEELER' ? 'TWO_WHEELER' : 'DRIVE',
          routingPreference: env.GOOGLE_MAPS_TRAFFIC_AWARE ? 'TRAFFIC_AWARE' : 'TRAFFIC_UNAWARE',
        };

        const resp = await this.fetchGoogleJson<
          Array<{
            originIndex?: number;
            destinationIndex?: number;
            condition?: string;
            distanceMeters?: number;
            duration?: string;
            staticDuration?: string;
            status?: { code?: number };
          }>
        >('route_matrix', 'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': env.GOOGLE_MAPS_SERVER_API_KEY,
            'X-Goog-FieldMask': 'originIndex,destinationIndex,status,condition,distanceMeters,duration,staticDuration',
          },
          body: JSON.stringify(body),
        });

        if (resp.ok && Array.isArray(resp.data)) {
          const byOrigin = new Map<number, RouteMatrixEntry>();
          for (const row of resp.data) {
            const idx = Number(row.originIndex ?? 0);
            if (row.condition === 'ROUTE_EXISTS' && typeof row.distanceMeters === 'number') {
              const dur = parseGoogleDurationSeconds(row.duration);
              byOrigin.set(idx, {
                originIndex: idx,
                distanceMeters: row.distanceMeters,
                durationSeconds: dur,
                staticDurationSeconds: parseGoogleDurationSeconds(row.staticDuration) || dur,
                isRoadRoute: true,
                provider: 'google_route_matrix_v2',
              });
            }
          }
          if (byOrigin.size > 0) {
            return shortlist.map((pt, idx) => {
              const hit = byOrigin.get(idx);
              if (hit) return hit;
              const estMeters = Math.round(Math.max(0.2, haversineDistanceKm(pt, destination) * 1.35) * 1000);
              return {
                originIndex: idx,
                distanceMeters: estMeters,
                durationSeconds: Math.max(60, Math.round((estMeters / 1000 / 28) * 3600)),
                isRoadRoute: false,
                provider: 'haversine_approximation',
              };
            });
          }
        }
      }
    }

    return shortlist.map((pt, idx) => {
      const estKm = haversineDistanceKm(pt, destination) * 1.35;
      const distanceMeters = Math.round(Math.max(50, estKm * 1000));
      const durationSeconds = Math.max(60, Math.round((Math.max(0.2, estKm) / 28) * 3600));
      return {
        originIndex: idx,
        distanceMeters,
        durationSeconds,
        staticDurationSeconds: durationSeconds,
        isRoadRoute: false,
        provider: 'haversine_approximation',
      };
    });
  }

  getUsageStats() {
    const env = loadEnv();
    const circuits: Record<string, { open: boolean; failures: number }> = {};
    for (const [k, v] of this.cbState.entries()) {
      circuits[k] = { open: Date.now() < v.openUntil && v.failures >= 5, failures: v.failures };
    }
    return {
      mapsProvider: env.MAPS_PROVIDER,
      routesProvider: env.ROUTES_PROVIDER,
      serverKeyConfigured: Boolean(env.GOOGLE_MAPS_SERVER_API_KEY),
      region: env.GOOGLE_MAPS_REGION,
      language: env.GOOGLE_MAPS_LANGUAGE,
      trafficAware: env.GOOGLE_MAPS_TRAFFIC_AWARE,
      dailyQuotaLimit: env.GOOGLE_MAPS_DAILY_QUOTA_LIMIT,
      userRpmLimit: env.GOOGLE_MAPS_USER_RPM_LIMIT,
      shortlistLimit: env.GOOGLE_MAPS_SHORTLIST_LIMIT,
      allowFallbackOnError: env.MAPS_ALLOW_FALLBACK_ON_ERROR,
      todayCounters: Object.fromEntries(this.dailyCounters.entries()),
      circuits,
    };
  }
}
