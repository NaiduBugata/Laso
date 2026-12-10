import { Logger } from '@/utilities/utilityFunctions';
import { useState, useCallback, useRef, useEffect } from 'react';
import axios from 'axios';
import mmkvStorage from '../../../config/storage/mmkvStorage';
import { decodePolyline } from "@/utilities";
import { RIDE_STATUS_CODES } from "@/utilities/utilityFunctions";
import { useRenderTracker } from "@/utilities/performanceMonitor";
import { ENDPOINTS, postReq } from '@/config';
import { DIRECTIONS } from '@/constants/Constatns';

// Define the RouteInfo type
export interface RouteInfo {
  distance: string;
  duration: string;
  polyline: { latitude: number; longitude: number }[];
  lastFetched: number;
}

export function useRouteCalculation(
  source: { latitude: number; longitude: number } | null,
  destination: { latitude: number; longitude: number } | null,
  driver: { latitude: number; longitude: number } | null,
  rideStatus: string
) {
  const [route, setRoute] = useState<{ latitude: number; longitude: number }[]>([]);
  const [routeInfo, setRouteInfo] = useState<{ distance: string; duration: string }>({
    distance: "",
    duration: ""
  });
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  
  // Track re-renders and prop changes
  const renderCount = useRenderTracker('useRouteCalculation', {
    source: source ? `${source.latitude.toFixed(6)},${source.longitude.toFixed(6)}` : 'null',
    destination: destination ? `${destination.latitude.toFixed(6)},${destination.longitude.toFixed(6)}` : 'null',
    driver: driver ? `${driver.latitude.toFixed(6)},${driver.longitude.toFixed(6)}` : 'null',
    rideStatus,
    isRouteLoading,
    routeLength: route.length,
  });

  // Cache variables
  const ROUTE_CACHE_EXPIRY = 60000; // 1 minute cache expiry
  const lastRouteRequest = useRef<string | null>(null);
  const routeCache = useRef<Record<string, RouteInfo>>({});

  // Log when route info is updated
  useEffect(() => {
    console.log('[useRouteCalculation] Route info updated:', {
      distance: routeInfo.distance,
      duration: routeInfo.duration,
      routePoints: route.length,
      isLoading: isRouteLoading,
      renderCount
    });
  }, [routeInfo, route.length, isRouteLoading]);

  // Update route info from server data
  const updateRouteInfoFromServer = useCallback((distanceText: string, durationText: string) => {
    if (distanceText && durationText) {
      setRouteInfo({
        distance: distanceText,
        duration: durationText
      });
    }
  }, []);

  // Fetch route with caching
  const fetchRouteWithCaching = useCallback(async () => {
    Logger.log("Fetching cached local ride route.");
    try {
      // Skip if we don't have valid coordinates
      if (!source?.latitude || !destination?.latitude) {
        return;
      }
      
      // Skip for completed or canceled rides
      if (rideStatus === RIDE_STATUS_CODES.COMPLETED.toString() ||
          rideStatus === RIDE_STATUS_CODES.CANCELED_BY_DRIVER.toString() ||
          rideStatus === RIDE_STATUS_CODES.CANCELED_BY_USER.toString()) {
        return;
      }
      
      setIsRouteLoading(true);
      
      // Create a unique request key to prevent duplicate calls
      let requestKey: string;
      let originCoords, destCoords;
      
      // Always include ride status in the cache key
      const statusKey = rideStatus || 'DEFAULT';
      
      // Determine origin and destination based on ride status
      if (driver?.latitude && rideStatus === RIDE_STATUS_CODES.ACCEPTED.toString()) {
        // For ACCEPTED rides: source -> driver
        originCoords = `${source.latitude},${source.longitude}`;
        destCoords = `${driver.latitude},${driver.longitude}`;
      } else if (driver?.latitude && rideStatus === RIDE_STATUS_CODES.ONGOING.toString()) {
        // For ONGOING rides: driver -> destination
        originCoords = `${driver.latitude},${driver.longitude}`;
        destCoords = `${destination.latitude},${destination.longitude}`;
      } else if (driver?.latitude && rideStatus === RIDE_STATUS_CODES.DEFAULT.toString()) {
        // For DEFAULT/REQUESTED rides: driver -> source
        originCoords = `${driver.latitude},${driver.longitude}`;
        destCoords = `${source.latitude},${source.longitude}`;
      } else {
        // For DEFAULT/REQUESTED rides: Source -> Destination
        originCoords = `${source.latitude},${source.longitude}`;
        destCoords = `${destination.latitude},${destination.longitude}`;
      }
      
      // Create a consistent cache key with status
      requestKey = `${originCoords}-${destCoords}-${statusKey}`;
      
      // Debug logs for cache key
      Logger.log(`[useRouteCalculation] Cache check - lastRequest: ${lastRouteRequest.current}, currentKey: ${requestKey}, status: ${rideStatus}`);
      
      // Only skip if we're not forcing a refresh and the request is the same
      if (lastRouteRequest.current === requestKey) {
        Logger.log('[useRouteCalculation] Skipping duplicate request');
        setIsRouteLoading(false);
        return;
      }
      
      lastRouteRequest.current = requestKey;
      
      // Check in-memory cache first
      const now = Date.now();
      const cachedRoute = routeCache.current[requestKey];
      
      if (cachedRoute) {
        const cacheAge = now - cachedRoute.lastFetched;
        const isCacheValid = cacheAge < ROUTE_CACHE_EXPIRY;
        
        Logger.log(`[useRouteCalculation] Cache ${isCacheValid ? 'HIT' : 'STALE'} - Age: ${cacheAge}ms`);
        
        if (isCacheValid) {
          setRoute(cachedRoute.polyline);
          setRouteInfo({
            distance: cachedRoute.distance,
            duration: cachedRoute.duration,
          });
          setIsRouteLoading(false);
          return;
        }
      } else {
        Logger.log('[useRouteCalculation] Cache MISS');
      }
      
      // Try to get from persistent storage
      try {
        const storageKey = `route_${requestKey}`;
        const storedRouteJSON = await mmkvStorage.getItem(storageKey);
        if (storedRouteJSON) {
          const storedRoute = JSON.parse(storedRouteJSON) as RouteInfo & { lastFetched: number };
          const cacheAge = now - storedRoute.lastFetched;
          const isCacheValid = cacheAge < ROUTE_CACHE_EXPIRY;
          
          Logger.log(`[useRouteCalculation] Storage cache ${isCacheValid ? 'HIT' : 'STALE'} - Age: ${cacheAge}ms`);
          
          if (isCacheValid) {
            setRoute(storedRoute.polyline);
            setRouteInfo({
              distance: storedRoute.distance,
              duration: storedRoute.duration,
            });
            
            // Update in-memory cache
            routeCache.current[requestKey] = storedRoute;
            setIsRouteLoading(false);
            return;
          }
        }
      } catch (error) {
        Logger.log('[useRouteCalculation] Error reading from storage:', error);
      }
      
      Logger.log(`Fetching route: ${originCoords} -> ${destCoords}`);
      
      const response = await postReq({
        url: ENDPOINTS.GEOCODE,
        data: {
          origin: originCoords,
          destination: destCoords,
          action: DIRECTIONS,
        },
        server: 1,
      });
      
      if (response?.data?.routes?.[0]?.overview_polyline?.points) {
        const points = response.data.routes[0].overview_polyline.points;
        const routeCoordinates = await decodePolyline(points);
        
        // Get distance and duration from response
        const leg = response.data.routes[0].legs[0];
        const distance = leg.distance.text;
        const duration = leg.duration.text;
        
        // Update state
        setRoute(routeCoordinates);
        setRouteInfo({
          distance,
          duration
        });
        
        // Save to cache
        const routeData: RouteInfo = {
          distance,
          duration,
          polyline: routeCoordinates,
          lastFetched: now
        };
        
        routeCache.current[requestKey] = routeData;
        
        // Also save to persistent storage
        try {
          await mmkvStorage.setItem(
            `route_${requestKey}`,
            JSON.stringify(routeData)
          );
        } catch (storageError) {
          Logger.log('Error saving route to storage:', storageError);
        }
        
        Logger.log(`Route fetched with ${routeCoordinates.length} points, distance: ${distance}, duration: ${duration}`);
      }
    } catch (error) {
      Logger.log("Error fetching route:", error);
    } finally {
      setIsRouteLoading(false);
    }
  }, [source, destination, driver, rideStatus]);

  // Clear the route
  const clearRoute = useCallback(() => {
    setRoute([]);
    setRouteInfo({ distance: "", duration: "" });
  }, []);

  // Set a pre-decoded polyline
  const setPreDecodedRoute = useCallback((
    polyline: { latitude: number; longitude: number }[],
    distance?: string,
    duration?: string
  ) => {
    setRoute(polyline);
    
    if (distance && duration) {
      setRouteInfo({
        distance,
        duration
      });
    }
  }, []);

  // Effect to fetch route when dependencies change
  useEffect(() => {
    let isSubscribed = true;
    let timeoutId: NodeJS.Timeout | null = null;
    
    const fetchAndSetRoute = async () => {
      try {
        if (isSubscribed) {
          await fetchRouteWithCaching();
        }
      } catch (error) {
        Logger.log("Error in route fetching:", error);
      }
    };
    
    // Use debounced route fetching to prevent too many API calls
    timeoutId = setTimeout(fetchAndSetRoute, 300);
    
    return () => {
      isSubscribed = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [source?.latitude, source?.longitude, destination?.latitude, destination?.longitude, 
      driver?.latitude, driver?.longitude, rideStatus, fetchRouteWithCaching]);

  return {
    route,
    routeInfo,
    isRouteLoading,
    updateRouteInfoFromServer,
    fetchRouteWithCaching,
    clearRoute,
    setPreDecodedRoute
  };
} 