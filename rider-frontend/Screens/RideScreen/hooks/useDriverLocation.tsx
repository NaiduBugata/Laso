import { useEffect, useCallback, useState } from 'react';
import { Logger } from '@/utilities/utilityFunctions';

// Driver location comes through API responses with this structure
interface LiveRideLocationPayload {
  payload: {
    success: boolean;
    message: string;
    data: {
      rideId: string;
      location: [number, number]; // [lat, lng]
      segmentId: string;
      driverId: string;
    };
  };
  hasData?: boolean;
}

interface DriverLocationData {
  latitude: number;
  longitude: number;
  segmentId: string;
  driverId: string;
  rideId: string;
  lastUpdated: number;
}

interface UseDriverLocationReturn {
  driverLocation: DriverLocationData | null;
  isLocationLoading: boolean;
  updateDriverLocation: (payload: any) => void;
}

export const useDriverLocation = (activeRideId?: string): UseDriverLocationReturn => {
  const [driverLocation, setDriverLocation] = useState<DriverLocationData | null>(null);
  const [isLocationLoading, setIsLocationLoading] = useState(false);

  // Handle driver location updates from API responses
  const handleDriverLocationUpdate = useCallback((payload: any) => {
    try {
      const parsedPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;

      Logger.log('📍 Driver location update received:', {
        hasPayload: !!parsedPayload.payload,
        success: parsedPayload.payload?.success,
        hasData: !!parsedPayload.payload?.data
      });

      // Check if this is a driver location update payload
      if (parsedPayload.payload?.success && 
          parsedPayload.payload?.data?.rideId && 
          parsedPayload.payload?.data?.location &&
          parsedPayload.payload?.data?.driverId) {
        
        const { data } = parsedPayload.payload;
        
        Logger.log('📍 Driver location data found:', {
          rideId: data.rideId,
          hasLocation: !!data.location,
          segmentId: data.segmentId,
          driverId: data.driverId
        });
        
        // Only update if this location update is for the current active ride
        if (!activeRideId || data.rideId === activeRideId) {
          const locationData: DriverLocationData = {
            latitude: data.location[0],
            longitude: data.location[1],
            segmentId: data.segmentId || 'unknown', // segmentId might not be present in payload
            driverId: data.driverId,
            rideId: data.rideId,
            lastUpdated: Date.now()
          };
          
          setDriverLocation(locationData);
          setIsLocationLoading(false);
          
          Logger.log("Driver location updated.");
        } else {
          Logger.log('ℹ️ Ignoring location update for different ride:', data.rideId);
        }
      } else {
        Logger.log('ℹ️ Event does not contain driver location data');
      }
    } catch (error) {
      Logger.error('❌ Error handling driver location update:', error);
      setIsLocationLoading(false);
    }
  }, [activeRideId]);

  // Clear driver location when ride changes
  useEffect(() => {
    if (driverLocation && driverLocation.rideId !== activeRideId) {
      Logger.log('🔄 Clearing driver location for ride change');
      setDriverLocation(null);
    }
  }, [activeRideId, driverLocation]);

  return {
    driverLocation,
    isLocationLoading,
    updateDriverLocation: handleDriverLocationUpdate
  };
}; 