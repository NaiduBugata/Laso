import { Logger } from '@/utilities/utilityFunctions';
import { setDestinationLocationSelectionType, setDropLocation, setPickupLocation, setSourceLocationSelectionType } from "@/redux/slice/locationSlice";
import React, { useEffect, useRef } from "react";
import { AppState, AppStateStatus } from "react-native";
import { useDispatch } from "react-redux";
import { useLocation } from "@/hooks/useLocation";
import * as Location from "expo-location";

const AppStateHandler = () => {
  const dispatch = useDispatch();
  const appState = useRef(AppState.currentState);
  const { getCurrentLocation } = useLocation();

  useEffect(() => {
    const handleAppStateChange = async (nextAppState: AppStateStatus) => {
      // Handle app coming to foreground
      if (appState.current.match(/inactive|background/) && nextAppState === "active") {
        Logger.log("App has come to the foreground!");
        
        // Refresh location when app comes to foreground
        try {
          const permission = await Location.getForegroundPermissionsAsync();
          const servicesEnabled = await Location.hasServicesEnabledAsync();
          if (permission.granted && servicesEnabled) {
            await getCurrentLocation();
          }
        } catch (error) {
          Logger.error("Error updating location on foreground:", error);
        }
      }
      
      // Handle app going to background
      if (nextAppState === "background" || nextAppState === "inactive") {
        dispatch(setSourceLocationSelectionType({type:null}));
        dispatch(setPickupLocation({pickupLocation:null}));
        dispatch(setDropLocation({dropLocation:null}));
        dispatch(setDestinationLocationSelectionType({type:null}));
      }
      
      appState.current = nextAppState;
    };

    // Add AppState listener
    const subscription = AppState.addEventListener("change", handleAppStateChange);

    return () => {
      // Clean up listener
      subscription.remove();
    };
  }, [dispatch, getCurrentLocation]);

  return null; // No UI component required
};

export default AppStateHandler;
