import React from "react";
import { Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActionButton, Badge, Heading, MetricCard, Muted, Panel, Screen } from "../components/Ui";
import { OfflineMap } from "../components/OfflineMap";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";
import {
  DriverProfileData,
  EarningsPeriodData,
  formatMoney,
  GeoPoint,
  LiveParcelData,
  LiveRideData,
} from "../types/driver";

export function DashboardScreen({
  theme,
  profile,
  todayEarnings,
  weeklyEarnings,
  activeRide,
  activeParcel,
  driverCoord,
  pendingOfferCount,
  unreadCount,
  socketConnected,
  busy,
  onToggleOnline,
  onRefreshOffers,
  onOpenRides,
  onOpenEarnings,
  onOpenNotifications,
  onOpenRegistration,
}: {
  theme: ThemeTokens;
  profile: DriverProfileData;
  todayEarnings: EarningsPeriodData | null;
  weeklyEarnings: EarningsPeriodData | null;
  activeRide: LiveRideData | null;
  activeParcel: LiveParcelData | null;
  driverCoord: GeoPoint | null;
  pendingOfferCount: number;
  unreadCount: number;
  socketConnected: boolean;
  busy: boolean;
  onToggleOnline: (value: boolean) => void;
  onRefreshOffers: () => void;
  onOpenRides: () => void;
  onOpenEarnings: () => void;
  onOpenNotifications: () => void;
  onOpenRegistration: () => void;
}) {
  const { t, formatNumber } = useLocalization();
  const isApproved = profile.kycStatus === "approved";
  const isOnline = profile.onlineStatus === "online" || profile.onlineStatus === "on_trip";
  const firstName = (profile.fullName || "Driver").trim().split(/\s+/)[0];
  const currency = todayEarnings?.currencyCode || profile.currencyCode || "BTN";
  const todayCount = todayEarnings?.tripCount ?? 0;
  const todayNet = todayEarnings?.netMajor ?? 0;
  const weeklyCount = weeklyEarnings?.tripCount ?? 0;
  const ridesGoal = Math.min(1, todayCount / 12);
  const weeklyGoal = Math.min(1, weeklyCount / 60);

  return (
    <Screen theme={theme}>
      <Heading
        title={t(new Date().getHours() < 12 ? "dashboard.greeting.morning" : "dashboard.greeting.day", {
          name: firstName,
        })}
        subtitle={
          socketConnected
            ? `${profile.city || profile.serviceRegionSlug || "Live"} · Live connected`
            : "Reconnecting to LaSO dispatch..."
        }
        theme={theme}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount
                ? t("dashboard.notificationsUnread", { count: formatNumber(unreadCount) })
                : t("dashboard.notifications")
            }
            onPress={onOpenNotifications}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.pill,
              backgroundColor: theme.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialCommunityIcons name="bell-outline" size={22} color={theme.text} />
            {unreadCount > 0 ? (
              <View
                style={{
                  position: "absolute",
                  right: 7,
                  top: 7,
                  width: 8,
                  height: 8,
                  backgroundColor: theme.error,
                  borderRadius: 9,
                }}
              />
            ) : null}
          </Pressable>
        }
      />

      <Panel
        theme={theme}
        style={{
          backgroundColor: isOnline ? theme.navy : theme.surface,
          borderColor: isOnline ? theme.navy : theme.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ color: isOnline ? "#FFFFFF" : theme.text, fontFamily: fontFamily.bold, fontSize: 18 }}>
              {isOnline ? t("dashboard.online") : t("dashboard.offline")}
            </Text>
            <Text style={{ color: isOnline ? "#CBD5E1" : theme.muted, fontFamily: fontFamily.regular, fontSize: 12 }}>
              {isApproved
                ? isOnline
                  ? t("dashboard.available")
                  : t("dashboard.goOnline")
                : profile.kycStatus === "pending" || profile.kycStatus === "under_review"
                  ? "Registration submitted. Your account is pending Admin verification."
                  : profile.kycStatus === "rejected"
                    ? `Action required: ${profile.kycRejectionReason || "Resubmit rejected KYC documents"}`
                    : "Complete KYC documents and vehicle registration to go online."}
            </Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t("dashboard.availability")}
            accessibilityState={{ checked: isOnline, disabled: busy || !isApproved }}
            disabled={busy || !isApproved}
            onPress={() => onToggleOnline(!isOnline)}
            style={({ pressed }) => ({
              width: 62,
              height: 36,
              borderRadius: 20,
              backgroundColor: isOnline ? theme.success : theme.border,
              justifyContent: "center",
              paddingHorizontal: 4,
              opacity: !isApproved ? 0.45 : pressed ? 0.8 : 1,
            })}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: "#FFFFFF",
                alignSelf: isOnline ? "flex-end" : "flex-start",
              }}
            />
          </Pressable>
        </View>
        {!isApproved ? (
          <ActionButton
            label={
              profile.kycStatus === "pending" ||
              profile.kycStatus === "under_review" ||
              profile.kycStatus === "in_review"
                ? "View Verification Status"
                : t("dashboard.finishApproval")
            }
            icon="file-document-outline"
            theme={theme}
            onPress={onOpenRegistration}
          />
        ) : null}
      </Panel>

      <OfflineMap
        theme={theme}
        label={
          driverCoord
            ? `GPS active (${driverCoord.latitude.toFixed(4)}, ${driverCoord.longitude.toFixed(4)})`
            : t("dashboard.mapLabel")
        }
        driverCoord={driverCoord}
        pickupCoord={activeRide?.pickupCoords ?? activeParcel?.pickupCoords ?? null}
        destinationCoord={activeRide?.destinationCoords ?? activeParcel?.dropoffCoords ?? null}
        encodedPolyline={activeRide?.encodedPolyline ?? null}
      />

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <MetricCard label={t("dashboard.todayNet")} value={formatMoney(todayNet, currency)} icon="cash-multiple" theme={theme} accent />
        <MetricCard label={t("dashboard.tripsToday")} value={formatNumber(todayCount)} icon="car-multiple" theme={theme} />
        <MetricCard
          label={t("dashboard.rating")}
          value={formatNumber(profile.rating || 5, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          icon="star"
          theme={theme}
        />
      </View>

      {activeRide ? (
        <Panel theme={theme}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
              {t("dashboard.rideInProgress")}
            </Text>
            <Badge label={activeRide.status} theme={theme} tone="warning" />
          </View>
          <Muted theme={theme}>
            {activeRide.passengerName} · {activeRide.destinationAddress}
          </Muted>
          <ActionButton label={t("dashboard.openRide")} icon="arrow-right" theme={theme} onPress={onOpenRides} />
        </Panel>
      ) : activeParcel ? (
        <Panel theme={theme}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
              Parcel Delivery Active
            </Text>
            <Badge label={activeParcel.status} theme={theme} tone="warning" />
          </View>
          <Muted theme={theme}>
            {activeParcel.publicId} · {activeParcel.dropoffAddress}
          </Muted>
          <ActionButton label="Open Parcel Delivery" icon="package-variant" theme={theme} onPress={onOpenRides} />
        </Panel>
      ) : (
        <Panel theme={theme}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: `${theme.primary}22`,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialCommunityIcons name="car-clock" size={22} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
                {t("dashboard.incomingRequests")}
              </Text>
              <Muted theme={theme}>
                {isOnline
                  ? pendingOfferCount > 0
                    ? `${pendingOfferCount} live dispatch offer(s) waiting`
                    : t("dashboard.newRequestsAvailable")
                  : t("dashboard.goOnlineForRequests")}
              </Muted>
            </View>
          </View>
          <ActionButton
            label={isOnline ? "Check Dispatch Queue" : t("dashboard.goOnlineButton")}
            icon={isOnline ? "refresh" : "power"}
            theme={theme}
            onPress={isOnline ? onRefreshOffers : () => onToggleOnline(true)}
            disabled={busy || !isApproved}
            loading={busy}
          />
        </Panel>
      )}

      <Panel theme={theme}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 15 }}>{t("dashboard.dailyTarget")}</Text>
            <Muted theme={theme}>{t("dashboard.ridesTarget", { count: 12 })}</Muted>
          </View>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
            {formatNumber(Math.min(todayCount, 12))}/{formatNumber(12)}
          </Text>
        </View>
        <View style={{ height: 8, backgroundColor: theme.border, borderRadius: 8, overflow: "hidden" }}>
          <View style={{ width: `${ridesGoal * 100}%`, height: "100%", backgroundColor: theme.success }} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          <View>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>{t("dashboard.weeklyTarget")}</Text>
            <Muted theme={theme}>{t("dashboard.ridesTarget", { count: 60 })}</Muted>
          </View>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 15 }}>
            {formatNumber(Math.min(weeklyCount, 60))}/{formatNumber(60)}
          </Text>
        </View>
        <View style={{ height: 8, backgroundColor: theme.border, borderRadius: 8, overflow: "hidden" }}>
          <View style={{ width: `${weeklyGoal * 100}%`, height: "100%", backgroundColor: theme.primary }} />
        </View>
      </Panel>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <ActionButton label={t("dashboard.earnings")} icon="chart-line" variant="outline" theme={theme} onPress={onOpenEarnings} />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton label={t("dashboard.registration")} icon="file-check-outline" variant="outline" theme={theme} onPress={onOpenRegistration} />
        </View>
      </View>
    </Screen>
  );
}
