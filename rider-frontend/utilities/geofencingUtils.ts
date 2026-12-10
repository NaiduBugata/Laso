import { Logger } from '@/utilities/utilityFunctions';
/**
 * Utility functions for geofencing and coordinate checking
 */

/**
 * Parses the bounds string from API into an array of coordinate points
 * @param boundsString - String in the format "(lat1, lon1),(lat2, lon2),..."
 * @returns Array of coordinate points [{lat, lon}, ...]
 */
export const parsePolygonBounds = (boundsString: string): {lat: number, lon: number}[] => {
  if (!boundsString) return [];

  try {
    // Remove extra quotes and "bounds:" prefix if present
    const cleanedString = boundsString
      .replace(/['"]/g, '')
      .replace(/^.*?bounds:\s*/, '')
      .replace(/^\{|\}$/g, '');
    
    // Parse coordinates
    const coordPairs = cleanedString.split('),(');
    
    return coordPairs.map(pair => {
      // Remove surrounding parentheses
      const cleanPair = pair.replace(/^\(|\)$/g, '');
      const [lat, lon] = cleanPair.split(',').map(parseFloat);
      return { lat, lon };
    });
  } catch (error) {
    Logger.error("Error parsing polygon bounds:", error);
    return [];
  }
};

/**
 * Checks if a point is inside a polygon using ray casting algorithm
 * @param point - The point to check {latitude, longitude}
 * @param polygon - Array of polygon vertices [{lat, lon}, ...]
 * @returns boolean - true if point is inside polygon
 */
export const isPointInPolygon = (
  point: {latitude: number, longitude: number}, 
  polygon: {lat: number, lon: number}[]
): boolean => {
  if (!point || !polygon || polygon.length < 3) return false;

  const { latitude, longitude } = point;
  let isInside = false;
  
  // Ray casting algorithm
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lon;
    const yi = polygon[i].lat;
    const xj = polygon[j].lon;
    const yj = polygon[j].lat;
    
    const intersect = ((yi > latitude) !== (yj > latitude)) &&
      (longitude < (xj - xi) * (latitude - yi) / (yj - yi) + xi);
      
    if (intersect) isInside = !isInside;
  }
  
  return isInside;
};

/**
 * Checks if a point is within the circular boundary defined by a center and radius
 * @param point - The point to check {latitude, longitude}
 * @param center - Center of the circle {lat, lon}
 * @param radiusKm - Radius of the circle in kilometers
 * @returns boolean - true if point is inside the circle
 */
export const isPointInCircle = (
  point: {latitude: number, longitude: number},
  center: {lat: number, lon: number},
  radiusKm: number
): boolean => {
  if (!point || !center) return false;

  // Haversine formula for calculating distance between two points on Earth
  const R = 6371; // Earth's radius in km
  const dLat = toRad(center.lat - point.latitude);
  const dLon = toRad(center.lon - point.longitude);
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(toRad(point.latitude)) * Math.cos(toRad(center.lat)) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = R * c;
  
  return distance <= radiusKm;
};

/**
 * Convert degrees to radians
 */
const toRad = (degrees: number): number => {
  return degrees * Math.PI / 180;
};

/**
 * Check if coordinates are within any active region
 * @param coordinates - The coordinates to check {latitude, longitude}
 * @param activeRegions - Array of active regions from the API
 * @returns boolean - true if coordinates are within any active region
 */
export const isWithinActiveRegions = (
  coordinates: {latitude: number, longitude: number},
  activeRegions: any[]
): boolean => {
  if (!coordinates || !activeRegions || !activeRegions.length) return false;

  return activeRegions.some(region => {
    if (!region.status || !region.status.bound_type || !region.status.bounds) {
      return false;
    }

    if (region.status.bound_type === 'polygon') {
      const polygonPoints = parsePolygonBounds(region.status.bounds);
      return isPointInPolygon(coordinates, polygonPoints);
    }
    
    if (region.status.bound_type === 'circle') {
      try {
        const { center, radius } = JSON.parse(region.status.bounds);
        return isPointInCircle(
          coordinates,
          { lat: center.latitude, lon: center.longitude },
          radius
        );
      } catch (error) {
        Logger.error("Error parsing circle bounds:", error);
        return false;
      }
    }
    
    return false;
  });
};
