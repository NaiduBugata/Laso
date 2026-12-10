import React from "react";
import { Alert, Share, StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useNavigation } from "@react-navigation/native";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { RootState } from "@/redux/store";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

type RideSummary = {
  driver_info?: { name?: string };
  source?: { address?: string };
  destination?: { address?: string };
};

const isRideSummary = (value: unknown): value is RideSummary =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const SafetyCenterScreen = () => {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const activeRideState: unknown = useSelector((state: RootState) => state.rides.activeRide);
  const activeRide = Array.isArray(activeRideState)
    ? activeRideState.find(isRideSummary) ?? null
    : isRideSummary(activeRideState) ? activeRideState : null;

  const shareTrip = async () => {
    if (!activeRide) {
      Alert.alert("No active ride", "Start a ride before sharing trip details.");
      return;
    }
    try {
      const driver = activeRide.driver_info?.name || "Not assigned";
      await Share.share({
        message: [
          "LASO trip details",
          `Pickup: ${activeRide.source?.address || "Not available"}`,
          `Destination: ${activeRide.destination?.address || "Not available"}`,
          `Driver shown in app: ${driver}`,
        ].join("\n"),
      });
    } catch (error) {
      Alert.alert("Unable to share", "Trip details could not be opened for sharing.");
    }
  };

  const options: Array<{
    title: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
  }> = [
    {
      title: "Share Trip Details",
      description: "Open the share sheet with your current trip summary.",
      icon: "share-social-outline",
      onPress: shareTrip,
    },
    {
      title: "Driver and Vehicle Information",
      description: "Review the driver and vehicle information for your ride.",
      icon: "car-outline",
      onPress: () => Alert.alert(
        "Driver information",
        "Review the driver and vehicle information shown in the app.",
      ),
    },
    {
      title: "Emergency Contacts",
      description: "Manage people you may choose to contact.",
      icon: "people-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.PROFILE_FEATURE_SCREEN, { feature: "emergency-contacts" }),
    },
    {
      title: "Emergency Guidance",
      description: "See emergency guidance and your saved contacts.",
      icon: "warning-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.EMERGENCY_SERVICES_SCREEN),
    },
  ];

  const safetyTips = [
    "Check the driver and vehicle details shown in the app.",
    "Share your trip summary with someone you trust.",
    "Keep personal belongings with you.",
    "Use your device dialer for urgent help.",
  ];

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Safety Center" />
        <View style={[styles.notice, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <Ionicons name="shield-checkmark-outline" size={34} color={colors.primary} />
          <ThemedText style={styles.noticeTitle}>Safety information</ThemedText>
          <ThemedText style={[styles.noticeText, { color: colors.secondary_gray }]}>
            Review safety guidance and the information available for your ride.
          </ThemedText>
        </View>
        {options.map((option) => (
          <TouchableOpacity
            key={option.title}
            style={[styles.option, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
            onPress={option.onPress}
          >
            <Ionicons name={option.icon} size={23} color={colors.primary} />
            <View style={styles.optionText}>
              <ThemedText style={styles.optionTitle}>{option.title}</ThemedText>
              <ThemedText style={[styles.optionDescription, { color: colors.secondary_gray }]}>
                {option.description}
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondary_gray} />
          </TouchableOpacity>
        ))}
        <ThemedText style={styles.sectionTitle}>Safety tips</ThemedText>
        {safetyTips.map((tip) => (
          <View key={tip} style={styles.tip}>
            <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
            <ThemedText style={[styles.tipText, { color: colors.text }]}>{tip}</ThemedText>
          </View>
        ))}
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  notice: { borderWidth: 1, borderRadius: normalizeWidth(14), alignItems: "center", padding: ResponsiveSpacing.large, marginVertical: ResponsiveSpacing.medium },
  noticeTitle: { fontSize: ResponsiveFontSizes.large, fontWeight: "700", marginTop: ResponsiveSpacing.small },
  noticeText: { fontSize: ResponsiveFontSizes.small, textAlign: "center", lineHeight: 20, marginTop: ResponsiveSpacing.small },
  option: { minHeight: normalizeWidth(76), borderWidth: 1, borderRadius: normalizeWidth(12), flexDirection: "row", alignItems: "center", paddingHorizontal: ResponsiveSpacing.medium, marginBottom: ResponsiveSpacing.small },
  optionText: { flex: 1, marginHorizontal: ResponsiveSpacing.small },
  optionTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  optionDescription: { fontSize: ResponsiveFontSizes.small, lineHeight: 19, marginTop: 3 },
  sectionTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "700", marginTop: ResponsiveSpacing.medium, marginBottom: ResponsiveSpacing.small },
  tip: { flexDirection: "row", alignItems: "flex-start", marginBottom: ResponsiveSpacing.small },
  tipText: { flex: 1, fontSize: ResponsiveFontSizes.small, lineHeight: 20, marginLeft: ResponsiveSpacing.small },
});

export default SafetyCenterScreen;
