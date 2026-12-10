import React, { useCallback, useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { getReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const EmergencyServicesScreen = () => {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const [contacts, setContacts] = useState<any[]>(
    LASO_SIMULATION_MODE ? LocalSimulationService.getSnapshot().profileData.emergencyContacts : [],
  );

  useFocusEffect(
    useCallback(() => {
      if (LASO_SIMULATION_MODE) {
        setContacts(LocalSimulationService.getSnapshot().profileData.emergencyContacts);
        return;
      }
      void getReq({ url: "users/me/emergency-contacts" })
        .then((res) => {
          const list = Array.isArray(res) ? res : [];
          setContacts(
            list.map((c: any) => ({
              id: String(c.id || c._id),
              name: c.name,
              mobile: c.phoneE164 || c.mobile,
            })),
          );
        })
        .catch(() => {});
    }, []),
  );

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Emergency Guidance" />
        <View style={[styles.alert, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <Ionicons
            name="warning-outline"
            size={28}
            color={colors.tokens.semantic.warning.foreground}
          />
          <ThemedText style={styles.alertTitle}>Immediate help</ThemedText>
          <ThemedText style={[styles.alertText, { color: colors.secondary_gray }]}>
            LASO cannot contact emergency services in this build. If you need urgent help, use your device dialer to call your local emergency number.
          </ThemedText>
        </View>

        <ThemedText style={styles.sectionTitle}>Your emergency contacts</ThemedText>
        {contacts.length === 0 ? (
          <ThemedText style={[styles.emptyText, { color: colors.secondary_gray }]}>
            No emergency contacts have been added.
          </ThemedText>
        ) : contacts.map((contact) => (
          <View key={contact.id} style={[styles.contact, { borderColor: colors.border }]}>
            <Ionicons name="person-circle-outline" size={28} color={colors.primary} />
            <View style={styles.contactText}>
              <ThemedText style={styles.contactName}>{contact.name}</ThemedText>
              <ThemedText style={[styles.emptyText, { color: colors.secondary_gray }]}>{contact.mobile}</ThemedText>
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={() => navigation.navigate(ScreenRouteNames.PROFILE_FEATURE_SCREEN, { feature: "emergency-contacts" })}
        >
          <ThemedText
            style={[
              styles.buttonText,
              { color: colors.tokens.action.onPrimary },
            ]}
          >
            Manage Emergency Contacts
          </ThemedText>
        </TouchableOpacity>
        <ThemedText style={[styles.disclaimer, { color: colors.secondary_gray }]}>
          {LASO_SIMULATION_MODE
            ? "Contact details are stored on this device. LASO does not call, message, or dispatch assistance."
            : "Your trusted emergency contacts are synced with your LaSO account for SOS incidents."}
        </ThemedText>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  alert: { borderWidth: 1, borderRadius: normalizeWidth(16), padding: ResponsiveSpacing.large, alignItems: "center", marginTop: ResponsiveSpacing.medium },
  alertTitle: { fontSize: ResponsiveFontSizes.large, fontWeight: "700", marginTop: ResponsiveSpacing.small },
  alertText: { fontSize: ResponsiveFontSizes.small, textAlign: "center", lineHeight: 21, marginTop: ResponsiveSpacing.small },
  sectionTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "700", marginTop: ResponsiveSpacing.large, marginBottom: ResponsiveSpacing.small },
  emptyText: { fontSize: ResponsiveFontSizes.small, lineHeight: 20 },
  contact: { minHeight: normalizeWidth(60), borderWidth: 1, borderRadius: normalizeWidth(10), paddingHorizontal: ResponsiveSpacing.medium, flexDirection: "row", alignItems: "center", marginBottom: ResponsiveSpacing.small },
  contactText: { marginLeft: ResponsiveSpacing.small, flex: 1 },
  contactName: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  button: { minHeight: normalizeWidth(50), borderRadius: normalizeWidth(12), alignItems: "center", justifyContent: "center", marginTop: ResponsiveSpacing.large },
  buttonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  disclaimer: { fontSize: ResponsiveFontSizes.small, lineHeight: 19, textAlign: "center", marginTop: ResponsiveSpacing.medium },
});

export default EmergencyServicesScreen;
