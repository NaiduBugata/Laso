import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import mmkvStorage from '@/config/storage/mmkvStorage';
import { decodePolyline } from '@/utilities';
import { RIDE_STATUS_CODES, Logger } from '@/utilities/utilityFunctions';
import { ENDPOINTS, postReq } from '@/config';
import { DIRECTIONS } from '@/constants/Constatns';

interface RouteData {
  polyline: { latitude: number; longitude: number }[];
  distance: string;
  duration: string;
  lastFetched: number;
}

interface RouteInfo {
  distance: string;
  duration: string;
  eta: string;
}

interface UseOptimizedRoutesProps {
  sourceLocation: { latitude: number; longitude: number } | null;
  destinationLocation: { latitude: number; longitude: number } | null;
  driverLocation: { latitude: number; longitude: number } | null;
  rideStatus: number;
}

interface UseOptimizedRoutesReturn {
  routePolyline: { latitude: number; longitude: number }[];
  routeInfo: RouteInfo;
  isRouteLoading: boolean;
  refreshRoute: () => void;
}

const CACHE_EXPIRY = 2 * 60 * 1000; // 2 minutes cache for live tracking
const COORDINATE_PRECISION = 4; // Reduce precision for better caching

export const useOptimizedRoutes = ({
  sourceLocation,
  destinationLocation,
  driverLocation,
  rideStatus
}: UseOptimizedRoutesProps): UseOptimizedRoutesReturn => {
  const [routePolyline, setRoutePolyline] = useState<{ latitude: number; longitude: number }[]>([]);
  const [routeInfo, setRouteInfo] = useState<RouteInfo>({
    distance: '',
    duration: '',
    eta: ''
  });
  const [isRouteLoading, setIsRouteLoading] = useState(false);

  // Cache references
  const routeCache = useRef<Record<string, RouteData>>({});
  const lastRequestRef = useRef<string | null>(null);
  const requestTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Helper function to round coordinates for better caching
  const roundCoordinate = useCallback((coord: number): number => {
    return Math.round(coord * Math.pow(10, COORDINATE_PRECISION)) / Math.pow(10, COORDINATE_PRECISION);
  }, []);

  // Generate cache key based on route type and coordinates
  const generateCacheKey = useCallback((
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    status: number
  ): string => {
    const originKey = `${roundCoordinate(origin.latitude)},${roundCoordinate(origin.longitude)}`;
    const destKey = `${roundCoordinate(destination.latitude)},${roundCoordinate(destination.longitude)}`;
    return `${originKey}-${destKey}-${status}`;
  }, [roundCoordinate]);

  // Determine route endpoints based on ride status
  const routeEndpoints = useMemo(() => {
    if (!sourceLocation || !destinationLocation) {
      return null;
    }

    // Status 14 (ACCEPTED): Source to Driver Location
    if (rideStatus === RIDE_STATUS_CODES.ACCEPTED && driverLocation) {
      return {
        origin: sourceLocation,
        destination: driverLocation,
        routeType: 'pickup'
      };
    }

    // Status 16 (ONGOING): Driver Location to Destination
    if (rideStatus === RIDE_STATUS_CODES.ONGOING && driverLocation) {
      return {
        origin: driverLocation,
        destination: destinationLocation,
        routeType: 'trip'
      };
    }

    // Default: Source to Destination
    return {
      origin: sourceLocation,
      destination: destinationLocation,
      routeType: 'default'
    };
  }, [sourceLocation, destinationLocation, driverLocation, rideStatus]);

  // Calculate ETA based on duration
  const calculateETA = useCallback((durationText: string): string => {
    try {
      // Extract minutes from duration text (e.g., "15 mins" or "1 hour 30 mins")
      const matches = durationText.match(/(\d+)\s*(hour|min)/gi);
      let totalMinutes = 0;

      matches?.forEach(match => {
        const value = parseInt(match.match(/\d+/)?.[0] || '0');
        if (match.toLowerCase().includes('hour')) {
          totalMinutes += value * 60;
        } else {
          totalMinutes += value;
        }
      });

      if (totalMinutes > 0) {
        const etaTime = new Date(Date.now() + totalMinutes * 60 * 1000);
        return etaTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
    } catch (error) {
      Logger.error('Error calculating ETA:', error);
    }
    return '';
  }, []);

  // Fetch route using the local simulation service.
  const fetchRoute = useCallback(async (
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    cacheKey: string
  ): Promise<RouteData | null> => {
    try {
      Logger.log('Fetching local simulated route.');

      const response = await postReq({
        url: ENDPOINTS.GEOCODE,
        data: {
          origin: `${origin.latitude},${origin.longitude}`,
          destination: `${destination.latitude},${destination.longitude}`,
          action: DIRECTIONS,
        },
        server: 1,
      });

      if (response.data?.routes?.[0]) {
        const route = response.data.routes[0];
        const leg = route.legs[0];
        
        // Decode polyline
        const polylinePoints = await decodePolyline(route.overview_polyline.points);
        
        const routeData: RouteData = {
          polyline: polylinePoints,
          distance: leg.distance.text,
          duration: leg.duration.text,
          lastFetched: Date.now()
        };

        // Cache the result
        routeCache.current[cacheKey] = routeData;
        
        // Save to persistent storage
        try {
          await mmkvStorage.setItem(`route_${cacheKey}`, JSON.stringify(routeData));
        } catch (storageError) {
          Logger.warn('Failed to save route to storage:', storageError);
        }

        Logger.log('✅ Route fetched successfully:', {
          points: polylinePoints.length,
          distance: leg.distance.text,
          duration: leg.duration.text
        });

        return routeData;
      }
    } catch (error) {
      Logger.error('❌ Error fetching route:', error);
    }
    return null;
  }, []);

  // Get route from cache or fetch new one
  const getRoute = useCallback(async (
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ) => {
    const cacheKey = generateCacheKey(origin, destination, rideStatus);
    
    // Check if this is the same request as last time
    if (lastRequestRef.current === cacheKey) {
      Logger.log('⏭️ Skipping duplicate route request');
      return;
    }
    
    lastRequestRef.current = cacheKey;
    setIsRouteLoading(true);

    try {
      // Check in-memory cache first
      const cachedRoute = routeCache.current[cacheKey];
      const now = Date.now();
      
      if (cachedRoute && (now - cachedRoute.lastFetched) < CACHE_EXPIRY) {
        Logger.log('🎯 Using cached route');
        setRoutePolyline(cachedRoute.polyline);
        setRouteInfo({
          distance: cachedRoute.distance,
          duration: cachedRoute.duration,
          eta: calculateETA(cachedRoute.duration)
        });
        setIsRouteLoading(false);
        return;
      }

      // Check persistent storage
      try {
        const storedRoute = await mmkvStorage.getItem(`route_${cacheKey}`);
        if (storedRoute) {
          const parsedRoute: RouteData = JSON.parse(storedRoute);
          if ((now - parsedRoute.lastFetched) < CACHE_EXPIRY) {
            Logger.log('💾 Using stored route');
            routeCache.current[cacheKey] = parsedRoute;
            setRoutePolyline(parsedRoute.polyline);
            setRouteInfo({
              distance: parsedRoute.distance,
              duration: parsedRoute.duration,
              eta: calculateETA(parsedRoute.duration)
            });
            setIsRouteLoading(false);
            return;
          }
        }
      } catch (storageError) {
        Logger.warn('Error reading stored route:', storageError);
      }

      // Fetch new route
      const newRoute = await fetchRoute(origin, destination, cacheKey);
      if (newRoute) {
        setRoutePolyline(newRoute.polyline);
        setRouteInfo({
          distance: newRoute.distance,
          duration: newRoute.duration,
          eta: calculateETA(newRoute.duration)
        });
      }
    } catch (error) {
      Logger.error('Error getting route:', error);
    } finally {
      setIsRouteLoading(false);
    }
  }, [generateCacheKey, rideStatus, fetchRoute, calculateETA]);

  // Refresh route manually
  const refreshRoute = useCallback(() => {
    if (routeEndpoints) {
      lastRequestRef.current = null; // Clear last request to force refresh
      getRoute(routeEndpoints.origin, routeEndpoints.destination);
    }
  }, [routeEndpoints, getRoute]);

  // Effect to fetch route when endpoints change
  useEffect(() => {
    if (!routeEndpoints) {
      setRoutePolyline([]);
      setRouteInfo({ distance: '', duration: '', eta: '' });
      return;
    }

    // Clear any pending requests
    if (requestTimeoutRef.current) {
      clearTimeout(requestTimeoutRef.current);
    }

    // Debounce route requests to avoid too many API calls
    requestTimeoutRef.current = setTimeout(() => {
      getRoute(routeEndpoints.origin, routeEndpoints.destination);
    }, 500);

    return () => {
      if (requestTimeoutRef.current) {
        clearTimeout(requestTimeoutRef.current);
      }
    };
  }, [routeEndpoints, getRoute]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (requestTimeoutRef.current) {
        clearTimeout(requestTimeoutRef.current);
      }
    };
  }, []);

  return {
    routePolyline,
    routeInfo,
    isRouteLoading,
    refreshRoute
  };
}; 