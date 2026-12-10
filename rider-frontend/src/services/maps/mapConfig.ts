import Constants from "expo-constants";
import { Platform } from "react-native";

const extra = Constants.expoConfig?.extra;

export const REAL_MAPS_ENABLED = extra?.realMapsEnabled !== false;
const hasGoogleMapsAndroidKey =
  extra?.hasGoogleMapsAndroidKey === true;
const hasGoogleMapsIosKey = extra?.hasGoogleMapsIosKey === true;
export const REAL_MAPS_CONFIGURED =
  REAL_MAPS_ENABLED &&
  (Platform.OS === "ios" ? hasGoogleMapsIosKey : hasGoogleMapsAndroidKey);
export const REAL_ROUTING_ENABLED = extra?.realRoutingEnabled === true;
export const SIMULATION_MODE = extra?.simulationMode === true;
