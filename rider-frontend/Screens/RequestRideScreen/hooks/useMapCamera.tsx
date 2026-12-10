import { useCallback } from 'react';
import { RealMapHandle } from '@/src/components/RealMapView';
import { MapRegion } from '@/src/services/maps/mapTypes';
import { RequestRideMapMarker } from '@/types/requestRide';
import { Logger } from '@/utilities/utilityFunctions';

interface UseMapCameraProps {
  mapMarkers: RequestRideMapMarker[];
  mapRef: React.RefObject<RealMapHandle | null>;
}

interface MapCameraHook {
  animateToSourceWithZoom: () => void;
  animateToFitBothMarkers: () => void;
  animateToRegion: (region: MapRegion, duration?: number) => void;
}

export const useMapCamera = ({ mapMarkers, mapRef }: UseMapCameraProps): MapCameraHook => {
  // Animate to source location with high zoom
  const animateToSourceWithZoom = useCallback(() => {
    if (!mapRef.current || mapMarkers.length === 0) {
      Logger.log('🗺️ Cannot animate to source: mapRef or markers missing');
      return;
    }

    const sourceMarker = mapMarkers.find(marker => marker.type === 'source');
    if (!sourceMarker) {
      Logger.log('🗺️ Cannot animate to source: source marker not found');
      return;
    }

    const region: MapRegion = {
      latitude: sourceMarker.coordinate.latitude,
      longitude: sourceMarker.coordinate.longitude,
      latitudeDelta: 0.005, // High zoom level
      longitudeDelta: 0.005,
    };

    Logger.log('🗺️ Animating to source location');
    mapRef.current.animateToRegion(region, 1000);
  }, [mapMarkers, mapRef]);

  // Animate to fit both source and destination markers
  const animateToFitBothMarkers = useCallback(() => {
    if (!mapRef.current || mapMarkers.length < 2) {
      Logger.log('🗺️ Cannot fit both markers: mapRef or insufficient markers');
      return;
    }

    const sourceMarker = mapMarkers.find(marker => marker.type === 'source');
    const destinationMarker = mapMarkers.find(marker => marker.type === 'destination');
    
    if (!sourceMarker || !destinationMarker) {
      Logger.log('🗺️ Cannot fit both markers: source or destination marker missing');
      return;
    }

    const coordinates = [sourceMarker.coordinate, destinationMarker.coordinate];
    
    Logger.log('🗺️ Fitting both markers in view');
    mapRef.current.fitToCoordinates(coordinates, {
      edgePadding: {
        top: 100,
        right: 50,
        bottom: 300,
        left: 50,
      },
      animated: true,
    });
  }, [mapMarkers, mapRef]);

  // Generic region animation
  const animateToRegion = useCallback((region: MapRegion, duration: number = 1000) => {
    if (!mapRef.current) {
      Logger.log('🗺️ Cannot animate to region: mapRef missing');
      return;
    }
    
    Logger.log('🗺️ Animating map camera');
    mapRef.current.animateToRegion(region, duration);
  }, [mapRef]);

  return {
    animateToSourceWithZoom,
    animateToFitBothMarkers,
    animateToRegion,
  };
}; 