import Button from "@/components/Button";
import ErrorBoundary from "@/components/ErrorBoundary";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { IMAGES } from "@/assets/images";
import mmkvStorage from "@/config/storage/mmkvStorage";
import { Colors } from "@/constants";
import { useAppTheme } from "@/hooks/useAppTheme";
import {
  setCurrentLocation,
  setForegroundPermission,
  setLocationServices,
  syncForegroundPermission,
} from "@/redux/slice/locationSlice";
import { setOnboardingStep } from "@/redux/slice/onboardingSlice";
import { RootState } from "@/redux/store";
import { ScreenRouteNames } from "@/routes";
import { useLocalization } from "@/utilities/LocalizationContext";
import { Logger } from "@/utilities/utilityFunctions";
import { normalizeWidth } from "@/utils/scalingUtils";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Image } from "expo-image";
import * as IntentLauncher from "expo-intent-launcher";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";

type NativePermissionState = "granted" | "pending" | "denied" | "permanently_denied" | "unavailable";

interface PermissionEntry {
  state: NativePermissionState;
  canAskAgain: boolean;
}

interface PermissionSnapshot {
  location: PermissionEntry;
  notifications: PermissionEntry;
  backgroundLocation: PermissionEntry;
  activityRecognition: PermissionEntry;
  locationServicesEnabled: boolean;
}

const ACTIVITY_RECOGNITION_PERMISSION =
  (PermissionsAndroid.PERMISSIONS as Record<string, string>).ACTIVITY_RECOGNITION ||
  "android.permission.ACTIVITY_RECOGNITION";

const ACTIVITY_PERM_STORAGE_KEY = "laso.permission.activity_recognition.status";

const initialPermissions: PermissionSnapshot = {
  location: { state: "pending", canAskAgain: true },
  notifications: { state: "pending", canAskAgain: true },
  backgroundLocation: { state: "pending", canAskAgain: true },
  activityRecognition: { state: "pending", canAskAgain: true },
  locationServicesEnabled: true,
};

function mapExpoPermission(
  result: { status?: string; granted?: boolean; canAskAgain?: boolean } | null | undefined,
): PermissionEntry {
  if (!result) return { state: "unavailable", canAskAgain: false };
  if (result.granted || result.status === "granted") {
    return { state: "granted", canAskAgain: true };
  }
  const canAsk = result.canAskAgain !== false;
  if (result.status === "denied") {
    return {
      state: canAsk ? "denied" : "permanently_denied",
      canAskAgain: canAsk,
    };
  }
  return { state: "pending", canAskAgain: canAsk };
}

interface PermissionCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  title: string;
  requiredLabel?: string;
  description: string;
  entry: PermissionEntry;
  locationServicesOff?: boolean;
  busy: boolean;
  statusLabels: {
    granted: string;
    pending: string;
    denied: string;
    settings: string;
    unavailable: string;
    gpsOff: string;
  };
  colors: typeof Colors.light;
  onPress: () => void;
}

const PermissionCard = ({
  icon,
  iconColor,
  title,
  requiredLabel,
  description,
  entry,
  locationServicesOff,
  busy,
  statusLabels,
  colors,
  onPress,
}: PermissionCardProps) => {
  const isGranted = entry.state === "granted" && !locationServicesOff;
  const isUnavailable = entry.state === "unavailable";

  const statusText = isGranted
    ? statusLabels.granted
    : locationServicesOff
      ? statusLabels.gpsOff
      : entry.state === "permanently_denied"
        ? statusLabels.settings
        : entry.state === "denied"
          ? statusLabels.denied
          : entry.state === "unavailable"
            ? statusLabels.unavailable
            : statusLabels.pending;

  const badgeColors = isGranted
    ? { bg: colors.tokens.action.primary, fg: colors.tokens.action.onPrimary }
    : entry.state === "denied" || entry.state === "permanently_denied" || locationServicesOff
      ? {
          bg: colors.tokens.semantic.warning.background,
          fg: colors.tokens.semantic.warning.foreground,
        }
      : {
          bg: colors.tokens.background.subtle,
          fg: colors.tokens.text.secondary,
        };

  return (
    <TouchableOpacity
      style={[
        styles.permissionCard,
        {
          backgroundColor: colors.tokens.background.surface,
          borderColor: colors.tokens.border.subtle,
        },
      ]}
      onPress={onPress}
      disabled={busy || isUnavailable}
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy || isUnavailable, checked: isGranted }}
      accessibilityLabel={`${title}${requiredLabel ? `, ${requiredLabel}` : ""}: ${statusText}`}
    >
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.tokens.background.subtle },
        ]}
      >
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>

      <View style={styles.permissionBody}>
        <View style={styles.titleRow}>
          <ThemedText
            style={[styles.permissionTitle, { color: colors.tokens.text.primary }]}
            fontWeight="semibold"
          >
            {title}
          </ThemedText>
          {requiredLabel ? (
            <View
              style={[
                styles.requiredPill,
                { backgroundColor: colors.tokens.semantic.information.background },
              ]}
            >
              <ThemedText
                style={[
                  styles.requiredText,
                  { color: colors.tokens.semantic.information.foreground },
                ]}
                fontWeight="semibold"
              >
                {requiredLabel}
              </ThemedText>
            </View>
          ) : null}
        </View>

        <ThemedText
          style={[styles.permissionDescription, { color: colors.tokens.text.secondary }]}
        >
          {description}
        </ThemedText>

        {!isGranted ? (
          <ThemedText style={[styles.statusHint, { color: badgeColors.fg }]} fontWeight="medium">
            {statusText}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.statusSlot}>
        {isGranted ? (
          <View
            style={[
              styles.grantedCircle,
              { backgroundColor: colors.tokens.action.primary },
            ]}
          >
            <Ionicons
              name="checkmark"
              size={16}
              color={colors.tokens.action.onPrimary}
            />
          </View>
        ) : (
          <View
            style={[
              styles.pendingCircle,
              {
                borderColor:
                  entry.state === "denied" || entry.state === "permanently_denied" || locationServicesOff
                    ? badgeColors.fg
                    : colors.tokens.border.control,
                backgroundColor: colors.tokens.background.subtle,
              },
            ]}
          >
            <Ionicons
              name={
                entry.state === "permanently_denied" || locationServicesOff
                  ? "settings-outline"
                  : entry.state === "unavailable"
                    ? "remove-outline"
                    : "chevron-forward"
              }
              size={15}
              color={badgeColors.fg}
            />
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const PermissionsScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const dispatch = useDispatch();
  const { translations } = useLocalization();
  const { mode: colorScheme, colors } = useAppTheme();
  const { token, demoMode } = useSelector((state: RootState) => state.auth);
  const onboardingStep = useSelector((state: RootState) => state.onboarding.step);

  const [permissions, setPermissions] = useState<PermissionSnapshot>(initialPermissions);
  const [isRefreshing, setIsRefreshing] = useState(true);
  const [requesting, setRequesting] = useState<
    "location" | "notifications" | "backgroundLocation" | "activityRecognition" | null
  >(null);

  const requestInProgress = useRef(false);
  const refreshInProgress = useRef(false);
  const continueInProgress = useRef(false);

  const readActivityPermissionState = useCallback(async (): Promise<PermissionEntry> => {
    if (Platform.OS !== "android" || Number(Platform.Version) < 29) {
      return { state: "unavailable", canAskAgain: false };
    }
    try {
      const granted = await PermissionsAndroid.check(ACTIVITY_RECOGNITION_PERMISSION as any);
      if (granted) {
        await mmkvStorage.setItem(ACTIVITY_PERM_STORAGE_KEY, "granted");
        return { state: "granted", canAskAgain: true };
      }
      const saved = await mmkvStorage.getItem(ACTIVITY_PERM_STORAGE_KEY);
      if (saved === "never_ask_again") {
        return { state: "permanently_denied", canAskAgain: false };
      }
      if (saved === "denied") {
        return { state: "denied", canAskAgain: true };
      }
      return { state: "pending", canAskAgain: true };
    } catch (error) {
      Logger.error("Unable to check activity recognition permission:", error);
      return { state: "unavailable", canAskAgain: false };
    }
  }, []);

  const refreshPermissions = useCallback(async () => {
    if (refreshInProgress.current) return;
    refreshInProgress.current = true;
    setIsRefreshing(true);
    try {
      const [foregroundLoc, notifications, servicesEnabled, backgroundLocRes, activityEntry] =
        await Promise.all([
          Location.getForegroundPermissionsAsync().catch(() => null),
          Notifications.getPermissionsAsync().catch(() => null),
          Location.hasServicesEnabledAsync().catch(() => false),
          Location.getBackgroundPermissionsAsync().catch(() => null),
          readActivityPermissionState(),
        ]);

      const locationEntry = mapExpoPermission(foregroundLoc);
      const notificationsEntry = mapExpoPermission(notifications);
      const backgroundEntry = mapExpoPermission(backgroundLocRes);

      setPermissions({
        location: locationEntry,
        notifications: notificationsEntry,
        backgroundLocation: backgroundEntry,
        activityRecognition: activityEntry,
        locationServicesEnabled: Boolean(servicesEnabled),
      });

      const fgGranted = locationEntry.state === "granted";
      dispatch(syncForegroundPermission({ granted: fgGranted }));
      dispatch(setLocationServices({ isEnabled: Boolean(servicesEnabled) }));
    } catch (error) {
      Logger.error("Unable to refresh app permissions:", error);
    } finally {
      refreshInProgress.current = false;
      setIsRefreshing(false);
    }
  }, [dispatch, readActivityPermissionState]);

  useEffect(() => {
    void refreshPermissions();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshPermissions();
      }
    });
    return () => subscription.remove();
  }, [refreshPermissions]);

  const openAppSettings = useCallback(async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      Logger.error("Unable to open app settings:", error);
    }
  }, []);

  const openLocationSettings = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        await IntentLauncher.startActivityAsync(
          IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS,
        );
      } else {
        await Linking.openSettings();
      }
    } catch (error) {
      Logger.error("Unable to open location settings:", error);
    }
  }, []);

  const acquireCurrentLocation = useCallback(async () => {
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      dispatch(
        setCurrentLocation({
          currentLocation: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            address: "Current location",
            city: null,
          },
        }),
      );
    } catch (error) {
      Logger.error("Unable to fetch current position after permission grant:", error);
    }
  }, [dispatch]);

  const requestForegroundLocationInternal = useCallback(async (): Promise<boolean> => {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) {
      const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
      if (!servicesEnabled) {
        if (Platform.OS === "android") {
          try {
            await Location.enableNetworkProviderAsync();
          } catch {}
        }
        const servicesAfter = await Location.hasServicesEnabledAsync().catch(() => false);
        if (!servicesAfter) {
          await openLocationSettings();
        }
      }
      return true;
    }

    if (current.status === "denied" && !current.canAskAgain) {
      await openAppSettings();
      return false;
    }

    const result = await Location.requestForegroundPermissionsAsync();
    dispatch(setForegroundPermission({ granted: result.granted }));
    if (result.granted) {
      const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
      if (!servicesEnabled && Platform.OS === "android") {
        try {
          await Location.enableNetworkProviderAsync();
        } catch {}
      }
      const servicesNow = await Location.hasServicesEnabledAsync().catch(() => false);
      if (servicesNow) {
        await acquireCurrentLocation();
      } else {
        await openLocationSettings();
      }
    }
    return Boolean(result.granted);
  }, [acquireCurrentLocation, dispatch, openAppSettings, openLocationSettings]);

  const handleLocationPress = async () => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setRequesting("location");
    try {
      await requestForegroundLocationInternal();
      await refreshPermissions();
    } catch (error) {
      Logger.error("Unable to handle location permission:", error);
    } finally {
      requestInProgress.current = false;
      setRequesting(null);
    }
  };

  const handleNotificationsPress = async () => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setRequesting("notifications");
    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.granted) {
        await refreshPermissions();
        return;
      }
      if (current.status === "denied" && !current.canAskAgain) {
        await openAppSettings();
        return;
      }
      await Notifications.requestPermissionsAsync();
      await refreshPermissions();
    } catch (error) {
      Logger.error("Unable to handle notification permission:", error);
    } finally {
      requestInProgress.current = false;
      setRequesting(null);
    }
  };

  const handleBackgroundLocationPress = async () => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setRequesting("backgroundLocation");
    try {
      // Sequential enforcement: foreground location MUST be granted before background location
      const fgGranted = await requestForegroundLocationInternal();
      await refreshPermissions();
      if (!fgGranted) {
        return;
      }

      const currentBg = await Location.getBackgroundPermissionsAsync().catch(() => null);
      if (!currentBg) {
        setPermissions((prev) => ({
          ...prev,
          backgroundLocation: { state: "unavailable", canAskAgain: false },
        }));
        return;
      }
      if (currentBg.granted) {
        await refreshPermissions();
        return;
      }
      if (currentBg.status === "denied" && !currentBg.canAskAgain) {
        await openAppSettings();
        return;
      }

      const requestedBg = await Location.requestBackgroundPermissionsAsync().catch(() => null);
      if (!requestedBg) {
        await openAppSettings();
        return;
      }

      // On Android 11+ (API 30+), manual selection ("Allow all the time") in App Settings is often required
      if (!requestedBg.granted && Platform.OS === "android" && Number(Platform.Version) >= 30) {
        await openAppSettings();
      }
      await refreshPermissions();
    } catch (error) {
      Logger.error("Unable to handle background location permission:", error);
    } finally {
      requestInProgress.current = false;
      setRequesting(null);
    }
  };

  const handleActivityRecognitionPress = async () => {
    if (requestInProgress.current) return;
    if (Platform.OS !== "android" || Number(Platform.Version) < 29) {
      return;
    }
    requestInProgress.current = true;
    setRequesting("activityRecognition");
    try {
      const alreadyGranted = await PermissionsAndroid.check(ACTIVITY_RECOGNITION_PERMISSION as any);
      if (alreadyGranted) {
        await mmkvStorage.setItem(ACTIVITY_PERM_STORAGE_KEY, "granted");
        await refreshPermissions();
        return;
      }

      const saved = await mmkvStorage.getItem(ACTIVITY_PERM_STORAGE_KEY);
      if (saved === "never_ask_again") {
        await openAppSettings();
        return;
      }

      const outcome = await PermissionsAndroid.request(ACTIVITY_RECOGNITION_PERMISSION as any);
      if (outcome === PermissionsAndroid.RESULTS.GRANTED) {
        await mmkvStorage.setItem(ACTIVITY_PERM_STORAGE_KEY, "granted");
      } else if (outcome === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        await mmkvStorage.setItem(ACTIVITY_PERM_STORAGE_KEY, "never_ask_again");
      } else {
        await mmkvStorage.setItem(ACTIVITY_PERM_STORAGE_KEY, "denied");
      }
      await refreshPermissions();
    } catch (error) {
      Logger.error("Unable to handle activity recognition permission:", error);
      setPermissions((prev) => ({
        ...prev,
        activityRecognition: { state: "unavailable", canAskAgain: false },
      }));
    } finally {
      requestInProgress.current = false;
      setRequesting(null);
    }
  };

  const handleContinue = () => {
    if (continueInProgress.current) return;
    continueInProgress.current = true;
    const isOnboardingContext =
      !token && !demoMode && onboardingStep !== "complete" && route.params?.fromSettings !== true;

    if (isOnboardingContext) {
      dispatch(setOnboardingStep("language"));
      navigation.navigate(ScreenRouteNames.ONBOARDING_LANGUAGE_SCREEN, {
        isOnboarding: true,
      });
      continueInProgress.current = false;
      return;
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(
        token || demoMode ? ScreenRouteNames.MAIN_APP : ScreenRouteNames.LOGIN_REGISTER,
      );
    }
    continueInProgress.current = false;
  };

  const statusLabels = {
    granted: translations.permissionGranted || "Granted",
    pending: translations.pendingStatus || "Pending — Tap to allow",
    denied: translations.deniedStatus || "Denied — Tap to retry",
    settings: translations.deniedSettingsStatus || "Denied — Open Settings",
    unavailable: translations.unavailableStatus || "Unavailable on this device",
    gpsOff: translations.locationServicesOff || "Turn on device location (GPS)",
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper scrollEnabled={false} backgroundColor={colors.tokens.background.canvas}>
        <ThemedView
          style={[styles.container, { backgroundColor: colors.tokens.background.canvas }]}
        >
          <StatusBar
            backgroundColor={colors.tokens.background.canvas}
            barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          />

          <View style={styles.header}>
            <View
              style={[
                styles.logoPill,
                {
                  backgroundColor:
                    colorScheme === "dark" ? "#FFFFFF" : colors.tokens.background.surface,
                  borderColor: colors.tokens.border.subtle,
                },
              ]}
            >
              <Image
                source={IMAGES.LOGO_HORIZONTAL}
                style={styles.logo}
                contentFit="contain"
                accessibilityLabel="LaSO"
              />
            </View>

            <TouchableOpacity
              onPress={() => void refreshPermissions()}
              disabled={isRefreshing || requesting !== null}
              style={styles.refreshButton}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Refresh permission status"
            >
              {isRefreshing ? (
                <ActivityIndicator size="small" color={colors.tokens.text.primary} />
              ) : (
                <Ionicons name="refresh" size={22} color={colors.tokens.text.primary} />
              )}
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <ThemedText
              style={[styles.heading, { color: colors.tokens.text.primary }]}
              fontWeight="bold"
            >
              {translations.appPermissions || "App permissions"}
            </ThemedText>

            <ThemedText
              style={[styles.intro, { color: colors.tokens.text.secondary }]}
            >
              {translations.permissionsIntro ||
                "To give you a smooth ride, we need a few permissions. Tap each one to review it."}
            </ThemedText>

            <PermissionCard
              icon="location-outline"
              iconColor={colors.tokens.semantic.error.foreground}
              title={translations.locationPermissionTitle || "Location"}
              requiredLabel={translations.requiredLabel || "Required"}
              description={
                translations.locationPermissionDescription ||
                "Access to your location is needed to find nearby drivers and services."
              }
              entry={permissions.location}
              locationServicesOff={
                permissions.location.state === "granted" && !permissions.locationServicesEnabled
              }
              busy={requesting !== null}
              statusLabels={statusLabels}
              colors={colors}
              onPress={() => void handleLocationPress()}
            />

            <PermissionCard
              icon="notifications-outline"
              iconColor={colors.tokens.semantic.warning.foreground}
              title={translations.notificationPermission || "Notifications"}
              requiredLabel={translations.requiredLabel || "Required"}
              description={
                translations.notificationPermissionDescription ||
                "Allow notifications to receive important updates about your rides and account."
              }
              entry={permissions.notifications}
              busy={requesting !== null}
              statusLabels={statusLabels}
              colors={colors}
              onPress={() => void handleNotificationsPress()}
            />

            <PermissionCard
              icon="navigate-outline"
              iconColor={colors.tokens.semantic.information.foreground}
              title={translations.backgroundLocationTitle || "Background location"}
              description={
                translations.backgroundLocationDescription ||
                "Allow location access in the background to track your ride when the app is not open."
              }
              entry={permissions.backgroundLocation}
              busy={requesting !== null}
              statusLabels={statusLabels}
              colors={colors}
              onPress={() => void handleBackgroundLocationPress()}
            />

            <PermissionCard
              icon="pulse-outline"
              iconColor={colors.tokens.action.primary}
              title={translations.activityRecognition || "Activity recognition"}
              description={
                translations.activityRecognitionDescription ||
                "Needed to detect motion activity to provide better location updates."
              }
              entry={permissions.activityRecognition}
              busy={requesting !== null}
              statusLabels={statusLabels}
              colors={colors}
              onPress={() => void handleActivityRecognitionPress()}
            />
          </ScrollView>

          <View
            style={[
              styles.footer,
              { backgroundColor: colors.tokens.background.canvas },
            ]}
          >
            <ThemedText
              style={[styles.settingsNote, { color: colors.tokens.text.secondary }]}
            >
              {translations.permissionsSettingsNote ||
                "You can change these anytime in settings."}
            </ThemedText>

            <Button
              onPress={handleContinue}
              disabled={requesting !== null}
              loading={requesting !== null}
            >
              {translations.continue || "Continue"}
            </Button>
          </View>
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  logoPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  logo: {
    width: normalizeWidth(88),
    height: 30,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 10,
  },
  heading: {
    fontSize: 25,
    lineHeight: 32,
    marginBottom: 8,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  permissionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  permissionBody: {
    flex: 1,
    paddingRight: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  permissionTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  requiredPill: {
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 12,
  },
  requiredText: {
    fontSize: 12,
    lineHeight: 16,
  },
  permissionDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
  statusHint: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  statusSlot: {
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  grantedCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  pendingCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  settingsNote: {
    fontSize: 13.5,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 10,
  },
});

export default PermissionsScreen;
