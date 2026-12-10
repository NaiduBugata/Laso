import { ENDPOINTS, getReq, postReq } from "@/config";
import { GEOCODE } from "@/constants/Constatns";
import { setActiveRide, setShouldNavigateToCompletedScreen } from "@/redux/slice/RideSlice";
import { setPickupCity } from "@/redux/slice/locationSlice"; // Import setPickupCity action
import { store } from "@/redux/store";
import { reverseGeocodeLocation } from "@/src/services/maps/locationService";
import axios from "axios";
import * as Application from "expo-application";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { ToastRefTypes } from "./Toast/ToastTypes";
import { Logger } from "./logger";
// Use reduxDispatcher for non-component contexts
// No direct navigation imports - we'll use Redux for signaling completed rides

// Language is now imported from languageConfig module to avoid circular dependencies

// Log frequency management
const logFrequencyManager = {
  lastLogTime: 0,
  logInterval: 5000, // 5 seconds minimum between similar logs
  
  shouldLog: (logKey: string) => {
    const now = Date.now();
    const key = `${logKey}_${now}`;
    
    if (now - logFrequencyManager.lastLogTime > logFrequencyManager.logInterval) {
      logFrequencyManager.lastLogTime = now;
      return true;
    }
    return false;
  }
};

/** Standard ride status codes */
const RIDE_STATUS_CODES = {
  DEFAULT: -1,
  REQUESTED: 12,
  ACCEPTED: 14,
  ONGOING: 16,
  COMPLETED: 18,
  CANCELED_BY_USER: 10,
  CANCELED_BY_DRIVER: 11,
  NO_DRIVER_AVAILABLE: 20,
  DRIVER_ARRIVED:15
};

/** Standard ride types */
const RIDE_TYPE = {
  DAILY: 10,
  RENTAL: 11,
  OUTSTATION: 12,
  POOL: 20,
};

/** Location input types */
const LOCATION_INPUT_TYPES = {
  DEFAULT: "default",
  MAP: "map",
  SEARCH: "search",
};

/**
 * Function to handle errors and show toast messages.
 * Uses a ref for the Toast component to display errors.
 */
const handleError = (error: any) => {
  const toastRef = useRef<ToastRefTypes>(null);

  const showToast = (
    type: "success" | "error" | "warn" | "info",
    message: string
  ) => {
    if (toastRef.current) {
      toastRef.current.show(type, message);
    }
  };

  if (axios.isAxiosError(error)) {
    if (error.response) {
      // Server responded with a status code outside the 2xx range.
      showToast(
        "error",
        error.response.data.message || "Unexpected error occurred."
      );
    } else if (error.request) {
      // No response was received.
      showToast(
        "error",
        "No response from the server. Please check your connection."
      );
    } else {
      // Error during setting up the request.
      showToast("error", error.message);
    }
  } else {
    showToast("error", "An unexpected error occurred. Please try again.");
  }
};

/**
 * Function to get the device ID (iOS or Android)
 */
const getDeviceId = async () => {
  let deviceId;
  if (Platform.OS === "ios") {
    deviceId = await Application.getIosIdForVendorAsync();
  } else if (Platform.OS === "android") {
    deviceId = Application.getAndroidId();
  }
  return deviceId;
};

/**
 * Reverse geocodes the given latitude and longitude to get a formatted address.
 * The geocoding request is routed through the local simulation service in LASO mode.
 */
async function getReverseGeocodedAddress(latitude: number, longitude: number) {
  try {
    const result = await reverseGeocodeLocation({ latitude, longitude });
    if (result) return result.address;
    throw new Error("Address unavailable for these coordinates.");
  } catch (error) {
    Logger.warn("Reverse geocoding is unavailable.");
    throw error;
  }
}

/**
 * Reverse geocodes coordinates using the local simulation service in LASO mode.
 * This function extracts both the formatted address and locality information.
 * Also saves the city name to Redux pickupCity slice.
 */
const fetchAddressFromCoordinates = async (latitude: number, longitude: number) => {
  try {
    const result = await reverseGeocodeLocation({ latitude, longitude });
    if (!result) return "Unable to fetch address";
    if (result.city) store.dispatch(setPickupCity({ pickupCity: result.city }));
    return {
      locality: [result.name, result.city].filter(Boolean).join(", "),
      formatted_address: result.address,
      city: result.city || null,
    };
  } catch {
    Logger.warn("Reverse geocoding is unavailable for the requested coordinates.");
    return "Error fetching address";
  }
};

/**
 * Decode polyline points
 */
const decodePolyline = (t: string, e?: number) => {
  let points: { latitude: number; longitude: number }[] = [];
  let index = 0,
    len = t.length;
  let lat = 0,
    lng = 0;

  while (index < len) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = t.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    let dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = t.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    let dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
};

/**
 * Calculate distance between two points in km
 */
const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) => {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const R = 6371; // Radius of the Earth in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

/**
 * Fetch the latest ride status from the API and update Redux
 * This is called when an FCM notification with rideId is received
 * @param rideId - The ID of the ride to fetch status for
 * @param shareLink - Optional share link from FCM notification
 */
export async function fetchRideStatus(rideId: string, shareLink?: string, notificationData?: any) {
  try {
    // Logger.log('[FCM] Fetching ride status for ride:', rideId);
    const response = await getReq({
      url: `${ENDPOINTS.RIDE_STATUS_API}/${rideId}`,
      server: 2,
    });
    console.log("[fetchRideStatus] response", response, notificationData)
    if (response && response.success) {
      // Logger.log('[FCM] Updating active ride in Redux with:', response.rideDetails);
      // Create a copy of ride details and add share_link if provided
      const enhancedRideDetails = {
        ...response.rideDetails,
        // Only add share_link if it was provided and doesn't already exist
        ...(shareLink && { share_link: shareLink })
      };
      
      // Manage log frequency to reduce spam
      if (logFrequencyManager.shouldLog('enhanced_ride_details')) {
        Logger.log('[FCM] Enhanced ride details with share_link:', enhancedRideDetails);
      }
      store.dispatch(setActiveRide({ activeRide: enhancedRideDetails }));
      
      // Check if this is a COMPLETED ride status notification
      if (
        response.success &&
        (response.rideDetails.status === 'COMPLETED' || 
         response.rideDetails.status === '18' ||
         enhancedRideDetails.status === RIDE_STATUS_CODES.COMPLETED)
      ) {
        Logger.log('[FCM] Detected COMPLETED status - navigating to RideCompletedScreen');
        
        // Enhance the ride details with a special flag to indicate it's completed
        const completeRideWithDetails = {
          ...enhancedRideDetails,
          _completedViaFcm: true,  // Special flag to trigger ride completion UI flow
          _completedTimestamp: new Date().toISOString()
        };
        
        // Dispatch the enhanced ride details with the completion flag
        store.dispatch(setActiveRide({ activeRide: completeRideWithDetails }));
        
        // Navigate to RideCompletedScreen and remove previous screens
        store.dispatch(setShouldNavigateToCompletedScreen({ shouldNavigate: true }));
        
        Logger.log('[FCM] Dispatched ride completion navigation flag');
        return completeRideWithDetails;
      }
      
      return enhancedRideDetails;
    } else {
        // Logger.error('[FCM] Failed to fetch ride status:', response?.message);
      return null;
    }
  } catch (error) {
    // Logger.error('[FCM] Error fetching ride status:', error);
    return null;
  }
};


/**
 * Generate a unique ride ID
 */
const generateUniqueRideId = (): string => {
  const timestamp = new Date().getTime(); // Current timestamp in milliseconds
  const randomPart = Math.floor(Math.random() * 10000); // Random number between 0-9999
  return `${timestamp}-${randomPart}`;
};



export {
  calculateDistance, decodePolyline, fetchAddressFromCoordinates, generateUniqueRideId, getDeviceId,
  getReverseGeocodedAddress, handleError, LOCATION_INPUT_TYPES, Logger, RIDE_STATUS_CODES,
  RIDE_TYPE
};
  