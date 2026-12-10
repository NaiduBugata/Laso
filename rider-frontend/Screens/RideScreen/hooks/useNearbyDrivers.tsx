import { Logger } from '@/utilities/utilityFunctions';
import { useCallback, useRef, useState } from 'react';
import { ENDPOINTS, postReq } from "@/config";
import { useToast } from "@/utilities";
import { useSelector } from "react-redux";

export function useNearbyDrivers() {
  // Get pickup and drop city from Redux state
  const { pickupCity, dropCity } = useSelector((state: any) => state.location);
  const [isLoading, setIsLoading] = useState(true);
  const [cabTypes, setCabTypes] = useState<any[]>([]);
  const [nearbyDrivers, setNearbyDrivers] = useState<any[]>([]);
  const [isDriversAvailable, setIsDriversAvailable] = useState(false);
  const [selectedCabType, setSelectedCabType] = useState<any>(null);
  const { showToast } = useToast();

  // API request throttling system
  const apiThrottleRef = useRef({
    lastRequestTime: 0,
    backoffTime: 1000, // Start with 1 second backoff
    isThrottled: false,
    retryTimeoutId: null as NodeJS.Timeout | null,
    lastRequestParams: null as any,
    retryCount: 0, // Track number of retries for network errors
    maxRetries: 3, // Maximum number of retries
  });

  // Throttled version of findNearbyDrivers
  const findNearbyDrivers = useCallback(async (
    request_type_id: string,
    source: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    selectedSegment?: string
  ) => {
    try {
      // Skip if we don't have source/destination
      if (!source?.latitude || !destination?.latitude) {
        // Logger.log("Skipping findNearbyDrivers - missing coordinates");
        setIsLoading(false);
        return;
      }

      // Logger.log(`Finding nearby drivers for request_type: ${request_type_id}, segment: ${selectedSegment || 'none'}`);
      // Logger.log(`Source: ${source.latitude}, ${source.longitude}`);
      // Logger.log(`Destination: ${destination.latitude}, ${destination.longitude}`);
      
      setIsLoading(true);

      const now = Date.now();
      const throttleData = apiThrottleRef.current;
      
      // Create request parameters object
      const requestParams = {
        request_type: (request_type_id && typeof request_type_id === 'string' && request_type_id.trim() !== '') ? request_type_id : '10', // Default to '10' (daily) if invalid
        source: {
          latitude: source.latitude,
          longitude: source.longitude,
          city_name: pickupCity || null
        },
        destination: {
          latitude: destination.latitude,
          longitude: destination.longitude,
          city_name: dropCity || null
        }
      };
      
      // Skip if same parameters were used in the last 10 seconds (reduced from 30)
      const isSameRequest = throttleData.lastRequestParams && 
        JSON.stringify(throttleData.lastRequestParams) === JSON.stringify(requestParams);
      
      if (isSameRequest && now - throttleData.lastRequestTime < 10000) {
        // Logger.log("Skipping duplicate nearby drivers request (within 10s)");
        setIsLoading(false);
        return;
      }
      
      // Update tracking
      throttleData.lastRequestTime = now;
      throttleData.lastRequestParams = requestParams;
      
      // Make the actual API call
      let option = {
        url: ENDPOINTS.GET_NEARBY_DRIVERS,
        data: requestParams
      };
      
      //   Logger.log("Making API call to find nearby drivers", option);
      const response = await postReq(option);
      // Logger.log("Nearby drivers API response:", 
      //   response.success ? 
      //   `Success - ${response?.fare_estimates?.length || 0} cab types, ${response?.drivers?.length || 0} drivers` : 
      //   `Failed - ${response?.message || 'Unknown error'}`);
      
      // Reset backoff time on success
      throttleData.backoffTime = 1000;
      
      if (response.success) {
        setCabTypes(response?.fare_estimates || []);
        setNearbyDrivers(response?.drivers || []);
        
        // Set selected cab type - prioritize selected segment if available
        if (response?.fare_estimates?.length > 0) {
          const segmentCab = selectedSegment 
            ? response.fare_estimates.find(cab => cab.segment_id === selectedSegment)
            : null;
          const cabToSelect = segmentCab || response.fare_estimates[0];
          // Logger.log("Setting selected cab type:", cabToSelect?.taxiname || cabToSelect?.segment_id);
          setSelectedCabType(cabToSelect);
        }
        setIsDriversAvailable(response?.drivers?.length > 0);
      } else {
        // Logger.log("Failed to get nearby drivers:", response?.message);
        showToast("error", response?.message || "Failed to get nearby drivers");
      }
    } catch (error: any) {
      // Handle rate-limiting (429) errors
      if (error?.response?.status === 429) {
        const retryAfter = error?.response?.headers?.['retry-after'] 
          ? parseInt(error.response.headers['retry-after']) * 1000 
          : 60000; // Default to 60s if no header
        
        // Set throttle state
        apiThrottleRef.current.isThrottled = true;
        apiThrottleRef.current.backoffTime = Math.max(
          retryAfter, 
          apiThrottleRef.current.backoffTime * 2
        ); // Use retry-after or exponential backoff
        
        // Schedule retry
        if (apiThrottleRef.current.retryTimeoutId) {
          clearTimeout(apiThrottleRef.current.retryTimeoutId);
        }
      }
      
      // Handle Network Errors specifically
      const isNetworkError = error?.message === 'Network Error';
      if (isNetworkError && apiThrottleRef.current.retryCount < apiThrottleRef.current.maxRetries) {
        // Logger.log(`Network error occurred. Retry attempt ${apiThrottleRef.current.retryCount + 1} of ${apiThrottleRef.current.maxRetries}`);
        
        // Increment retry count
        apiThrottleRef.current.retryCount++;
        
        // Use exponential backoff for network errors
        const backoffTime = Math.min(30000, 1000 * Math.pow(2, apiThrottleRef.current.retryCount));
        // Logger.log(`Retrying in ${backoffTime/1000} seconds...`);
        
        // Clear any existing timeout
        if (apiThrottleRef.current.retryTimeoutId) {
          clearTimeout(apiThrottleRef.current.retryTimeoutId);
        }
        
        // Schedule retry
        apiThrottleRef.current.retryTimeoutId = setTimeout(() => {
          // Logger.log("Retrying findNearbyDrivers after network error...");
          // Store the params for retry
          const params = apiThrottleRef.current.lastRequestParams;
          if (params) {
            findNearbyDrivers(
              params.request_type,
              params.source,
              params.destination
            );
          }
        }, backoffTime);
      } else if (isNetworkError) {
        // Reset retry count after max retries reached
        // Logger.log(`Maximum retry attempts (${apiThrottleRef.current.maxRetries}) reached for network error.`);
        apiThrottleRef.current.retryCount = 0;
        showToast("error", "Network connection issue. Please check your internet connection.");
      } else {
        // For non-network errors
        // Logger.log("Error fetching nearby drivers:", error);
        showToast("error", "Failed to get nearby drivers");
      }
    } finally {
      setIsLoading(false);
    }
  }, [showToast, pickupCity, dropCity]);

  const clearThrottleTimeout = useCallback(() => {
    if (apiThrottleRef.current.retryTimeoutId) {
      clearTimeout(apiThrottleRef.current.retryTimeoutId);
      apiThrottleRef.current.retryTimeoutId = null;
      apiThrottleRef.current.retryCount = 0; // Reset retry count when clearing timeout
    }
  }, []);

  return {
    isLoading,
    setIsLoading,
    cabTypes,
    nearbyDrivers,
    isDriversAvailable,
    selectedCabType,
    setSelectedCabType,
    findNearbyDrivers,
    clearThrottleTimeout,
    setCabTypes,
  };
} 