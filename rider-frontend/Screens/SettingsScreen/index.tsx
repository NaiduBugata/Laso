import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing } from "@/utils/scalingUtils";
import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { StyleSheet, Switch, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";

const SettingsScreen = () => {
  const navigation = useNavigation<any>();
  const { mode, colors, setMode } = useAppTheme();
  const { locale, translations } = useLocalization();
  const [preferences, setPreferences] = useState(
    LocalSimulationService.getSnapshot().profileData.notificationPreferences,
  );

  useEffect(() => {
    setPreferences(LocalSimulationService.getSnapshot().profileData.notificationPreferences);
  }, []);

  const togglePreference = (key: keyof typeof preferences) => {
    const updated = { ...preferences, [key]: !preferences[key] };
    LocalSimulationService.updateProfileData({ notificationPreferences: updated });
    setPreferences(updated);
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title={translations.settings} />
        <View style={[styles.row, { borderBottomColor: colors.liteGray }]}>
          <Ionicons name={mode === "dark" ? "moon-outline" : "sunny-outline"} size={24} color={colors.primary} />
          <ThemedText style={[styles.title, { color: colors.text }]}>{translations.darkMode}</ThemedText>
          <Switch
            value={mode === "dark"}
            onValueChange={(enabled) => {
              setMode(enabled ? "dark" : "light");
            }}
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
        <TouchableOpacity
          style={[styles.row, { borderBottomColor: colors.liteGray }]}
          onPress={() => navigation.navigate(ScreenRouteNames.SELECT_LANGUAGE_SCREEN)}
          accessibilityRole="button"
          accessibilityLabel={`${translations.language}: ${locale}`}
        >
          <Ionicons name="language-outline" size={24} color={colors.primary} />
          <ThemedText style={[styles.title, { color: colors.text }]}>{translations.language}</ThemedText>
          <ThemedText style={{ color: colors.secondary_gray }}>{locale.toUpperCase()}</ThemedText>
          <Ionicons name="chevron-forward" size={20} color={colors.secondary_gray} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.row, { borderBottomColor: colors.liteGray }]}
          onPress={() => navigation.navigate(ScreenRouteNames.PERMISSIONS_SCREEN, { fromSettings: true })}
        >
          <Ionicons name="shield-checkmark-outline" size={24} color={colors.primary} />
          <ThemedText style={[styles.title, { color: colors.text }]}>{translations.permissions}</ThemedText>
          <Ionicons name="chevron-forward" size={20} color={colors.secondary_gray} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.row, { borderBottomColor: colors.liteGray }]}
          onPress={() => navigation.navigate(ScreenRouteNames.PROFILE_FEATURE_SCREEN, { feature: "emergency-contacts" })}
        >
          <Ionicons name="people-outline" size={24} color={colors.primary} />
          <ThemedText style={[styles.title, { color: colors.text }]}>{translations.emergencyContacts}</ThemedText>
          <Ionicons name="chevron-forward" size={20} color={colors.secondary_gray} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.row, { borderBottomColor: colors.liteGray }]}
          onPress={() => navigation.navigate(ScreenRouteNames.NOTIFICATIONS)}
        >
          <Ionicons name="notifications-outline" size={24} color={colors.primary} />
          <ThemedText style={[styles.title, { color: colors.text }]}>{translations.notifications}</ThemedText>
          <Ionicons name="chevron-forward" size={20} color={colors.secondary_gray} />
        </TouchableOpacity>
        <ThemedText style={[styles.sectionTitle, { color: colors.text }]}>{translations.inAppUpdates}</ThemedText>
        <PreferenceRow title={translations.rideUpdates} value={preferences.rideUpdates} onChange={() => togglePreference("rideUpdates")} colors={colors} />
        <PreferenceRow title={translations.deliveryUpdates} value={preferences.deliveryUpdates} onChange={() => togglePreference("deliveryUpdates")} colors={colors} />
        <PreferenceRow title={translations.safetyAlerts} value={preferences.safetyAlerts} onChange={() => togglePreference("safetyAlerts")} colors={colors} />
        <PreferenceRow title={translations.offersAndRewards} value={preferences.offers} onChange={() => togglePreference("offers")} colors={colors} />
        <View style={[styles.note, { backgroundColor: colors.surfaceSecondary }]}>
          <ThemedText style={[styles.noteText, { color: colors.secondary_gray }]}>
            {translations.notificationsRemainAvailable}
          </ThemedText>
        </View>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    flex: 1,
    marginLeft: ResponsiveSpacing.medium,
    fontSize: ResponsiveFontSizes.medium,
  },
  sectionTitle: {
    marginTop: ResponsiveSpacing.large,
    marginBottom: ResponsiveSpacing.small,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
  },
  note: {
    borderRadius: 10,
    padding: ResponsiveSpacing.medium,
    marginTop: ResponsiveSpacing.medium,
  },
  noteText: { fontSize: ResponsiveFontSizes.small, lineHeight: 19 },
});

const PreferenceRow = ({
  title,
  value,
  onChange,
  colors,
}: {
  title: string;
  value: boolean;
  onChange: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <View style={[styles.row, { borderBottomColor: colors.liteGray }]}>
    <ThemedText style={[styles.title, { color: colors.text }]}>{title}</ThemedText>
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{
        false: colors.tokens.disabled.background,
        true: colors.tokens.action.primary,
      }}
      thumbColor={
        value
          ? colors.tokens.action.onPrimary
          : colors.tokens.disabled.foreground
      }
    />
  </View>
);

export default SettingsScreen;
