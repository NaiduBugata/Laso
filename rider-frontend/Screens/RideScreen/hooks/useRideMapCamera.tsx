import { useRef, useCallback } from 'react';
import { RealMapHandle } from '@/src/components/RealMapView';
import { Logger, RIDE_STATUS_CODES } from '@/utilities/utilityFunctions';

interface Coordinate {
  latitude: number;
  longitude: number;
}

interface MapMarker {
  id: string;
  coordinate: Coordinate;
  type: string;
}

interface UseRideMapCameraProps {
  mapMarkers: MapMarker[];
  driverLocation?: Coordinate | null;
  rideStatus: number;
}

interface UseRideMapCameraReturn {
  mapRef: React.RefObject<RealMapHandle | null>;
  animateToDriverLocation: () => void;
  animateToFitAllMarkers: () => void;
  animateToSourceWithZoom: () => void;
  animateToDestinationWithZoom: () => void;
}

export const useRideMapCamera = ({
  mapMarkers,
  driverLocation,
  rideStatus
}: UseRideMapCameraProps): UseRideMapCameraReturn => {
  const mapRef = useRef<RealMapHandle | null>(null);

  // Animate to driver location with appropriate zoom
  const animateToDriverLocation = useCallback(() => {
    if (!driverLocation || !mapRef.current) {
      Logger.warn('⚠️ Cannot animate to driver - no location or map ref');
      return;
    }

    Logger.log('🎯 Animating to driver location');
    mapRef.current.animateToRegion({
      latitude: driverLocation.latitude,
      longitude: driverLocation.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 1000);
  }, [driverLocation]);

  // Animate to fit all relevant markers based on ride status
  const animateToFitAllMarkers = useCallback(() => {
    if (!mapRef.current) {
      Logger.warn('⚠️ Cannot fit markers - no map ref');
      return;
    }

    const coordinates: Coordinate[] = [];

    // Always include source and destination
    mapMarkers.forEach(marker => {
      coordinates.push(marker.coordinate);
    });

    // Include driver location if available
    if (driverLocation) {
      coordinates.push(driverLocation);
    }

    if (coordinates.length === 0) {
      Logger.warn('⚠️ No coordinates to fit');
      return;
    }

    Logger.log('🗺️ Fitting all markers to view', { coordinatesCount: coordinates.length });
    mapRef.current.fitToCoordinates(coordinates, {
      edgePadding: { 
        top: 200,    // Account for header
        right: 50, 
        bottom: 300, // Account for bottom sheet
        left: 50 
      },
      animated: true,
    });
  }, [mapMarkers, driverLocation]);

  // Animate to source with zoom (for pickup scenarios)
  const animateToSourceWithZoom = useCallback(() => {
    const sourceMarker = mapMarkers.find(marker => marker.type === 'source');
    if (!sourceMarker || !mapRef.current) {
      Logger.warn('⚠️ Cannot animate to source - no marker or map ref');
      return;
    }

    Logger.log('🎯 Animating to source location');
    mapRef.current.animateToRegion({
      latitude: sourceMarker.coordinate.latitude,
      longitude: sourceMarker.coordinate.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 1000);
  }, [mapMarkers]);

  // Animate to destination with zoom (for trip scenarios)
  const animateToDestinationWithZoom = useCallback(() => {
    const destinationMarker = mapMarkers.find(marker => marker.type === 'destination');
    if (!destinationMarker || !mapRef.current) {
      Logger.warn('⚠️ Cannot animate to destination - no marker or map ref');
      return;
    }

    Logger.log('🎯 Animating to destination location');
    mapRef.current.animateToRegion({
      latitude: destinationMarker.coordinate.latitude,
      longitude: destinationMarker.coordinate.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 1000);
  }, [mapMarkers]);

  return {
    mapRef,
    animateToDriverLocation,
    animateToFitAllMarkers,
    animateToSourceWithZoom,
    animateToDestinationWithZoom,
  };
}; 