import React, { useCallback, useState } from "react";
import { FlatList, StyleSheet, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { getReq, patchReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const NotificationsScreen = () => {
  const { colors } = useAppTheme();
  const [notifications, setNotifications] = useState<any[]>(
    LASO_SIMULATION_MODE ? LocalSimulationService.getSnapshot().notifications : [],
  );

  const refresh = useCallback(() => {
    if (LASO_SIMULATION_MODE) {
      setNotifications(LocalSimulationService.getSnapshot().notifications);
      return;
    }
    void getReq({ url: "notifications" })
      .then((res) => {
        const list = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
        setNotifications(
          list.map((n: any) => ({
            id: String(n.id || n._id),
            title: String(n.title || "Update"),
            body: String(n.body || n.message || ""),
            read: Boolean(n.isRead ?? n.read),
            createdAt: n.createdAt || Date.now(),
          })),
        );
      })
      .catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const openNotification = async (id: string) => {
    if (LASO_SIMULATION_MODE) {
      LocalSimulationService.markNotificationRead(id);
      refresh();
      return;
    }
    setNotifications((prev) => prev.map((item) => (String(item.id) === id ? { ...item, read: true } : item)));
    await patchReq({ url: `notifications/${id}/read`, data: {} }).catch(() => {});
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Notifications" />
        {notifications.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="notifications-outline" size={38} color={colors.secondary_gray} />
            <ThemedText style={styles.emptyTitle}>You're all caught up</ThemedText>
            <ThemedText style={[styles.secondary, { color: colors.secondary_gray }]}>
              Ride and delivery updates will appear here.
            </ThemedText>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => openNotification(String(item.id))}
                style={[
                  styles.card,
                  {
                    backgroundColor: item.read ? colors.surfaceSecondary : colors.primaryLight,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.icon}>
                  <Ionicons name="notifications" size={20} color={colors.primary} />
                </View>
                <View style={styles.copy}>
                  <ThemedText style={styles.title} fontWeight="semibold">{item.title}</ThemedText>
                  <ThemedText style={[styles.secondary, { color: colors.secondary_gray }]}>{item.body}</ThemedText>
                  <ThemedText style={[styles.timestamp, { color: colors.secondary_gray }]}>
                    {new Date(item.createdAt).toLocaleString()}
                  </ThemedText>
                </View>
                {!item.read && <View style={[styles.unread, { backgroundColor: colors.primary }]} />}
              </TouchableOpacity>
            )}
          />
        )}
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  list: { paddingBottom: ResponsiveSpacing.large },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    padding: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
  },
  icon: { width: 34, paddingTop: 2 },
  copy: { flex: 1 },
  title: { fontSize: ResponsiveFontSizes.medium },
  secondary: { fontSize: ResponsiveFontSizes.small, lineHeight: 20, marginTop: 4 },
  timestamp: { fontSize: ResponsiveFontSizes.tiny, lineHeight: 17, marginTop: ResponsiveSpacing.small },
  unread: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: ResponsiveSpacing.large },
  emptyTitle: { fontSize: ResponsiveFontSizes.medium, marginTop: ResponsiveSpacing.medium, fontWeight: "600" },
});

export default NotificationsScreen;
