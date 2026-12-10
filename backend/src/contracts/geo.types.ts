export interface GeoJsonPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: number[][][][];
}

export interface LatLngDto {
  latitude: number;
  longitude: number;
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function toGeoJsonPoint(loc: LatLngDto): GeoJsonPoint {
  if (!isValidLatLng(loc.latitude, loc.longitude)) {
    throw new Error(`Invalid coordinates: lat=${loc.latitude}, lng=${loc.longitude}`);
  }
  return {
    type: 'Point',
    coordinates: [loc.longitude, loc.latitude],
  };
}

export function fromGeoJsonPoint(point: GeoJsonPoint): LatLngDto {
  const [longitude, latitude] = point.coordinates;
  return { latitude, longitude };
}

export function haversineDistanceKm(a: LatLngDto, b: LatLngDto): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function encodePolyline(points: LatLngDto[]): string {
  let result = '';
  let prevLat = 0;
  let prevLng = 0;
  for (const pt of points) {
    const lat = Math.round(pt.latitude * 1e5);
    const lng = Math.round(pt.longitude * 1e5);
    for (const delta of [lat - prevLat, lng - prevLng]) {
      let sgn = delta < 0 ? ~(delta << 1) : delta << 1;
      while (sgn >= 0x20) {
        result += String.fromCharCode((0x20 | (sgn & 0x1f)) + 63);
        sgn >>= 5;
      }
      result += String.fromCharCode(sgn + 63);
    }
    prevLat = lat;
    prevLng = lng;
  }
  return result;
}

export function decodePolyline(encoded: string): LatLngDto[] {
  if (!encoded) return [];
  const points: LatLngDto[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    while (index < encoded.length) {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
      if (byte < 0x20) break;
    }
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

/**
 * Shortest distance in meters from a point to a polyline (planar approximation around segment latitude).
 */
export function pointToPolylineDistanceMeters(point: LatLngDto, polyline: LatLngDto[]): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) return haversineDistanceKm(point, polyline[0]) * 1000;

  const latScale = 111320;
  const lngScale = Math.cos((point.latitude * Math.PI) / 180) * 111320;
  const px = point.longitude * lngScale;
  const py = point.latitude * latScale;

  let minSq = Infinity;
  for (let i = 0; i < polyline.length - 1; i++) {
    const ax = polyline[i].longitude * lngScale;
    const ay = polyline[i].latitude * latScale;
    const bx = polyline[i + 1].longitude * lngScale;
    const by = polyline[i + 1].latitude * latScale;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const distSq = (px - projX) * (px - projX) + (py - projY) * (py - projY);
    if (distSq < minSq) minSq = distSq;
  }
  return Math.sqrt(minSq);
}

export interface VehicleRoutingPolicy {
  categorySlug: string;
  preferredTravelMode: 'DRIVE' | 'TWO_WHEELER';
  fallbackTravelMode: 'DRIVE';
  commercialRoutingRequired: boolean;
  truckSpecHookSupported: boolean;
  limitationNote?: string;
}

export function mapVehicleRoutingPolicy(categorySlug?: string): VehicleRoutingPolicy {
  const slug = (categorySlug || 'laso-sedan').trim().toLowerCase();
  if (slug === 'laso-bike' || slug === 'bike') {
    return {
      categorySlug: slug,
      preferredTravelMode: 'TWO_WHEELER',
      fallbackTravelMode: 'DRIVE',
      commercialRoutingRequired: false,
      truckSpecHookSupported: false,
      limitationNote: 'Uses TWO_WHEELER mode when supported in region; otherwise falls back to standard DRIVE road routing.',
    };
  }
  if (slug === 'laso-auto' || slug === 'auto') {
    return {
      categorySlug: slug,
      preferredTravelMode: 'DRIVE',
      fallbackTravelMode: 'DRIVE',
      commercialRoutingRequired: false,
      truckSpecHookSupported: false,
      limitationNote: 'Three-wheeler auto uses DRIVE routing; local lane restrictions may apply.',
    };
  }
  if (['cargo_van', 'mini_truck', 'truck', 'cargo-van', 'mini-truck'].includes(slug)) {
    return {
      categorySlug: slug,
      preferredTravelMode: 'DRIVE',
      fallbackTravelMode: 'DRIVE',
      commercialRoutingRequired: true,
      truckSpecHookSupported: true,
      limitationNote:
        'Standard passenger DRIVE route used; certified commercial truck routing for vehicle height, width, axle weight, and bridge limits requires manual eligibility review.',
    };
  }
  return {
    categorySlug: slug,
    preferredTravelMode: 'DRIVE',
    fallbackTravelMode: 'DRIVE',
    commercialRoutingRequired: false,
    truckSpecHookSupported: false,
  };
}

export function parseGoogleDurationSeconds(duration?: string): number {
  if (!duration) return 0;
  const match = duration.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.max(0, Math.round(Number(match[1]))) : 0;
}
