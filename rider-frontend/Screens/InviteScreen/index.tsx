import React from "react";
import { Alert, Share, StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { Ionicons } from "@expo/vector-icons";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const InviteScreen = () => {
  const { colors } = useAppTheme();
  const { userData } = useSelector((state: RootState) => state.auth);
  const digits = String(userData?.mobile || "").replace(/\D/g, "").slice(-6);
  const referralCode = `LASO${digits || "FRIEND"}`;

  const shareInvite = async () => {
    try {
      await Share.share({
        message: `Join me on LASO for local rides and parcel deliveries. My invite code is ${referralCode}.`,
      });
    } catch (error) {
      Alert.alert("Unable to share", "Please try sharing your invite again.");
    }
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Refer and Earn" />
        <View style={[styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="gift-outline" size={38} color={colors.primary} />
          </View>
          <ThemedText style={styles.title} fontWeight="semibold">Invite friends to LASO</ThemedText>
          <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
            Share your invite code. Rewards are not issued in this local build.
          </ThemedText>
          <View style={[styles.codeBox, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <ThemedText style={styles.code}>{referralCode}</ThemedText>
          </View>
          <TouchableOpacity
            style={[
              styles.button,
              {
                backgroundColor: colors.tokens.action.primary,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            onPress={shareInvite}
          >
            <Ionicons
              name="share-social-outline"
              size={20}
              color={colors.tokens.action.onPrimary}
            />
            <ThemedText
              style={[
                styles.buttonText,
                { color: colors.tokens.action.onPrimary },
              ]}
            >
              Share Invite
            </ThemedText>
          </TouchableOpacity>
        </View>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  card: { alignItems: "center", borderWidth: 1, borderRadius: normalizeWidth(16), padding: ResponsiveSpacing.large, marginTop: ResponsiveSpacing.large },
  iconWrap: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginBottom: ResponsiveSpacing.medium },
  title: { fontSize: ResponsiveFontSizes.large, textAlign: "center" },
  description: { fontSize: ResponsiveFontSizes.small, textAlign: "center", lineHeight: 21, marginTop: ResponsiveSpacing.small },
  codeBox: { borderWidth: 1, borderRadius: normalizeWidth(10), padding: ResponsiveSpacing.medium, marginVertical: ResponsiveSpacing.large, width: "100%", alignItems: "center" },
  code: { color: Colors.light.primary, fontSize: ResponsiveFontSizes.large, fontWeight: "700", letterSpacing: 1.4 },
  button: { minHeight: normalizeWidth(50), borderRadius: normalizeWidth(10), width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600", marginLeft: ResponsiveSpacing.small },
});

export default InviteScreen;
