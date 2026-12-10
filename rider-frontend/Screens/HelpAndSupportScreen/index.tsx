import React from "react";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const HelpAndSupportScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useAppTheme();
  const rideId = route.params?.rideId;
  const rideStatus = route.params?.rideStatus;

  const options: Array<{
    title: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
  }> = [
    {
      title: "Report an Issue",
      description: "Save a note about this ride on your device.",
      icon: "alert-circle-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.REPORT_ISSUE_SCREEN, { rideId, rideStatus }),
    },
    {
      title: "Safety Center",
      description: "Review safety guidance and your local safety contacts.",
      icon: "shield-checkmark-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.SAFETY_CENTER_SCREEN),
    },
    {
      title: "Emergency Contacts",
      description: "Manage the people you have chosen to contact.",
      icon: "people-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.PROFILE_FEATURE_SCREEN, { feature: "emergency-contacts" }),
    },
    {
      title: "Emergency Guidance",
      description: "View important information for urgent situations.",
      icon: "information-circle-outline",
      onPress: () => navigation.navigate(ScreenRouteNames.EMERGENCY_SERVICES_SCREEN),
    },
  ];

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Help & Support" />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.notice, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
            <ThemedText style={styles.noticeTitle}>How can we help?</ThemedText>
            <ThemedText style={[styles.noticeText, { color: colors.secondary_gray }]}>
              Explore guidance for your account, rides, and common questions.
            </ThemedText>
          </View>
          {options.map((option) => (
            <TouchableOpacity
              key={option.title}
              onPress={option.onPress}
              style={[styles.option, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
            >
              <Ionicons name={option.icon} size={24} color={colors.primary} />
              <View style={styles.optionText}>
                <ThemedText style={styles.optionTitle}>{option.title}</ThemedText>
                <ThemedText style={[styles.optionDescription, { color: colors.secondary_gray }]}>
                  {option.description}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.secondary_gray} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  content: { paddingBottom: ResponsiveSpacing.large },
  notice: { borderWidth: 1, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.medium, marginVertical: ResponsiveSpacing.medium },
  noticeTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "700" },
  noticeText: { fontSize: ResponsiveFontSizes.small, lineHeight: 20, marginTop: 6 },
  option: { minHeight: normalizeWidth(76), borderWidth: 1, borderRadius: normalizeWidth(12), paddingHorizontal: ResponsiveSpacing.medium, paddingVertical: ResponsiveSpacing.small, marginBottom: ResponsiveSpacing.small, flexDirection: "row", alignItems: "center" },
  optionText: { flex: 1, marginHorizontal: ResponsiveSpacing.small },
  optionTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  optionDescription: { fontSize: ResponsiveFontSizes.small, lineHeight: 19, marginTop: 3 },
});

export default HelpAndSupportScreen;
