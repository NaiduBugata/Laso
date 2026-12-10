import React, { useEffect, useRef } from "react";
import { Animated, Modal, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActionButton, Badge, Muted, Panel } from "./Ui";
import { fontFamily, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";

export interface IncomingOfferItem {
  kind: "ride" | "parcel";
  id: string;
  title?: string;
  pickupAddress: string;
  destinationAddress: string;
  vehicleCategory: string;
  distanceKm: number;
  etaMinutes: number;
  estimatedEarningsMajor: number;
  totalFareMajor: number;
  currencyCode: string;
  paymentMethod?: string;
  expiresAt: number;
  subtitle?: string;
}

export function IncomingRideModal({
  offer,
  theme,
  remainingSeconds,
  busy,
  onAccept,
  onReject,
}: {
  offer: IncomingOfferItem | null;
  theme: ThemeTokens;
  remainingSeconds: number;
  busy: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const { t, formatNumber } = useLocalization();
  const slide = useRef(new Animated.Value(36)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const visible = Boolean(offer && remainingSeconds > 0);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slide, { toValue: 0, useNativeDriver: true, damping: 16 }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
    } else {
      slide.setValue(36);
      opacity.setValue(0);
    }
  }, [visible, slide, opacity]);

  const curSymbol = offer?.currencyCode === "INR" ? "₹" : "Nu.";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onReject}>
      <View
        accessibilityViewIsModal
        style={{ flex: 1, backgroundColor: "rgba(16,24,39,0.72)", justifyContent: "flex-end", padding: spacing.md }}
      >
        {offer ? (
          <Animated.View style={{ transform: [{ translateY: slide }], opacity }}>
            <Panel theme={theme} style={{ padding: 20, gap: 13 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Badge
                  label={offer.kind === "parcel" ? "Incoming Parcel Delivery" : t("dashboard.newRequest")}
                  theme={theme}
                  tone="information"
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <MaterialCommunityIcons name="timer-sand" size={17} color={theme.error} />
                  <Text accessibilityLiveRegion="polite" style={{ color: theme.error, fontFamily: fontFamily.bold, fontSize: 15 }}>
                    00:{String(Math.max(0, remainingSeconds)).padStart(2, "0")}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: "center", gap: 4, paddingVertical: 4 }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 27 }}>
                  {curSymbol} {offer.estimatedEarningsMajor.toFixed(2)}
                </Text>
                <Muted theme={theme}>
                  {formatNumber(offer.distanceKm, { maximumFractionDigits: 1 })} km · ~{formatNumber(offer.etaMinutes)} min ·{" "}
                  {(offer.paymentMethod || "cash").toUpperCase()}
                </Muted>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: theme.selection.background, alignItems: "center", justifyContent: "center" }}>
                  <MaterialCommunityIcons
                    name={offer.kind === "parcel" ? "package-variant-closed" : "car-side"}
                    size={24}
                    color={theme.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 15 }}>
                    {offer.title || (offer.kind === "parcel" ? "Parcel Dispatch" : "Ride Request")}
                  </Text>
                  <Text style={{ color: theme.muted, fontFamily: fontFamily.medium, fontSize: 12 }}>
                    {offer.vehicleCategory}{offer.subtitle ? ` · ${offer.subtitle}` : ""}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.muted, fontFamily: fontFamily.medium, fontSize: 11 }}>{t("rides.pickup")}</Text>
                  <Text numberOfLines={2} style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>{offer.pickupAddress}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.muted, fontFamily: fontFamily.medium, fontSize: 11 }}>{t("rides.destination")}</Text>
                  <Text numberOfLines={2} style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>{offer.destinationAddress}</Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Reject" icon="close" variant="danger" theme={theme} onPress={onReject} disabled={busy} />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Accept" icon="check" theme={theme} onPress={onAccept} loading={busy} />
                </View>
              </View>
            </Panel>
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}
