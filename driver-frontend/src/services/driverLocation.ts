import * as Location from "expo-location";

export interface GpsPoint {
  latitude: number;
  longitude: number;
  heading?: number;
  speedMps?: number;
}

export async function requestAndGetCurrentLocation(): Promise<GpsPoint> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw new Error("Location permission is required to go online and track trips.");
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    heading: pos.coords.heading !== null && pos.coords.heading >= 0 ? pos.coords.heading : 0,
    speedMps: pos.coords.speed !== null && pos.coords.speed >= 0 ? pos.coords.speed : 0,
  };
}

export async function startLocationWatcher(
  onUpdate: (coords: GpsPoint) => void,
): Promise<Location.LocationSubscription> {
  return Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: 3500,
      distanceInterval: 8,
    },
    (pos) => {
      onUpdate({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        heading: pos.coords.heading !== null && pos.coords.heading >= 0 ? pos.coords.heading : 0,
        speedMps: pos.coords.speed !== null && pos.coords.speed >= 0 ? pos.coords.speed : 0,
      });
    },
  );
}
