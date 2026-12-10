import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const ContactSupportScreen = () => {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Help & Support" />
        <View style={[styles.notice, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <Ionicons name="help-buoy-outline" size={30} color={colors.primary} />
          <ThemedText style={styles.title}>How can we help?</ThemedText>
          <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
            Browse guidance for your account, wallet, and rides.
          </ThemedText>
        </View>
        <View style={styles.faq}>
          <Faq title="Update your details" body="Open Profile, then choose Edit Profile to update your name, email, or photo." colors={colors} />
          <Faq title="Payments" body="View your wallet balance and transaction history from the Wallet screen." colors={colors} />
          <Faq title="Ride and delivery status" body="Check ride and delivery details in your history." colors={colors} />
        </View>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={() => navigation.navigate(ScreenRouteNames.REPORT_ISSUE_SCREEN)}
        >
          <ThemedText style={styles.buttonText}>Create Support Note</ThemedText>
        </TouchableOpacity>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const Faq = ({
  title,
  body,
  colors,
}: {
  title: string;
  body: string;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <View style={[styles.faqRow, { borderBottomColor: colors.border }]}>
    <ThemedText style={styles.faqTitle}>{title}</ThemedText>
    <ThemedText style={[styles.faqBody, { color: colors.secondary_gray }]}>{body}</ThemedText>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  notice: { borderWidth: 1, borderRadius: normalizeWidth(16), padding: ResponsiveSpacing.large, alignItems: "center", marginTop: ResponsiveSpacing.medium },
  title: { fontSize: ResponsiveFontSizes.large, fontWeight: "700", marginTop: ResponsiveSpacing.small },
  description: { fontSize: ResponsiveFontSizes.small, textAlign: "center", lineHeight: 21, marginTop: ResponsiveSpacing.small },
  faq: { marginTop: ResponsiveSpacing.medium },
  faqRow: { paddingVertical: ResponsiveSpacing.medium, borderBottomWidth: StyleSheet.hairlineWidth },
  faqTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  faqBody: { fontSize: ResponsiveFontSizes.small, lineHeight: 20, marginTop: 4 },
  button: { minHeight: normalizeWidth(50), borderRadius: normalizeWidth(12), alignItems: "center", justifyContent: "center", marginTop: ResponsiveSpacing.large },
  buttonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
});

export default ContactSupportScreen;
