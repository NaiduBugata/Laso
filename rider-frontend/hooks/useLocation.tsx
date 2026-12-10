import { Logger } from '@/utilities/utilityFunctions';
// useLocation.ts - Production-Safe Implementation
import { Colors } from "@/constants";
import {
  setBackgroundPermission,
  setCurrentLocation,
  setForegroundPermission,
  setLocationServices,
  setPickupCity,
} from "@/redux/slice/locationSlice";
import { RootState } from "@/redux/store";
import { useToast } from "@/utilities";
import { robustLocationManager } from "@/utilities/robustLocationManager";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { getDeviceLocation } from "@/src/services/maps/locationService";
import * as IntentLauncher from "expo-intent-launcher";
import * as Location from "expo-location";
import { useCallback, useState, useEffect, useRef } from "react";
import { Alert, Linking, Platform } from "react-native";
import { useDispatch, useSelector } from "react-redux";

export const useLocation = () => {
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const [isCheckingPermissions, setIsCheckingPermissions] = useState(false);
  const [isLocationLoading, setIsLocationLoading] = useState(true);
  const [isLocationTrackingActive, setIsLocationTrackingActive] = useState(false);
  const foregroundRequestInProgress = useRef(false);

  const {
    locationServicesEnabled,
    foregroundPermissionGranted,
    backgroundPermissionGranted,
    hasAskedForeground,
    hasAskedBackground,
    currentLocation,
  } = useSelector((state: RootState) => state.location);

  // Initialize the robust location manager
  useEffect(() => {
    const initializeLocationManager = async () => {
      try {
        // The manager initializes itself, we just need to check its status
        const status = robustLocationManager.getStatus();
        setIsLocationTrackingActive(status.isActive);
        
        // Load any cached location data
        const lastLocation = robustLocationManager.getLastLocation();
        if (lastLocation) {
          const currentLocation = {
            latitude: lastLocation.latitude,
            longitude: lastLocation.longitude,
            address: lastLocation.address,
            city: lastLocation.city || null
          };
          dispatch(setCurrentLocation({ currentLocation }));
          
          if (lastLocation.city) {
            dispatch(setPickupCity({ pickupCity: lastLocation.city }));
          }
        }
      } catch (error) {
        Logger.error('Error initializing location manager:', error);
      }
    };

    initializeLocationManager();

    // Cleanup on unmount
    return () => {
      // The manager handles its own cleanup
    };
  }, [dispatch]);

  const showLocationSettingsAlert = useCallback(() => {
    return new Promise((resolve) => {
      Alert.alert(
        "Location Permission Required",
        "Location permission was previously denied. Please enable it in your device settings to use this feature.",
        [
          {
            text: "Cancel",
            style: "cancel",
            onPress: () => resolve(false),
          },
          {
            text: "Open Settings",
            onPress: async () => {
              try {
                await Linking.openSettings();
                resolve(true);
              } catch (error) {
                Logger.error("Error opening settings:", error);
                resolve(false);
              }
            },
          },
        ],
        { cancelable: false }
      );
    });
  }, []);

  const showLocationServicesAlert = useCallback(() => {
    return new Promise((resolve) => {
      if (Platform.OS === "android") {
        Alert.alert(
          "Location Access Required",
          "This app needs access to location services. Please enable location to continue.",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => resolve(false),
            },
            {
              text: "Enable Location",
              onPress: async () => {
                try {
                  await IntentLauncher.startActivityAsync(
                    IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS
                  );
                  resolve(true);
                } catch (error) {
                  Logger.error("Error opening settings:", error);
                  resolve(false);
                }
              },
            },
          ],
          { cancelable: false }
        );
      } else {
        Alert.alert(
          "Location Access Required",
          "This app needs access to location services. Please enable location in Settings to continue.",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => resolve(false),
            },
            {
              text: "Open Settings",
              onPress: async () => {
                try {
                  await Linking.openSettings();
                  resolve(true);
                } catch (error) {
                  Logger.error("Error opening settings:", error);
                  resolve(false);
                }
              },
            },
          ],
          { cancelable: false }
        );
      }
    });
  }, []);

  const checkLocationServices = useCallback(async () => {
    try {
      const isEnabled = await Location.hasServicesEnabledAsync();
      dispatch(setLocationServices({ isEnabled }));
      return isEnabled;
    } catch (error) {
      Logger.error("Error checking location services:", error);
      return false;
    }
  }, [dispatch]);

  const requestLocationServices = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        await Location.enableNetworkProviderAsync();
      }
      const isEnabled = await checkLocationServices();
      if (!isEnabled) {
        const userResponded = await showLocationServicesAlert();
        if (userResponded) {
          // Wait briefly for the user to toggle location services
          await new Promise((resolve) => setTimeout(resolve, 1000));
          return await checkLocationServices();
        }
        return false;
      }
      return true;
    } catch (error) {
      Logger.error("Error requesting location services:", error);
      return false;
    }
  }, [checkLocationServices, showLocationServicesAlert]);

  const checkPermissionStatus = useCallback(async () => {
    try {
      const { status: foregroundStatus, canAskAgain } =
        await Location.getForegroundPermissionsAsync();
      return {
        status: foregroundStatus,
        isPermanentlyDenied: foregroundStatus === "denied" && !canAskAgain,
      };
    } catch (error) {
      Logger.error("Error checking permission status:", error);
      return { status: "denied", isPermanentlyDenied: false };
    }
  }, []);

  const getCurrentLocation = useCallback(async () => {
    try {
      setIsLocationLoading(true);

      const location = await getDeviceLocation(false);
      const currentLocation = {
        latitude: location.latitude,
        longitude: location.longitude,
        address: location.address,
        city: location.city || null,
      };
      dispatch(setPickupCity({ pickupCity: location.city || "" }));
      dispatch(setCurrentLocation({ currentLocation }));
      return currentLocation;
    } catch (error) {
      Logger.error('Location fetch error:', error);
      throw error;
    } finally {
      setIsLocationLoading(false);
    }
  }, [dispatch]);

  // Start the robust location tracking
  const startLocationTracking = useCallback(async (): Promise<boolean> => {
    if (LASO_SIMULATION_MODE) return false;

    try {
      const started = await robustLocationManager.startLocationTracking({
        updateInterval: 30000, // 30 seconds
        accuracy: Location.Accuracy.High,
        enablePeriodicUpdates: true,
        maxCacheAge: 300000, // 5 minutes
      });

      setIsLocationTrackingActive(started);
      return started;
    } catch (error) {
      Logger.error("Error starting location tracking:", error);
      setIsLocationTrackingActive(false);
      return false;
    }
  }, []);

  // Stop the robust location tracking
  const stopLocationTracking = useCallback(async (): Promise<boolean> => {
    try {
      await robustLocationManager.stopLocationTracking();
      setIsLocationTrackingActive(false);
      return true;
    } catch (error) {
      Logger.error("Error stopping location tracking:", error);
      return false;
    }
  }, []);

  const requestForegroundPermission = useCallback(
    async (forceAsk = false) => {
      if (foregroundRequestInProgress.current) return false;
      foregroundRequestInProgress.current = true;
      try {
        const { status, isPermanentlyDenied } = await checkPermissionStatus();
        if (status === "granted") {
          dispatch(setForegroundPermission({ granted: true }));
          let servicesEnabled = await checkLocationServices();
          if (!servicesEnabled) {
            servicesEnabled = await requestLocationServices();
          }
          if (servicesEnabled) {
            try {
              await getCurrentLocation();
            } catch (error) {
              Logger.error("Unable to fetch current location:", error);
            }
            await startLocationTracking();
          } else {
            showToast("warn", "Turn on location services to use your current location.");
          }
          return servicesEnabled;
        }

        if (isPermanentlyDenied) {
          dispatch(setForegroundPermission({ granted: false }));
          if (forceAsk) {
            await showLocationSettingsAlert();
          } else {
            showToast("warn", "Enable location access in device settings to use your current location.");
          }
          return false;
        }

        const { status: newStatus } = await Location.requestForegroundPermissionsAsync();
        const granted = newStatus === "granted";
        dispatch(setForegroundPermission({ granted }));
        if (granted) {
          const servicesEnabled = await checkLocationServices();
          if (!servicesEnabled && !(await requestLocationServices())) {
            showToast("warn", "Turn on location services to use your current location.");
            return false;
          }
          try {
            await getCurrentLocation();
          } catch (error) {
            Logger.error("Unable to fetch current location:", error);
          }
          await startLocationTracking();
          return true;
        }
        showToast("warn", "Location permission was not granted. You can select a location manually.");
        return false;
      } catch (error) {
        Logger.error("Error requesting foreground permission:", error);
        return false;
      } finally {
        foregroundRequestInProgress.current = false;
      }
    },
    [
      dispatch,
      requestLocationServices,
      showToast,
      checkPermissionStatus,
      checkLocationServices,
      requestLocationServices,
      showLocationSettingsAlert,
      startLocationTracking,
      getCurrentLocation,
    ]
  );

  const requestBackgroundPermission = useCallback(
    async (forceAsk = false) => {
      if (hasAskedBackground && !forceAsk) {
        return backgroundPermissionGranted;
      }

      try {
        const { status } = await Location.requestBackgroundPermissionsAsync();
        const granted = status === "granted";
        dispatch(setBackgroundPermission({ granted }));
        return granted;
      } catch (error) {
        Logger.error("Error requesting background permission:", error);
        return false;
      }
    },
    [dispatch, hasAskedBackground, backgroundPermissionGranted]
  );

  const initializeLocationServices = useCallback(async () => {
    if (isCheckingPermissions) return;
    setIsCheckingPermissions(true);
    try {
      // Check location services first
      const servicesEnabled = await checkLocationServices();
      if (!servicesEnabled) {
        const userEnabled = await showLocationServicesAlert();
        if (!userEnabled) {
          showToast("error", "Location services required");
          return false;
        }
      }

      // 2. Request foreground permission
      const foregroundGranted = await requestForegroundPermission();
      if (!foregroundGranted) {
        showToast("error", "Location permission required");
        return false;
      }

      // 3. If foreground granted, get location
      if (foregroundGranted) {
        await getCurrentLocation(); // Wait for location fetch
      }

      return true;
    } catch (error) {
      Logger.error("Error initializing location services:", error);
      return false;
    } finally {
      setIsCheckingPermissions(false);
    }
  }, [
    isCheckingPermissions,
    checkLocationServices,
    requestForegroundPermission,
    getCurrentLocation,
    showToast,
  ]);

  // Get location manager status
  const getLocationManagerStatus = useCallback(() => {
    return robustLocationManager.getStatus();
  }, []);

  return {
    locationServicesEnabled,
    foregroundPermissionGranted,
    backgroundPermissionGranted,
    hasAskedForeground,
    hasAskedBackground,
    currentLocation,
    isCheckingPermissions,
    isLocationLoading,
    isLocationTrackingActive,
    initializeLocationServices,
    requestLocationServices,
    requestForegroundPermission,
    requestBackgroundPermission,
    getCurrentLocation,
    startLocationTracking,
    stopLocationTracking,
    getLocationManagerStatus,
    robustLocationManager, // Expose the manager for direct access if needed
  };
};
