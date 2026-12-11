import React, { useCallback, useEffect, useState } from "react";
import { Alert, View, StyleSheet, TouchableOpacity, Image, Linking, Switch } from "react-native";
import { List } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Colors } from "@/constants";
import { useAppTheme } from "@/hooks/useAppTheme";
import { ScreenRouteNames } from "@/routes";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Button from "@/components/Button";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";
import { useLocalization } from "@/utilities/LocalizationContext";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { useSelector, useDispatch } from "react-redux";
import { RootState } from "@/redux/store";
import { resetAuthState, setUserData } from "@/redux/slice/authSlice";
import { getReq, postReq } from "@/config/apiService";
import { tokenVaultStorage } from "@/config/storage/tokenVault";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { SocketIntegration } from "@/src/services/socket/SocketIntegration";
import DeviceInfo from "react-native-device-info";
import { Logger } from "@/utilities/utilityFunctions";
import { IMAGES } from "@/assets/images";

interface ProfileOption {
  id: string;
  title: string;
  icon: string;
  route?: string;
  feature?: string;
  webUrl?: string;
  isThemeToggle?: boolean;
}

const MyAccountScreen = () => {
  const { colors, mode, setMode } = useAppTheme();
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const { translations } = useLocalization();
  const { userData } = useSelector((state: RootState) => state.auth);
  const { social_media } = useSelector((state: RootState) => state.appConfig);
  const [appVersion, setAppVersion] = useState("");
  const [simulation, setSimulation] = useState(LocalSimulationService.getSnapshot());
  const [backendRating, setBackendRating] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (LASO_SIMULATION_MODE) {
        setSimulation(LocalSimulationService.getSnapshot());
        return;
      }
      let active = true;
      void getReq({ url: "users/me" })
        .then((u) => {
          if (active && u) dispatch(setUserData(u));
        })
        .catch(() => {});
      void getReq({ url: "rides" })
        .then((res) => {
          if (!active) return;
          const items = Array.isArray(res?.items) ? res.items : [];
          const ratings = items
            .map((r: any) => Number(r.review?.rating ?? r.rating))
            .filter((val: number) => Number.isFinite(val) && val >= 1 && val <= 5);
          setBackendRating(
            ratings.length ? (ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length).toFixed(1) : null,
          );
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [dispatch]),
  );
  const rideRatings = simulation.rides
    .map((ride) => Number(ride.review?.rating))
    .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
  const averageRating = LASO_SIMULATION_MODE
    ? rideRatings.length
      ? (rideRatings.reduce((sum, rating) => sum + rating, 0) / rideRatings.length).toFixed(1)
      : null
    : backendRating;
  
  useEffect(() => {
    // Get app version using react-native-device-info
    const version = DeviceInfo.getVersion();
    setAppVersion(`v${version}`);
  }, []);

  // Create dynamic profile options based on available social_media data
  const profileOptions: ProfileOption[] = [
    {
      id: "rides",
      title: "My Rides",
      icon: "time-outline",
      route: ScreenRouteNames.MAIN_APP,
    },
    {
      id: "parcel",
      title: "Parcel & Logistics",
      icon: "cube-outline",
      route: ScreenRouteNames.PARCEL_LOGISTICS_SCREEN,
    },
    {
      id: "rating",
      title: "My Rating",
      icon: "star-outline",
      feature: "my-rating",
    },
    {
      id: "payments",
      title: "Payment Methods",
      icon: "card-outline",
      feature: "payment-methods",
    },
    {
      id: "emergency-contacts",
      title: "Emergency Contacts",
      icon: "people-outline",
      feature: "emergency-contacts",
    },
    {
      id: "safety",
      title: "Safety",
      icon: "shield-checkmark-outline",
      route: ScreenRouteNames.SAFETY_CENTER_SCREEN,
    },
    {
      id: "invite",
      title: "Refer and Earn",
      icon: "gift-outline",
      route: ScreenRouteNames.INVITE,
    },
    {
      id: "rewards",
      title: "My Rewards",
      icon: "ribbon-outline",
      feature: "rewards",
    },
    {
      id: "ride-pass",
      title: "Ride Pass",
      icon: "ticket-outline",
      feature: "ride-pass",
    },
    {
      id: "coins",
      title: "LASO Coins",
      icon: "logo-usd",
      feature: "coins",
    },
    {
      id: "claims",
      title: "Claims",
      icon: "document-text-outline",
      feature: "claims",
    },
    {
      id: "notifications",
      title: "Notifications",
      icon: "notifications-outline",
      route: ScreenRouteNames.NOTIFICATIONS,
    },
    {
      id: "settings",
      title: "Settings",
      icon: "settings-outline",
      route: ScreenRouteNames.SETTINGS_SCREEN,
    },
    {
      id: "wallet",
      title: "Wallet",
      icon: "wallet-outline",
      route: ScreenRouteNames.WALLET,
    },
    {
      id: "permissions",
      title: "Permissions",
      icon: "shield-checkmark-outline",
      route: ScreenRouteNames.PERMISSIONS_SCREEN,
    },
    {
      id: "1",
      title: translations.editProfile || "Edit Profile",
      icon: "person-outline",
      route: ScreenRouteNames.EDIT_PROFILE,
    },
    {
      id: "2",
      title: translations.language || "Language",
      icon: "language-outline",
      route: ScreenRouteNames.SELECT_LANGUAGE_SCREEN,
    },
    {
      id: "3",
      title: translations.support || "Help & Support",
      icon: "help-circle-outline",
      route: ScreenRouteNames.HELP_AND_SUPPORT_SCREEN,
    },
    // Dynamic links from social_media data
    ...(social_media?.terms_condition ? [{
      id: "4",
      title: translations.terms || "Terms & Conditions",
      icon: "document-text-outline",
      webUrl: social_media.terms_condition,
    }] : []),
    ...(social_media?.privacy_policy ? [{
      id: "5",
      title: translations.privacy || "Privacy Policy",
      icon: "shield-checkmark-outline",
      webUrl: social_media.privacy_policy,
    }] : []),
    ...(social_media?.data_safety ? [{
      id: "6",
      title: translations.dataSafety || "Data Safety",
      icon: "lock-closed-outline",
      webUrl: social_media.data_safety,
    }] : []),
    ...(social_media?.refund_policy ? [{
      id: "7",
      title: translations.refund || "Refund Policy",
      icon: "card-outline",
      webUrl: social_media.refund_policy,
    }] : []),
    ...(social_media?.contact_us ? [{
      id: "8",
      title: translations.contactUs || "Contact Us",
      icon: "call-outline",
      webUrl: social_media.contact_us,
    }] : []),
    {
      id: "9",
      title: "About LASO",
      icon: "information-circle-outline",
      route: ScreenRouteNames.ABOUT,
    },
  ];

  const handleNavigation = (item: ProfileOption) => {
    if (item.isThemeToggle) {
      return;
    } else if (item.webUrl) {
      Linking.openURL(item.webUrl).catch((error) => {
        Alert.alert("Page unavailable", "This page could not be opened.");
        Logger.error("Unable to open profile page", error);
      });
    } else if (item.feature) {
      navigation.navigate(ScreenRouteNames.PROFILE_FEATURE_SCREEN, { feature: item.feature });
    } else if (item.route) {
      if (item.route === ScreenRouteNames.MAIN_APP) {
        navigation.navigate(ScreenRouteNames.MAIN_APP, { screen: ScreenRouteNames.RIDE_HISTORY });
      } else {
        navigation.navigate(item.route);
      }
    }
  };

  const handleLogout = async () => {
    if (!LASO_SIMULATION_MODE) {
      await postReq({ url: "auth/logout", data: {} }).catch(() => {});
      tokenVaultStorage.clearTokens();
      await SocketIntegration.getInstance().disconnect().catch(() => {});
    } else {
      LocalSimulationService.clearDemoProfile();
    }
    dispatch(resetAuthState());
  };

  const renderOption = ({
    item,
    index,
  }: {
    item: ProfileOption;
    index: number;
  }) => (
    <TouchableOpacity
      style={[
        styles.listContainer,
        { backgroundColor: colors.background, borderBottomColor: colors.border },
        index === profileOptions.length - 1 && { borderBottomWidth: 0 },
      ]}
      onPress={item.isThemeToggle ? undefined : () => handleNavigation(item)}
    >
      <ThemedView style={styles.listItemContainer}>
        <ThemedView style={styles.listItemLeft}>
          <Ionicons
            name={item.icon as any}
            size={ResponsiveFontSizes.large}
            color={colors.text}
          />
        </ThemedView>
        <ThemedView style={styles.listItemContent}>
          <ThemedText
            style={styles.listItemTitle}
            fontWeight="semibold"
          >
            {item.title}
          </ThemedText>
        </ThemedView>
        <ThemedView style={styles.listItemRight}>
          {item.isThemeToggle ? (
            <Switch
              value={mode === "dark"}
              onValueChange={(enabled) => {
                setMode(enabled ? "dark" : "light");
              }}
              accessibilityRole="switch"
              accessibilityLabel={item.title}
              trackColor={{
                false: colors.tokens.disabled.background,
                true: colors.tokens.action.primary,
              }}
              thumbColor={
                mode === "dark"
                  ? colors.tokens.action.onPrimary
                  : colors.tokens.background.surface
              }
            />
          ) : (
            <Ionicons
              name="chevron-forward"
              size={ResponsiveFontSizes.medium}
              color={colors.text}
            />
          )}
        </ThemedView>
      </ThemedView>
    </TouchableOpacity>
  );
  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={true}
        backgroundColor={colors.background}
        contentContainerStyle={{ ...styles.scrollContainer, backgroundColor: colors.background }}
      >
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.headerRow}>
            <ThemedText style={[styles.screenTitle, { color: colors.text }]} fontWeight="semibold">
              Profile
            </ThemedText>
            <View
              style={[
                styles.themeTogglePill,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name={mode === "dark" ? "moon" : "sunny"}
                size={18}
                color={colors.primary}
              />
              <ThemedText style={[styles.themeToggleLabel, { color: colors.text }]} fontWeight="medium">
                {mode === "dark" ? "Dark" : "Light"}
              </ThemedText>
              <Switch
                value={mode === "dark"}
                onValueChange={(enabled) => {
                  setMode(enabled ? "dark" : "light");
                }}
                accessibilityRole="switch"
                accessibilityLabel={translations.darkMode || "Dark mode"}
                trackColor={{
                  false: colors.tokens.disabled.background,
                  true: colors.tokens.action.primary,
                }}
                thumbColor={
                  mode === "dark"
                    ? colors.tokens.action.onPrimary
                    : colors.tokens.background.surface
                }
              />
            </View>
          </View>

          <ThemedView style={[styles.profileSection, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
            <View style={[styles.profileImageContainer, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}>
              {userData?.image || userData?.profile_image ? (
                <Image source={{ uri: userData.image || userData.profile_image }} style={styles.profileImage} />
              ) : (
                <Image source={IMAGES.APP_ICON} style={styles.profileImage} resizeMode="contain" />
              )}
            </View>
            <View style={styles.profileDetails}>
              <ThemedText style={[styles.userName, { color: colors.text }]} fontWeight="semibold">
                {userData?.name || translations.guest || "LASO User"}
              </ThemedText>
              <ThemedText style={[styles.userPhone, { color: colors.secondary_gray }]} fontWeight="regular">
                {userData?.mobile || "Mobile number"}
              </ThemedText>
            </View>
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => navigation.navigate(ScreenRouteNames.EDIT_PROFILE)}
            >
              <Ionicons name="chevron-forward" size={22} color={colors.text} />
            </TouchableOpacity>
          </ThemedView>

          <ThemedView style={[styles.ratingCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
            <Ionicons name="star" size={26} color="#FACC15" />
            <ThemedText style={[styles.ratingText, { color: colors.text }]} fontWeight="semibold">My Rating</ThemedText>
            <ThemedText style={[styles.ratingValue, { color: colors.text }]} fontWeight="semibold">
              {averageRating || "—"}
            </ThemedText>
          </ThemedView>

          <View>
            {/* Options List */}
              <List.Section>
                {profileOptions.map((item, index) => (
                  <React.Fragment key={item.id}>
                    {renderOption({ item, index })}
                  </React.Fragment>
                ))}
              </List.Section>

            {/* Logout Button */}
            <ThemedView style={[styles.logoutContainer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
              <Button
                onPress={handleLogout}
                style={{ ...styles.logoutButton, backgroundColor: colors.primary }}
              >
                {translations.logout || "Logout"}
              </Button>
              
              {/* App Version */}
              <ThemedText style={[styles.versionText, { color: colors.secondary_gray }]} fontWeight="regular">
                {appVersion}
              </ThemedText>
            </ThemedView>
          </View>
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    backgroundColor: Colors.light.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.white,
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: ResponsiveSpacing.large,
    marginBottom: ResponsiveSpacing.large,
    gap: 12,
  },
  screenTitle: {
    fontSize: 28,
    lineHeight: 34,
  },
  themeTogglePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  themeToggleLabel: {
    fontSize: 13,
  },
  profileSection: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: normalizeWidth(96),
    paddingHorizontal: ResponsiveSpacing.medium,
    borderWidth: 1,
    borderRadius: normalizeWidth(18),
    marginBottom: ResponsiveSpacing.medium,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  profileImageContainer: {
    width: normalizeWidth(64),
    height: normalizeWidth(64),
    borderRadius: normalizeWidth(32),
    overflow: "hidden",
    borderWidth: 2,
    borderColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  profileImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  userName: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    marginBottom: ResponsiveSpacing.tiny,
  },
  userPhone: {
    fontSize: 14,
  },
  profileDetails: {
    flex: 1,
    marginLeft: ResponsiveSpacing.medium,
  },
  editButton: {
    width: 32,
    alignItems: "center",
  },
  ratingCard: {
    minHeight: normalizeWidth(58),
    borderWidth: 1,
    borderRadius: normalizeWidth(14),
    marginBottom: ResponsiveSpacing.large,
    paddingHorizontal: ResponsiveSpacing.medium,
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    flex: 1,
    marginLeft: ResponsiveSpacing.medium,
  },
  ratingValue: {
    color: Colors.light.text,
  },
  listContainer: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
  },
  listItemTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
  },
  listItemContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: ResponsiveSpacing.medium,
    paddingHorizontal: ResponsiveSpacing.medium,
    minHeight: normalizeWidth(56),
  },
  listItemLeft: {
    marginRight: ResponsiveSpacing.medium,
    justifyContent: "center",
    alignItems: "center",
    width: normalizeWidth(24),
  },
  listItemContent: {
    flex: 1,
    justifyContent: "center",
  },
  listItemRight: {
    marginLeft: ResponsiveSpacing.small,
    justifyContent: "center",
    alignItems: "center",
    width: normalizeWidth(24),
  },
  logoutContainer: {
    paddingVertical: ResponsiveSpacing.large,
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingBottom: ResponsiveSpacing.small,
    borderTopWidth: 1,
    alignItems: "center",
  },
  logoutButton: {
    borderRadius: normalizeWidth(8),
    paddingVertical: ResponsiveSpacing.medium,
    paddingHorizontal: ResponsiveSpacing.large,
  },
  versionText: {
    fontSize: ResponsiveFontSizes.tiny,
    marginTop: ResponsiveSpacing.small,
    textAlign: "center",
  },
});

export default MyAccountScreen;
