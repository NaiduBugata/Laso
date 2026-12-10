import { Logger } from "@/utilities/utilityFunctions";
import { setLocationServices, syncForegroundPermission } from "@/redux/slice/locationSlice";
import React, { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { useDispatch } from "react-redux";

interface PermissionsWrapperProps {
  children: React.ReactNode;
}

const PermissionsWrapper: React.FC<PermissionsWrapperProps> = ({ children }) => {
  const dispatch = useDispatch();
  const checking = useRef(false);

  const refreshLocationStatus = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const [permission, servicesEnabled] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.hasServicesEnabledAsync(),
      ]);
      dispatch(syncForegroundPermission({ granted: permission.granted }));
      dispatch(setLocationServices({ isEnabled: servicesEnabled }));
    } catch (error) {
      Logger.error("Unable to refresh location permission status:", error);
    } finally {
      checking.current = false;
    }
  }, [dispatch]);

  useEffect(() => {
    void refreshLocationStatus();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshLocationStatus();
    });
    return () => subscription.remove();
  }, [refreshLocationStatus]);

  return <>{children}</>;
};

export default PermissionsWrapper;
