import { useState, useCallback, useRef, useEffect } from 'react';
import { Logger } from '@/utilities/utilityFunctions';

interface DriverLocationData {
  latitude: number;
  longitude: number;
  lastUpdated: number;
}

interface DriverMetadata {
  rideId: string;
  driverId: string;
  segmentId: string;
  lastUpdated: number;
}

interface UseDriverLocationManagerReturn {
  driverLocation: DriverLocationData | null;
  driverMetadata: DriverMetadata | null;
  updateDriverData: (payload: any) => void;
  clearDriverData: () => void;
  hasValidLocation: boolean;
  isLocationStale: (maxAgeMs?: number) => boolean;
}

export const useDriverLocationManager = (activeRideId?: string): UseDriverLocationManagerReturn => {
  const [driverLocation, setDriverLocation] = useState<DriverLocationData | null>(null);
  const [driverMetadata, setDriverMetadata] = useState<DriverMetadata | null>(null);
  const lastUpdateRef = useRef<number>(0);
  const STALE_THRESHOLD = 60000; // 1 minute

  // Update driver data from live ride payload
  const updateDriverData = useCallback((payload: any) => {
    try {
      const parsedPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;

      if (parsedPayload.payload?.success && 
          parsedPayload.payload?.data?.rideId && 
          parsedPayload.payload?.data?.location &&
          parsedPayload.payload?.data?.driverId) {
        
        const { data } = parsedPayload.payload;
        const now = Date.now();
        
        Logger.log('📍 Updating driver location data:', {
          rideId: data.rideId,
          driverId: data.driverId,
          segmentId: data.segmentId || 'not provided'
        });

        // Only update if this is for the current active ride
        if (!activeRideId || data.rideId === activeRideId) {
          // Store location data separately
          const locationData: DriverLocationData = {
            latitude: data.location[0],
            longitude: data.location[1],
            lastUpdated: now
          };

          // Store metadata separately
          const metadataData: DriverMetadata = {
            rideId: data.rideId,
            driverId: data.driverId,
            segmentId: data.segmentId || 'unknown',
            lastUpdated: now
          };

          setDriverLocation(locationData);
          setDriverMetadata(metadataData);
          lastUpdateRef.current = now;

          Logger.log('✅ Driver data updated successfully:', {
            rideId: metadataData.rideId,
            segmentId: metadataData.segmentId
          });
        } else {
          Logger.log('ℹ️ Ignoring driver data for different ride:', data.rideId);
        }
      } else {
        Logger.log('ℹ️ Invalid driver data payload received');
      }
    } catch (error) {
      Logger.error('❌ Error updating driver data:', error);
    }
  }, [activeRideId]);

  // Clear all driver data
  const clearDriverData = useCallback(() => {
    Logger.log('🧹 Clearing driver location data');
    setDriverLocation(null);
    setDriverMetadata(null);
    lastUpdateRef.current = 0;
  }, []);

  // Check if location is stale
  const isLocationStale = useCallback((maxAgeMs: number = STALE_THRESHOLD): boolean => {
    if (!driverLocation || !lastUpdateRef.current) return true;
    const age = Date.now() - lastUpdateRef.current;
    return age > maxAgeMs;
  }, [driverLocation]);

  // Check if we have valid location data
  const hasValidLocation = Boolean(
    driverLocation && 
    driverMetadata && 
    driverLocation.latitude && 
    driverLocation.longitude &&
    !isLocationStale()
  );

  // Clear data when active ride changes
  useEffect(() => {
    if (driverMetadata && driverMetadata.rideId !== activeRideId) {
      Logger.log('🔄 Active ride changed, clearing driver data');
      clearDriverData();
    }
  }, [activeRideId, driverMetadata, clearDriverData]);

  return {
    driverLocation,
    driverMetadata,
    updateDriverData,
    clearDriverData,
    hasValidLocation,
    isLocationStale
  };
}; 