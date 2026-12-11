import { useCallback, useEffect, useMemo, useState } from "react";
import { Logger, RIDE_STATUS_CODES } from "@/utilities/utilityFunctions";
import { createApproximateRoute } from "@/src/services/maps/locationService";
import { getRoadRoute } from "@/src/services/maps/routingService";
import {
  isValidCoordinate,
  MapCoordinate,
  MapRoute,
} from "@/src/services/maps/mapTypes";

interface RouteInfo {
  distance?: string;
  duration?: string;
  eta?: string;
}

interface UseEnhancedRoutesProps {
  sourceLocation: MapCoordinate | null;
  destinationLocation: MapCoordinate | null;
  driverLocation: MapCoordinate | null;
  rideStatus: number;
}

interface UseEnhancedRoutesReturn {
  routePolyline: MapCoordinate[];
  routeInfo: RouteInfo;
  routeIsRoadRoute: boolean;
  isRouteLoading: boolean;
  refreshRoute: () => void;
}

const formatDistance = (meters: number, isRoadRoute: boolean): string => {
  const distance =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  return isRoadRoute ? `Road distance: ${distance}` : `Approx. straight-line: ${distance}`;
};

export const useEnhancedRoutes = ({
  sourceLocation,
  destinationLocation,
  driverLocation,
  rideStatus,
}: UseEnhancedRoutesProps): UseEnhancedRoutesReturn => {
  const driverLatitude = driverLocation?.latitude;
  const driverLongitude = driverLocation?.longitude;
  const sourceLatitude = sourceLocation?.latitude;
  const sourceLongitude = sourceLocation?.longitude;
  const destinationLatitude = destinationLocation?.latitude;
  const destinationLongitude = destinationLocation?.longitude;

  const routeEndpoints = useMemo(() => {
    const hasDriverLocation =
      Number.isFinite(driverLatitude) && Number.isFinite(driverLongitude);
    if (hasDriverLocation && rideStatus === RIDE_STATUS_CODES.ACCEPTED) {
      return {
        origin: { latitude: driverLatitude, longitude: driverLongitude },
        destination: { latitude: sourceLatitude, longitude: sourceLongitude },
      };
    }
    if (hasDriverLocation && rideStatus === RIDE_STATUS_CODES.ONGOING) {
      return {
        origin: { latitude: driverLatitude, longitude: driverLongitude },
        destination: {
          latitude: destinationLatitude,
          longitude: destinationLongitude,
        },
      };
    }
    return {
      origin: { latitude: sourceLatitude, longitude: sourceLongitude },
      destination: {
        latitude: destinationLatitude,
        longitude: destinationLongitude,
      },
    };
  }, [
    driverLatitude,
    driverLongitude,
    rideStatus,
    sourceLatitude,
    sourceLongitude,
    destinationLatitude,
    destinationLongitude,
  ]);

  const [routePolyline, setRoutePolyline] = useState<MapCoordinate[]>([]);
  const [routeInfo, setRouteInfo] = useState<RouteInfo>({});
  const [routeIsRoadRoute, setRouteIsRoadRoute] = useState(false);
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const calculateRoute = useCallback(
    async (signal: AbortSignal) => {
      const { origin, destination } = routeEndpoints;
      if (!isValidCoordinate(origin) || !isValidCoordinate(destination)) {
        setRoutePolyline([]);
        setRouteInfo({});
        setRouteIsRoadRoute(false);
        setIsRouteLoading(false);
        return;
      }

      setIsRouteLoading(true);
      let route: MapRoute | null = null;
      try {
        route = await getRoadRoute(origin, destination, signal);
      } catch (error) {
        if (signal.aborted) return;
        Logger.warn("Road routing unavailable; using a straight-line estimate.", error);
      }
      if (signal.aborted) return;

      const resolvedRoute = route || createApproximateRoute(origin, destination);
      setRoutePolyline(resolvedRoute.coordinates);
      setRouteIsRoadRoute(resolvedRoute.isRoadRoute);
      setRouteInfo({
        distance: formatDistance(
          resolvedRoute.distanceMeters,
          resolvedRoute.isRoadRoute
        ),
        duration:
          resolvedRoute.durationSeconds === undefined
            ? undefined
            : `${Math.max(1, Math.round(resolvedRoute.durationSeconds / 60))} min`,
      });
      setIsRouteLoading(false);
    },
    [routeEndpoints]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void calculateRoute(controller.signal);
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [calculateRoute, refreshKey]);

  const refreshRoute = useCallback(() => setRefreshKey((key) => key + 1), []);

  return {
    routePolyline,
    routeInfo,
    routeIsRoadRoute,
    isRouteLoading,
    refreshRoute,
  };
};
