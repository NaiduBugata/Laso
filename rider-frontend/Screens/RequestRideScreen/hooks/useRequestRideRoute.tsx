import { useCallback, useEffect, useState } from "react";
import { RequestRideLocation } from "@/types/requestRide";
import { createApproximateRoute } from "@/src/services/maps/locationService";
import { getRoadRoute } from "@/src/services/maps/routingService";
import {
  isValidCoordinate,
  MapCoordinate,
  MapRoute,
} from "@/src/services/maps/mapTypes";
import { Logger } from "@/utilities/utilityFunctions";

interface UseRequestRideRouteProps {
  source: RequestRideLocation | null;
  destination: RequestRideLocation | null;
}

interface RouteInfo {
  distance: string;
  duration: string;
}

interface UseRequestRideRouteReturn {
  routePolyline: MapCoordinate[];
  routeInfo: RouteInfo;
  routeIsRoadRoute: boolean;
  isRouteLoading: boolean;
  fetchRoute: () => void;
}

const EMPTY_ROUTE_INFO: RouteInfo = { distance: "", duration: "" };

const formatDistance = (meters: number, isRoadRoute: boolean): string => {
  const distance =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  return isRoadRoute ? `Road distance: ${distance}` : `Approx. straight-line: ${distance}`;
};

const formatDuration = (seconds?: number): string =>
  seconds === undefined ? "" : `${Math.max(1, Math.round(seconds / 60))} min`;

export const useRequestRideRoute = ({
  source,
  destination,
}: UseRequestRideRouteProps): UseRequestRideRouteReturn => {
  const sourceLatitude = source?.coordinates?.[0];
  const sourceLongitude = source?.coordinates?.[1];
  const destinationLatitude = destination?.coordinates?.[0];
  const destinationLongitude = destination?.coordinates?.[1];
  const [routePolyline, setRoutePolyline] = useState<MapCoordinate[]>([]);
  const [routeInfo, setRouteInfo] = useState(EMPTY_ROUTE_INFO);
  const [routeIsRoadRoute, setRouteIsRoadRoute] = useState(false);
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const calculateRoute = useCallback(
    async (signal: AbortSignal) => {
      const origin = { latitude: sourceLatitude, longitude: sourceLongitude };
      const target = {
        latitude: destinationLatitude,
        longitude: destinationLongitude,
      };
      if (!isValidCoordinate(origin) || !isValidCoordinate(target)) {
        setRoutePolyline([]);
        setRouteInfo(EMPTY_ROUTE_INFO);
        setRouteIsRoadRoute(false);
        setIsRouteLoading(false);
        return;
      }

      setIsRouteLoading(true);
      let route: MapRoute | null = null;
      try {
        route = await getRoadRoute(origin, target, signal);
      } catch (error) {
        if (signal.aborted) return;
        Logger.warn("Road routing unavailable; using a straight-line estimate.", error);
      }
      if (signal.aborted) return;

      const resolvedRoute = route || createApproximateRoute(origin, target);
      setRoutePolyline(resolvedRoute.coordinates);
      setRouteIsRoadRoute(resolvedRoute.isRoadRoute);
      setRouteInfo({
        distance: formatDistance(
          resolvedRoute.distanceMeters,
          resolvedRoute.isRoadRoute
        ),
        duration: formatDuration(resolvedRoute.durationSeconds),
      });
      setIsRouteLoading(false);
    },
    [sourceLatitude, sourceLongitude, destinationLatitude, destinationLongitude]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      void calculateRoute(controller.signal);
    }, 350);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [calculateRoute, refreshKey]);

  const fetchRoute = useCallback(() => setRefreshKey((key) => key + 1), []);

  return {
    routePolyline,
    routeInfo,
    routeIsRoadRoute,
    isRouteLoading,
    fetchRoute,
  };
};
