/**
 * LocationEventHandler - Handles driver location and live tracking events
 * 
 * This handler processes:
 * - Real-time driver location updates
 * - ETA calculations and updates
 * - Driver arrival notifications
 * - Location-based state updates
 */

import { EventHandler, ProcessedEvent } from '../../../types/socket/SocketTypes';
import { Logger } from '../../../../utilities/utilityFunctions';
import { store } from '../../../../redux/store';
import { setDriverLocationUpdate } from '../../../../redux/slice/driverLocationSlice';
import { SOCKET_EVENTS } from '../../socket/SocketConfig';

// Location data interfaces based on API documentation
interface GetLiveRideData {
  success: boolean;
  message: string;
  data?: {
    rideId: string;
    location: {
      coordinates: number[]; // [latitude, longitude]
      timestamp?: number;
    };
    driverId: string;
    segmentId?: string;
    eta?: {
      duration: string;
      distance: string;
    };
    speed?: number;
    heading?: number;
  };
}

export class LocationEventHandler {
  private static instance: LocationEventHandler | null = null;
  private locationUpdateThrottle = new Map<string, number>();
  private readonly THROTTLE_INTERVAL = 500; // 500ms between updates for responsiveness

  private constructor() {
    Logger.log('📍 LocationEventHandler initialized');
  }

  public static getInstance(): LocationEventHandler {
    if (!LocationEventHandler.instance) {
      LocationEventHandler.instance = new LocationEventHandler();
    }
    return LocationEventHandler.instance;
  }

  /**
   * Main event handler that routes to specific handlers
   */
  public handle: EventHandler = async (event: ProcessedEvent<any>) => {
    try {
      Logger.log('📍 LocationEventHandler processing event:', { 
        type: event.type, 
        category: event.category 
      });

      switch (event.type) {
        case SOCKET_EVENTS.GET_LIVE_RIDE:
          await this.handleLiveRideLocation(event.data as GetLiveRideData);
          break;

        default:
          Logger.warn('📍 Unhandled location event type:', event.type);
      }

    } catch (error) {
      Logger.error('❌ Error in LocationEventHandler:', { 
        event: event.type, 
        error 
      });
    }
  };

  /**
   * Handle live driver location updates
   */
  private async handleLiveRideLocation(data: GetLiveRideData): Promise<void> {
    try {


      // Handle the nested structure: data might be ProcessedEvent with nested getLiveRide response
      let actualLocationData = data;
      
      // If data has nested structure (ProcessedEvent wrapper), extract the real getLiveRide response
      if ((data as any).data && (data as any).data.success !== undefined) {
        actualLocationData = (data as any).data;
        Logger.log('🔧 [LOCATION] Extracted getLiveRide data from ProcessedEvent wrapper');
      }

      if (!actualLocationData.success || !actualLocationData.data) {
        Logger.warn('📍 Invalid location data received:', {
          success: actualLocationData.success,
          hasData: !!actualLocationData.data,
          actualLocationData
        });
        return;
      }

      const locationData = actualLocationData?.data;
      const { rideId, driverId } = locationData;
      

      
      // Handle different location formats from backend
      let coordinates: number[];
      if (Array.isArray(locationData.location)) {
        // Backend sends location as array: [lat, lng]
        coordinates = locationData.location;
      } else if (locationData.location?.coordinates) {
        // Backend sends location as object: { coordinates: [lat, lng] }
        coordinates = locationData.location.coordinates;
      } else {
        Logger.warn('📍 Invalid location format received:', locationData.location);
        return;
      }

      // Throttle location updates to prevent excessive renders
      if (this.shouldThrottleUpdate(rideId)) {
        Logger.log('📍 Location update throttled for ride:', rideId);
        return;
      }

      // Update throttle timestamp
      this.locationUpdateThrottle.set(rideId, Date.now());

      // Validate coordinates
      if (!coordinates || coordinates.length !== 2) {
        Logger.warn('📍 Invalid coordinates received:', coordinates);
        return;
      }

      const [latitude, longitude] = coordinates;

      // Validate coordinate ranges
      if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        Logger.warn('📍 Invalid coordinate values:', { latitude, longitude });
        return;
      }

      // Create driver location update payload for Redux
      const driverLocationUpdate = {
        rideId,
        location: [latitude, longitude] as [number, number],
        driverId,
        segmentId: locationData.segmentId || 'unknown',
        timestamp: Date.now()
      };

      // Dispatch to Redux - this will be picked up by RideScreen
      store.dispatch(setDriverLocationUpdate(driverLocationUpdate));

      Logger.log('✅ Driver location updated successfully:', {
        rideId,
        coordinates: [latitude, longitude],
        driverId
      });

    } catch (error) {
      Logger.error('❌ Error handling live ride location:', error);
    }
  }

  /**
   * Check if location update should be throttled
   */
  private shouldThrottleUpdate(rideId: string): boolean {
    const lastUpdate = this.locationUpdateThrottle.get(rideId);
    if (!lastUpdate) return false;
    
    return (Date.now() - lastUpdate) < this.THROTTLE_INTERVAL;
  }

  /**
   * Clear throttle cache for a specific ride
   */
  public clearThrottleForRide(rideId: string): void {
    this.locationUpdateThrottle.delete(rideId);
  }

  /**
   * Clear all throttle cache
   */
  public clearAllThrottle(): void {
    this.locationUpdateThrottle.clear();
  }

  /**
   * Get throttle status for debugging
   */
  public getThrottleStatus(): Map<string, number> {
    return new Map(this.locationUpdateThrottle);
  }

  /**
   * Cleanup and destroy instance
   */
  public static destroy(): void {
    if (LocationEventHandler.instance) {
      LocationEventHandler.instance.clearAllThrottle();
      LocationEventHandler.instance = null;
    }
  }
} 