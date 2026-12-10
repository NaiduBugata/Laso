export interface MapCoordinate {
  latitude: number;
  longitude: number;
}

export interface MapRegion extends MapCoordinate {
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapLocation extends MapCoordinate {
  address: string;
  name?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  accuracy?: number;
  distanceMeters?: number;
  category?: "city" | "landmark" | "airport";
  aliases?: string[];
  source: "gps" | "search" | "map" | "saved" | "recent" | "preset";
}

export interface MapRoute {
  coordinates: MapCoordinate[];
  distanceMeters: number;
  durationSeconds?: number;
  provider: string;
  isRoadRoute: boolean;
}

export const isValidCoordinate = (
  coordinate: Partial<MapCoordinate> | null | undefined
): coordinate is MapCoordinate =>
  !!coordinate &&
  typeof coordinate.latitude === "number" &&
  typeof coordinate.longitude === "number" &&
  Number.isFinite(coordinate.latitude) &&
  coordinate.latitude >= -90 &&
  coordinate.latitude <= 90 &&
  Number.isFinite(coordinate.longitude) &&
  coordinate.longitude >= -180 &&
  coordinate.longitude <= 180;
