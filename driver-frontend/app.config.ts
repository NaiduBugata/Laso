import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "LaSO Driver",
  slug: "lasso-driver",
  version: "1.0.0",
  scheme: "lasso-driver",
  orientation: "portrait",
  icon: "./assets/icons/driver-icon.png",
  assetBundlePatterns: ["assets/**/*"],
  ios: {
    bundleIdentifier: "com.laso.driver",
    supportsTablet: true,
  },
  android: {
    package: "com.laso.driver",
    versionCode: 1,
    permissions: [
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.CAMERA",
      "android.permission.READ_MEDIA_IMAGES",
    ],
    config: {
      googleMaps: {
        apiKey: process.env.EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY || "",
      },
    },
    adaptiveIcon: {
      foregroundImage: "./assets/icons/driver-adaptive-icon.png",
      backgroundColor: "#FFFFFF",
    },
  },
  plugins: [
    "expo-font",
    "expo-asset",
    "expo-location",
    "expo-image-picker",
    "expo-secure-store",
    "expo-notifications",
    "./plugins/withReleaseSigning",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#FFFFFF",
        image: "./assets/icons/driver-splash-icon.png",
        imageWidth: 180,
        resizeMode: "contain",
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          compileSdkVersion: 35,
          targetSdkVersion: 35,
          minSdkVersion: 24,
          buildToolsVersion: "35.0.0",
          kotlinVersion: "2.0.21",
          enableProguardInReleaseBuilds: true,
        },
        ios: {
          deploymentTarget: "15.1",
        },
      },
    ],
  ],
  extra: {
    appRole: "driver",
    simulationMode: process.env.EXPO_PUBLIC_LASO_SIMULATION_MODE === "true",
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || "http://10.0.2.2:3000/api/v1",
    socketUrl: process.env.EXPO_PUBLIC_SOCKET_URL || "http://10.0.2.2:3000",
  },
  updates: {
    enabled: false,
  },
};

export default config;
