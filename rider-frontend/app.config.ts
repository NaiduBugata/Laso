// app.config.ts
import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleMapsAndroidKey =
    process.env.EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY || "";
  const googleMapsIosKey =
    process.env.EXPO_PUBLIC_LASO_GOOGLE_MAPS_IOS_KEY || "";
  const realMapsEnabled =
    process.env.EXPO_PUBLIC_LASO_ENABLE_REAL_MAPS !== "false";
  const mapRoutingProxyUrl =
    process.env.EXPO_PUBLIC_LASO_MAP_ROUTING_PROXY_URL || "";
  let isSecureMapRoutingProxy = false;
  try {
    const routingProxy = new URL(mapRoutingProxyUrl);
    isSecureMapRoutingProxy =
      routingProxy.protocol === "https:" &&
      !routingProxy.username &&
      !routingProxy.password &&
      !routingProxy.search &&
      !routingProxy.hash;
  } catch {
    isSecureMapRoutingProxy = false;
  }
  const realRoutingEnabled =
    process.env.EXPO_PUBLIC_LASO_ENABLE_REAL_ROUTING === "true" &&
    isSecureMapRoutingProxy;

  const baseConfig: ExpoConfig = {
    name: "LASO",
    slug: "laso-consumer",
    version: "15.0.0",
    scheme: "laso",
    orientation: "portrait",
    icon: "./assets/icons/ios-light.png",
    userInterfaceStyle: "light",
    ios: {
      supportsTablet: true,
      config: {
        googleMapsApiKey: googleMapsIosKey,
      },
      infoPlist: {
        NSLocationWhenInUseUsageDescription: "LASO uses your location to simulate pickup and destination selection.",
        NSLocationAlwaysAndWhenInUseUsageDescription: "LASO uses your location to simulate pickup and destination selection."
      },
      bundleIdentifier: "com.laso.consumer",
      icon: {
        dark: "./assets/icons/ios-dark.png",
        light: "./assets/icons/ios-light.png",
        tinted: "./assets/icons/ios-tinted.png"
      }
    },
    android: {
      versionCode: 15,
      package: "com.laso.consumer",
      config: {
        googleMaps: {
          apiKey: googleMapsAndroidKey,
        },
      },
      runtimeVersion: "15.0.0",
      softwareKeyboardLayoutMode: "pan",
      // edgeToEdgeEnabled: true,
      permissions: [
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_BACKGROUND_LOCATION",
        "android.permission.ACTIVITY_RECOGNITION",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.CAMERA",
        "android.permission.INTERNET",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.VIBRATE",
        "android.permission.WAKE_LOCK",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.READ_CONTACTS",
      ],
      blockedPermissions: [
        "android.permission.ACCESS_WIFI_STATE",
        "android.permission.CHANGE_WIFI_STATE",
        "android.permission.DISABLE_KEYGUARD",
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.RECORD_AUDIO",
        "android.permission.SCHEDULE_EXACT_ALARM",
        "android.permission.WRITE_CONTACTS",
        "android.permission.WRITE_EXTERNAL_STORAGE",
      ],
      adaptiveIcon: {
        foregroundImage: "./assets/icons/adaptive-icon.png",
        monochromeImage: "./assets/icons/adaptive-icon.png",
        backgroundColor: "#FFFFFF"
      }
    },
    plugins: [
      [
        "expo-splash-screen",
        {
          "backgroundColor": "#FFFFFF",
          "image": "./assets/icons/splash-icon-light.png",
          "imageWidth": 280,
          "resizeMode": "contain",
          "dark": {
            "image": "./assets/icons/splash-icon-light.png",
            "backgroundColor": "#FFFFFF"
          },
        }
      ],
      [
        "expo-notifications",
        {
          "icon": "./assets/icons/adaptive-icon.png",
          "color": "#087A3E",
          "defaultChannel": "default",
          "enableBackgroundRemoteNotifications": false
        }
      ],
      ["expo-build-properties", {
        android: {
          enableProguardInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          compileSdkVersion: 35,
          targetSdkVersion: 35,
          minSdkVersion: 24,
          buildToolsVersion: "35.0.0",
          gradleProperties: {
            "org.gradle.jvmargs": "-Xmx4g -XX:MaxMetaspaceSize=512m -XX:+HeapDumpOnOutOfMemoryError"
          },
          kotlinVersion: "1.9.25"
        },
        ios: {
          deploymentTarget: "15.1"
        }
      }],
      "expo-font",
      [
        "expo-location",
        {
          locationWhenInUsePermission: "Access to your location is needed to find nearby drivers and services.",
          locationAlwaysAndWhenInUsePermission: "Allow location access in the background to track your ride when the app is not open.",
          locationAlwaysPermission: "Allow location access in the background to track your ride when the app is not open.",
          isAndroidBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: false,
          isIosBackgroundLocationEnabled: true
        }
      ],
      [
        "expo-contacts",
        {
          contactsPermission: "Allow LASO to access contacts when you choose an emergency contact."
        }
      ],
      [
        "expo-image-picker",
        {
          cameraPermission: "Allow LASO to take a profile photo.",
          photosPermission: "Allow LASO to choose a profile photo.",
          microphonePermission: false
        }
      ],
    ],
    extra: {
      environment: process.env.EXPO_PUBLIC_ENVIRONMENT || (process.env.EXPO_PUBLIC_LASO_SIMULATION_MODE === "true" ? "laso-simulation" : "laso-backend"),
      simulationMode: process.env.EXPO_PUBLIC_LASO_SIMULATION_MODE === "true",
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || "http://10.0.2.2:3000/api/v1",
      socketUrl: process.env.EXPO_PUBLIC_SOCKET_URL || "http://10.0.2.2:3000",
      demoAuthEnabled: process.env.EXPO_PUBLIC_LASO_DEMO_AUTH === "true",
      realMapsEnabled,
      hasGoogleMapsAndroidKey: Boolean(googleMapsAndroidKey),
      hasGoogleMapsIosKey: Boolean(googleMapsIosKey),
      realRoutingEnabled,
      mapRoutingProxyUrl: realRoutingEnabled ? mapRoutingProxyUrl : "",
    },
    updates: {
      enabled: false,
    },
  };

  return baseConfig;
};