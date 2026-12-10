import { useState, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import { postReq } from '@/config/apiService';
import { ENDPOINTS } from '@/config/apiConfig';
import { Logger } from '@/utilities/utilityFunctions';
import { NearbyDriversRequest, NearbyDriversResponse, RequestRideLocation, Driver, FareEstimate } from '@/types/requestRide';

interface UseNearbyDriversAPIReturn {
  nearbyDrivers: Driver[];
  fareEstimates: FareEstimate[];
  isLoading: boolean;
  error: string | null;
  fetchNearbyDrivers: (source: RequestRideLocation, destination: RequestRideLocation, rideCategory: number) => Promise<void>;
  pickupCity: string;
  dropCity: string;
}

export const useNearbyDriversAPI = (): UseNearbyDriversAPIReturn => {
  const [nearbyDrivers, setNearbyDrivers] = useState<Driver[]>([]);
  const [fareEstimates, setFareEstimates] = useState<FareEstimate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Add request tracking to prevent duplicate calls
  const activeRequestRef = useRef<string | null>(null);
  const lastRequestTimeRef = useRef<number>(0);

  // Get city names from Redux store
  const { pickupCity, dropCity } = useSelector((state: any) => state.location);
  
  const fetchNearbyDrivers = useCallback(async (
    source: RequestRideLocation,
    destination: RequestRideLocation,
    rideCategory: number
  ) => {
    try {
      setIsLoading(true);
      setError(null);

      // Prepare request parameters
      const requestParams: NearbyDriversRequest = {
        request_type: (rideCategory && typeof rideCategory === 'number' && rideCategory > 0) ? rideCategory : 10, // Default to 10 (daily) if invalid
        source: {
          latitude: source.coordinates[0],
          longitude: source.coordinates[1],
          city_name: pickupCity || 'Unknown'
        },
        destination: {
          latitude: destination.coordinates[0],
          longitude: destination.coordinates[1],
          city_name: dropCity || 'Unknown'
        }
      };

      // Prepare API options
      const option = {
        url: ENDPOINTS.GET_NEARBY_DRIVERS,
        data: requestParams
      };

      // Make API call
      const response = await postReq(option);

      if (response?.success) {
        setNearbyDrivers(response.drivers || []);
        setFareEstimates(response.fare_estimates || []);
        Logger.log(`✅ Found ${response.drivers?.length || 0} nearby drivers`);
        Logger.log(`✅ Found ${response.fare_estimates?.length || 0} fare estimates`);
      } else {
        setError('Failed to fetch nearby drivers');
        Logger.warn('⚠️ API returned unsuccessful response:', response);
      }
    } catch (err: any) {
      const errorMessage = err?.message || 'Network error while fetching nearby drivers';
      setError(errorMessage);
      Logger.error('❌ Error fetching nearby drivers:', err);
    } finally {
      setIsLoading(false);
    }
  }, [pickupCity, dropCity]);

  return {
    nearbyDrivers,
    fareEstimates,
    isLoading,
    error,
    fetchNearbyDrivers,
    pickupCity,
    dropCity
  };
}; 