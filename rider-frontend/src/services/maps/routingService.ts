import Constants from "expo-constants";
import { isValidCoordinate, MapCoordinate, MapRoute } from "./mapTypes";

const proxyUrl = Constants.expoConfig?.extra?.mapRoutingProxyUrl as
  | string
  | undefined;
const routingEnabled =
  Constants.expoConfig?.extra?.realRoutingEnabled === true &&
  !!proxyUrl?.startsWith("https://");
const REQUEST_TIMEOUT_MS = 12000;

interface RoutingProxyResponse {
  coordinates: MapCoordinate[];
  distanceMeters: number;
  durationSeconds?: number;
  provider?: string;
}

export const getRoadRoute = async (
  origin: MapCoordinate,
  destination: MapCoordinate,
  signal?: AbortSignal
): Promise<MapRoute | null> => {
  if (!isValidCoordinate(origin) || !isValidCoordinate(destination)) {
    throw new Error("Cannot request a route for invalid coordinates.");
  }
  if (!routingEnabled || !proxyUrl) return null;

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origin, destination }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Routing service returned HTTP ${response.status}.`);
    }

    const result = (await response.json()) as RoutingProxyResponse;
    if (
      !Array.isArray(result.coordinates) ||
      result.coordinates.length < 2 ||
      !result.coordinates.every(isValidCoordinate) ||
      !Number.isFinite(result.distanceMeters) ||
      result.distanceMeters <= 0 ||
      (result.durationSeconds !== undefined &&
        (!Number.isFinite(result.durationSeconds) || result.durationSeconds <= 0))
    ) {
      throw new Error("Routing service returned an invalid route.");
    }

    return {
      coordinates: result.coordinates,
      distanceMeters: result.distanceMeters,
      durationSeconds: result.durationSeconds,
      provider: result.provider || "Authorized map routing proxy",
      isRoadRoute: true,
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
};
