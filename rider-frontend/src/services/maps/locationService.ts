import * as Location from "expo-location";
import { isValidCoordinate, MapCoordinate, MapLocation, MapRoute } from "./mapTypes";

const EARTH_RADIUS_METERS = 6_371_000;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const calculateStraightLineDistance = (
  from: MapCoordinate,
  to: MapCoordinate
): number => {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) {
    throw new Error("Cannot calculate distance for invalid coordinates.");
  }

  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const fromLatitude = radians(from.latitude);
  const toLatitude = radians(to.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const formatAddress = (address: Location.LocationGeocodedAddress): string => {
  const street = [address.streetNumber, address.street]
    .filter((part): part is string => !!part)
    .join(" ");
  const parts = [
    address.name,
    street,
    address.district,
    address.city,
    address.subregion,
    address.region,
    address.postalCode,
    address.country,
  ].filter((part): part is string => !!part?.trim());

  return parts.filter((part, index) => parts.indexOf(part) === index).join(", ");
};

export const reverseGeocodeLocation = async (
  coordinate: MapCoordinate,
  source: MapLocation["source"] = "map"
): Promise<MapLocation | null> => {
  if (!isValidCoordinate(coordinate)) {
    throw new Error("Cannot reverse geocode invalid coordinates.");
  }

  const results = await Location.reverseGeocodeAsync(coordinate);
  const result = results[0];
  if (!result) return null;

  const address = formatAddress(result);
  if (!address) return null;

  return {
    ...coordinate,
    address,
    name: result.name || undefined,
    city: result.city || result.district || undefined,
    state: result.region || result.subregion || undefined,
    country: result.country || undefined,
    postalCode: result.postalCode || undefined,
    source,
  };
};

export const getDeviceLocation = async (
  requestPermission = false
): Promise<MapLocation> => {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && requestPermission && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  if (!permission.granted) {
    throw new Error(
      permission.canAskAgain
        ? "Foreground location permission was not granted."
        : "Location permission is permanently denied."
    );
  }

  const cached = await Location.getLastKnownPositionAsync();
  const cachedIsRecent =
    cached && Date.now() - cached.timestamp < 5 * 60 * 1000 && isValidCoordinate(cached.coords);
  let position = cachedIsRecent ? cached : null;
  if (!position) {
    if (!(await Location.hasServicesEnabledAsync())) {
      throw new Error("Location services are turned off.");
    }

    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Timed out while reading device location.")),
            15000
          );
        }),
      ]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  const coordinate = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
  if (!isValidCoordinate(coordinate)) {
    throw new Error("The device returned invalid coordinates.");
  }

  const geocoded = await reverseGeocodeLocation(coordinate, "gps").catch(() => null);
  return {
    ...coordinate,
    address: geocoded?.address ?? "Address unavailable",
    city: geocoded?.city,
    state: geocoded?.state,
    country: geocoded?.country,
    postalCode: geocoded?.postalCode,
    accuracy: position.coords.accuracy ?? undefined,
    source: "gps",
  };
};

export const searchGeocodedLocations = async (
  query: string,
  limit = 5,
  near?: MapCoordinate
): Promise<MapLocation[]> => {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 3) return [];

  const results = await Location.geocodeAsync(normalizedQuery);
  const seenCoordinates = new Set<string>();
  const candidates = results
    .map((result) => ({ latitude: result.latitude, longitude: result.longitude }))
    .filter(isValidCoordinate)
    .filter((coordinate) => {
      const key = `${coordinate.latitude.toFixed(5)},${coordinate.longitude.toFixed(5)}`;
      if (seenCoordinates.has(key)) return false;
      seenCoordinates.add(key);
      return true;
    });

  const locations = await Promise.all(
    candidates.slice(0, Math.max(1, limit)).map(async (coordinate) => {
      const details = await reverseGeocodeLocation(coordinate, "search").catch(
        () => null
      );
      return {
        ...coordinate,
        address: details?.address ?? "Address unavailable",
        name: details?.name,
        city: details?.city,
        state: details?.state,
        country: details?.country,
        postalCode: details?.postalCode,
        distanceMeters:
          near && isValidCoordinate(near)
            ? calculateStraightLineDistance(near, coordinate)
            : undefined,
        source: "search" as const,
      };
    })
  );

  if (near && isValidCoordinate(near)) {
    locations.sort(
      (left, right) =>
        (left.distanceMeters ?? Number.POSITIVE_INFINITY) -
        (right.distanceMeters ?? Number.POSITIVE_INFINITY)
    );
  }
  return locations;
};

export const createApproximateRoute = (
  from: MapCoordinate,
  to: MapCoordinate
): MapRoute => ({
  coordinates: [from, to],
  distanceMeters: calculateStraightLineDistance(from, to),
  provider: "Haversine straight-line estimate",
  isRoadRoute: false,
});
