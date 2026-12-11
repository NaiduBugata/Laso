import React, { useEffect, useState } from "react";
import { Alert, BackHandler, Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActionButton, Badge, Field, Heading, IconButton, Muted, Panel, Screen } from "../components/Ui";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";
import { LanguageCode, useLocalization } from "../localization";
import {
  AppPreferences,
  DriverNotificationItem,
  DriverProfileData,
  DriverVehicleItem,
  SupportTicketItem,
} from "../types/driver";

type MorePage = "menu" | "profile" | "vehicle" | "notifications" | "settings" | "support" | "safety";
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const supportCategories = ["Ride issue", "Payout question", "Profile and documents", "Safety"];

export function MoreScreen({
  theme,
  busy,
  profile,
  vehicles,
  notifications,
  supportTickets,
  preferences,
  activeRideId,
  openNotifications,
  appVersion,
  onLogout,
  onOpenRegistration,
  onUpdateProfile,
  onActivateVehicle,
  onUpdatePreferences,
  onMarkNotificationRead,
  onSubmitSupport,
  onTriggerSos,
}: {
  theme: ThemeTokens;
  busy: boolean;
  profile: DriverProfileData;
  vehicles: DriverVehicleItem[];
  notifications: DriverNotificationItem[];
  supportTickets: SupportTicketItem[];
  preferences: AppPreferences;
  activeRideId?: string | null;
  openNotifications: boolean;
  appVersion: string;
  onLogout: () => Promise<void>;
  onOpenRegistration: () => void;
  onUpdateProfile: (updates: { fullName: string; city: string; email?: string }) => Promise<void>;
  onActivateVehicle: (vehicleId: string) => Promise<void>;
  onUpdatePreferences: (updates: Partial<AppPreferences>) => Promise<void>;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
  onSubmitSupport: (category: string, message: string) => Promise<void>;
  onTriggerSos: () => Promise<void>;
}) {
  const [page, setPage] = useState<MorePage>(openNotifications ? "notifications" : "menu");
  const [fullName, setFullName] = useState(profile.fullName);
  const [city, setCity] = useState(profile.city);
  const [email, setEmail] = useState(profile.email || "");
  const [category, setCategory] = useState(supportCategories[0]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (openNotifications) setPage("notifications");
  }, [openNotifications]);

  useEffect(() => {
    if (page === "menu") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setPage("menu");
      return true;
    });
    return () => sub.remove();
  }, [page]);

  useEffect(() => {
    setFullName(profile.fullName);
    setCity(profile.city);
    setEmail(profile.email || "");
  }, [profile.fullName, profile.city, profile.email]);

  const { t, formatDateTime, formatNumber } = useLocalization();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const confirmLogout = () => {
    Alert.alert(t("account.logoutTitle"), t("account.logoutMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("account.logout"), style: "destructive", onPress: () => void onLogout() },
    ]);
  };

  if (page !== "menu") {
    const titleMap: Record<Exclude<MorePage, "menu">, string> = {
      profile: t("account.profile"),
      vehicle: t("account.vehicle"),
      notifications: t("account.notifications"),
      settings: t("account.preferences"),
      support: t("account.support"),
      safety: t("account.safety"),
    };

    return (
      <Screen theme={theme} contentStyle={{ paddingTop: spacing.lg, paddingBottom: 116 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: spacing.xs }}>
          <IconButton
            icon="arrow-left"
            label={t("common.back")}
            theme={theme}
            onPress={() => setPage("menu")}
          />
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 24, lineHeight: 28, flex: 1 }}>
            {titleMap[page]}
          </Text>
        </View>

        {page === "profile" ? (
          <>
            <Panel theme={theme}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: radius.pill,
                    backgroundColor: theme.selection.background,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialCommunityIcons name="account" size={30} color={theme.selection.foreground} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 18 }}>
                    {profile.fullName}
                  </Text>
                  <Muted theme={theme}>{profile.phone}</Muted>
                </View>
                <Badge
                  label={profile.kycStatus.toUpperCase()}
                  theme={theme}
                  tone={profile.kycStatus === "approved" ? "success" : profile.kycStatus === "rejected" ? "error" : "warning"}
                />
              </View>
              <Field label={t("account.fullName")} theme={theme} value={fullName} onChangeText={setFullName} />
              <Field label={t("account.city")} theme={theme} value={city} onChangeText={setCity} />
              <Field label="Email" theme={theme} value={email} onChangeText={setEmail} keyboardType="email-address" />
              <ActionButton
                label={t("common.saveChanges")}
                icon="content-save-outline"
                theme={theme}
                loading={busy}
                onPress={() =>
                  void onUpdateProfile({
                    fullName: fullName.trim(),
                    city: city.trim(),
                    email: email.trim() || undefined,
                  })
                }
              />
            </Panel>
            <Panel theme={theme}>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
                {t("account.performance")}
              </Text>
              <ProfileRow
                label={t("account.rating")}
                value={`★ ${formatNumber(profile.rating || 5, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                theme={theme}
              />
              <ProfileRow label={t("account.completedRides")} value={formatNumber(profile.completedRides)} theme={theme} />
              <ProfileRow label={t("account.acceptanceRate")} value={`${formatNumber(profile.acceptanceRate)}%`} theme={theme} />
              <ProfileRow label={t("account.cancellationRate")} value={`${formatNumber(profile.cancellationRate)}%`} theme={theme} />
              <ProfileRow label="Region" value={profile.serviceRegionSlug || "-"} theme={theme} />
            </Panel>
          </>
        ) : null}

        {page === "vehicle" ? (
          <Panel theme={theme}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
              Registered Vehicles ({vehicles.length})
            </Text>
            {vehicles.length > 0 ? (
              vehicles.map((v) => {
                const isActive = profile.activeVehicleId === v.id || v.active;
                return (
                  <View key={v.id} style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 6 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ color: theme.text, fontFamily: fontFamily.bold }}>
                        {v.makeModel} · {v.plateNumber}
                      </Text>
                      <Badge
                        label={v.inspectionStatus.toUpperCase()}
                        theme={theme}
                        tone={v.inspectionStatus === "approved" ? "success" : v.inspectionStatus === "rejected" ? "error" : "warning"}
                      />
                    </View>
                    <Muted theme={theme}>
                      {v.categorySlug} · {v.color} {isActive ? "· ACTIVE" : ""}
                    </Muted>
                    {v.inspectionStatus === "approved" && !isActive ? (
                      <ActionButton
                        label="Set Active Vehicle"
                        compact
                        variant="outline"
                        theme={theme}
                        loading={busy}
                        onPress={() => void onActivateVehicle(v.id)}
                      />
                    ) : null}
                  </View>
                );
              })
            ) : (
              <Muted theme={theme}>No vehicles registered yet.</Muted>
            )}
            <ActionButton
              label="Register Vehicle / Upload Documents"
              icon="file-document-outline"
              theme={theme}
              onPress={onOpenRegistration}
            />
          </Panel>
        ) : null}

        {page === "notifications" ? (
          <Panel theme={theme}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
              {t("account.notifications")} ({unreadCount} unread)
            </Text>
            {notifications.length > 0 ? (
              notifications.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => !item.read && void onMarkNotificationRead(item.id)}
                  style={{
                    borderTopWidth: 1,
                    borderColor: theme.border,
                    paddingVertical: 12,
                    flexDirection: "row",
                    gap: 12,
                  }}
                >
                  <MaterialCommunityIcons
                    name={item.read ? "check-circle-outline" : "bell-badge-outline"}
                    size={22}
                    color={item.read ? theme.muted : theme.primary}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                      {item.title}
                    </Text>
                    <Muted theme={theme}>{item.message}</Muted>
                    <Text style={{ color: theme.muted, fontFamily: fontFamily.regular, fontSize: 12 }}>
                      {formatDateTime(item.createdAt)}
                    </Text>
                  </View>
                </Pressable>
              ))
            ) : (
              <Muted theme={theme}>{t("account.noNotifications")}</Muted>
            )}
          </Panel>
        ) : null}

        {page === "settings" ? (
          <Panel theme={theme}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
              {t("account.appearance")}
            </Text>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {(
                [
                  ["system", t("account.system")],
                  ["light", t("account.light")],
                  ["dark", t("account.dark")],
                ] as const
              ).map(([mode, label]) => (
                <OptionChip
                  key={mode}
                  label={label}
                  selected={preferences.themePreference === mode}
                  theme={theme}
                  onPress={() => void onUpdatePreferences({ themePreference: mode })}
                />
              ))}
            </View>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17, marginTop: 8 }}>
              {t("account.language")}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(
                [
                  ["en", "English"],
                  ["te", "తెలుగు"],
                  ["hi", "हिन्दी"],
                  ["ta", "தமிழ்"],
                  ["kn", "ಕನ್ನಡ"],
                ] as Array<[LanguageCode, string]>
              ).map(([code, label]) => (
                <OptionChip
                  key={code}
                  label={label}
                  selected={preferences.language === code}
                  theme={theme}
                  minWidth={88}
                  onPress={() => void onUpdatePreferences({ language: code })}
                />
              ))}
            </View>
          </Panel>
        ) : null}

        {page === "support" ? (
          <>
            <Panel theme={theme}>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
                {t("account.support")}
              </Text>
              <Muted theme={theme}>Support requests are stored in LaSO Operations and reviewed by our team.</Muted>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {supportCategories.map((item) => (
                  <OptionChip
                    key={item}
                    label={item}
                    selected={category === item}
                    theme={theme}
                    onPress={() => setCategory(item)}
                  />
                ))}
              </View>
              <Field
                label={t("account.issueDetails")}
                theme={theme}
                value={message}
                onChangeText={setMessage}
                placeholder={t("account.issuePlaceholder")}
                multiline
              />
              <ActionButton
                label="Submit Support Ticket"
                icon="message-text-outline"
                theme={theme}
                loading={busy}
                disabled={!message.trim()}
                onPress={() => {
                  const text = message.trim();
                  if (!text) return;
                  void onSubmitSupport(category, text).then(() => setMessage(""));
                }}
              />
            </Panel>
            {supportTickets.length > 0 ? (
              <Panel theme={theme}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
                  Recent Support Tickets
                </Text>
                {supportTickets.map((ticket) => (
                  <View key={ticket.id} style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 4 }}>
                    <Text style={{ color: theme.text, fontFamily: fontFamily.bold }}>
                      {ticket.subject} · {ticket.status.toUpperCase()}
                    </Text>
                    <Muted theme={theme}>{ticket.description}</Muted>
                  </View>
                ))}
              </Panel>
            ) : null}
          </>
        ) : null}

        {page === "safety" ? (
          <Panel theme={theme}>
            <MaterialCommunityIcons name="shield-alert-outline" size={32} color={theme.warning} />
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 18 }}>
              {t("account.safety")}
            </Text>
            <Muted theme={theme}>
              {activeRideId
                ? "Triggering Emergency SOS immediately alerts LaSO Operations with your current GPS coordinates."
                : "SOS incidents can be raised directly during an active trip. In immediate danger, call local emergency services."}
            </Muted>
            <ActionButton
              label="Trigger Safety SOS Alert"
              icon="shield-alert-outline"
              variant="danger"
              theme={theme}
              loading={busy}
              disabled={!activeRideId}
              onPress={() => void onTriggerSos()}
            />
          </Panel>
        ) : null}
      </Screen>
    );
  }

  const menuSections: Array<{
    title: string;
    rows: Array<{
      icon: IconName;
      title: string;
      description: string;
      onPress: () => void;
      badge?: string;
      tone?: "default" | "danger";
    }>;
  }> = [
    {
      title: t("account.section"),
      rows: [
        { icon: "account-circle-outline", title: t("account.profile"), description: profile.fullName, onPress: () => setPage("profile") },
        { icon: "car-outline", title: t("account.vehicle"), description: `${vehicles.length} vehicle(s)`, onPress: () => setPage("vehicle") },
        { icon: "file-check-outline", title: t("account.documents"), description: `Status: ${profile.kycStatus}`, onPress: onOpenRegistration },
        {
          icon: "bell-outline",
          title: t("account.notifications"),
          description: t("account.notificationsDescription"),
          badge: unreadCount > 0 ? String(unreadCount) : undefined,
          onPress: () => setPage("notifications"),
        },
      ],
    },
    {
      title: t("account.preferencesSupport"),
      rows: [
        { icon: "tune-variant", title: t("account.preferences"), description: t("account.preferencesDescription"), onPress: () => setPage("settings") },
        { icon: "lifebuoy", title: t("account.support"), description: t("account.supportDescription"), onPress: () => setPage("support") },
        { icon: "shield-alert-outline", title: t("account.safety"), description: t("account.safetyDescription"), onPress: () => setPage("safety") },
      ],
    },
    {
      title: t("account.session"),
      rows: [
        { icon: "logout", title: t("account.logout"), description: t("account.logoutDescription"), tone: "danger", onPress: confirmLogout },
      ],
    },
  ];

  return (
    <Screen theme={theme} contentStyle={{ paddingTop: spacing.lg, paddingBottom: 116 }}>
      <Heading title={t("account.title")} subtitle={t("account.subtitle")} theme={theme} />
      {menuSections.map((section) => (
        <View key={section.title} style={{ gap: spacing.xs }}>
          <Text style={{ color: theme.muted, fontFamily: fontFamily.medium, fontSize: 12, paddingHorizontal: 4 }}>
            {section.title}
          </Text>
          <Panel theme={theme} style={{ padding: 0, overflow: "hidden" }}>
            {section.rows.map((row, idx) => (
              <Pressable
                key={row.title}
                onPress={row.onPress}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 14,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radius.sm,
                    backgroundColor: row.tone === "danger" ? `${theme.error}18` : theme.background,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialCommunityIcons
                    name={row.icon}
                    size={21}
                    color={row.tone === "danger" ? theme.error : theme.primary}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      color: row.tone === "danger" ? theme.error : theme.text,
                      fontFamily: fontFamily.medium,
                      fontSize: 15,
                    }}
                  >
                    {row.title}
                  </Text>
                  <Muted theme={theme}>{row.description}</Muted>
                </View>
                {row.badge ? (
                  <Badge label={row.badge} theme={theme} tone="information" />
                ) : (
                  <MaterialCommunityIcons name="chevron-right" size={22} color={theme.muted} />
                )}
              </Pressable>
            ))}
          </Panel>
        </View>
      ))}
      <Text style={{ color: theme.muted, textAlign: "center", fontFamily: fontFamily.regular, fontSize: 11 }}>
        LaSO Driver · v{appVersion}
      </Text>
    </Screen>
  );
}

function OptionChip({
  label,
  selected,
  theme,
  minWidth,
  onPress,
}: {
  label: string;
  selected: boolean;
  theme: ThemeTokens;
  minWidth?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth,
        minHeight: 44,
        borderWidth: 1,
        borderColor: selected ? theme.selection.foreground : theme.border,
        borderRadius: radius.sm,
        backgroundColor: selected ? theme.selection.background : theme.surface,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.sm,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text
        style={{
          color: selected ? theme.selection.foreground : theme.text,
          fontFamily: fontFamily.medium,
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ProfileRow({ label, value, theme }: { label: string; value: string; theme: ThemeTokens }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
      <Text style={{ color: theme.muted, fontFamily: fontFamily.regular, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13, flexShrink: 1, textAlign: "right" }}>
        {value}
      </Text>
    </View>
  );
}
