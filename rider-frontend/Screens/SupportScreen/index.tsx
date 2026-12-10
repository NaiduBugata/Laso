import React from "react";
import { StyleSheet, TouchableOpacity } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from "@/components/ErrorBoundary";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import { ResponsiveFontSizes, ResponsiveSpacing } from "@/utils/scalingUtils";
import { useLocalization } from "@/utilities/LocalizationContext";
import { useAppTheme } from "@/hooks/useAppTheme";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";

const SupportScreen = () => {
  const navigation = useNavigation<any>();
  const { translations } = useLocalization();
  const { colors } = useAppTheme();

  return (
    <ErrorBoundary>
      <SafeAreaWrapper
        scrollEnabled={false}
        contentContainerStyle={styles.content}
        backgroundColor={colors.background}
      >
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <HeaderWithBack title={translations.support || "Support"} />
          <ThemedView
            style={[
              styles.card,
              {
                backgroundColor: colors.tokens.background.surface,
                borderRadius: colors.tokens.radius.card,
              },
            ]}
          >
            <ThemedText style={[styles.title, { color: colors.tokens.text.primary }]} fontWeight="semibold">
              LASO Support
            </ThemedText>
            <ThemedText style={[styles.description, { color: colors.tokens.text.secondary }]}>
              {LASO_SIMULATION_MODE
                ? "Support requests are saved locally. No calls, emails, or external support services are used."
                : "Need help with a trip, parcel delivery, or payment? Send a support request directly to the LaSO support team."}
            </ThemedText>
            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor: colors.tokens.action.primary,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={() => navigation.navigate(ScreenRouteNames.REPORT_ISSUE_SCREEN)}
              accessibilityRole="button"
            >
              <ThemedText
                style={[
                  styles.buttonText,
                  { color: colors.tokens.action.onPrimary },
                ]}
                fontWeight="semibold"
              >
                Create a support request
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  card: {
    margin: ResponsiveSpacing.large,
    padding: ResponsiveSpacing.large,
    borderRadius: 16,
    backgroundColor: Colors.light.white,
  },
  title: {
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.large,
    marginBottom: ResponsiveSpacing.medium,
  },
  description: {
    color: Colors.light.secondary_gray,
    fontSize: ResponsiveFontSizes.medium,
    lineHeight: ResponsiveFontSizes.medium * 1.5,
    marginBottom: ResponsiveSpacing.large,
  },
  button: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingHorizontal: ResponsiveSpacing.large,
    backgroundColor: Colors.light.primary,
  },
  buttonText: {
    color: Colors.light.white,
  },
});

export default SupportScreen;
