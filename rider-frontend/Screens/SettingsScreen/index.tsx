import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing } from "@/utils/scalingUtils";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";
import {
  deleteSavedPlace,
  fetchSavedPlaces,
  SavedPlaceItem,
  SavedPlaceLabel,
  upsertSavedPlace,
} from "@/src/services/savedPlacesService";
import { MapLocation } from "@/src/services/maps/mapTypes";
import { useToast } from "@/utilities";

const PRESET_NAMES = ["Home", "Office", "College"] as const;

const iconForPlace = (
  place: Pick<SavedPlaceItem, "label" | "customName">,
): "home-outline" | "briefcase-outline" | "school-outline" | "star-outline" => {
  const normalized = place.customName.trim().toLowerCase();
  if (place.label === "home" || normalized === "home") return "home-outline";
  if (place.label === "work" || normalized === "office" || normalized === "work") {
    return "briefcase-outline";
  }
  if (normalized.includes("college") || normalized.includes("school")) {
    return "school-outline";
  }
  return "star-outline";
};

const SettingsScreen = () => {
  const navigation = useNavigation<any>();
  const { mode, colors } = useAppTheme();
  const { locale, translations } = useLocalization();
  const { showToast } = useToast();
  const [preferences, setPreferences] = useState(
    LocalSimulationService.getSnapshot().profileData.notificationPreferences,
  );
  const [favouritePlaces, setFavouritePlaces] = useState<SavedPlaceItem[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);

  // Favourite place editor state
  const [editorVisible, setEditorVisible] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | undefined>(undefined);
  const [editingOriginalLabel, setEditingOriginalLabel] = useState<SavedPlaceLabel | undefined>(undefined);
  const [placeName, setPlaceName] = useState("");
  const [selectedLocation, setSelectedLocation] = useState<MapLocation | null>(null);
  const [savingPlace, setSavingPlace] = useState(false);

  const loadFavourites = useCallback(async () => {
    setPlacesLoading(true);
    try {
      const items = await fetchSavedPlaces();
      setFavouritePlaces(items);
    } finally {
      setPlacesLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadFavourites();
    }, [loadFavourites]),
  );

  useEffect(() => {
    setPreferences(LocalSimulationService.getSnapshot().profileData.notificationPreferences);
  }, []);

  const togglePreference = (key: keyof typeof preferences) => {
    const updated = { ...preferences, [key]: !preferences[key] };
    LocalSimulationService.updateProfileData({ notificationPreferences: updated });
    setPreferences(updated);
  };

  const openAddPlace = () => {
    setEditingPlaceId(undefined);
    setEditingOriginalLabel(undefined);
    setPlaceName("");
    setSelectedLocation(null);
    setEditorVisible(true);
  };

  const openEditPlace = (item: SavedPlaceItem) => {
    setEditingPlaceId(item.id);
    setEditingOriginalLabel(item.label);
    setPlaceName(item.customName);
    setSelectedLocation({
      latitude: item.latitude,
      longitude: item.longitude,
      address: item.addressText,
      name: item.customName,
      source: "saved",
    });
    setEditorVisible(true);
  };

  const openMapPickerForFavourite = () => {
    setEditorVisible(false);
    navigation.navigate(ScreenRouteNames.SELECT_ON_MAP, {
      isSourceActive: false,
      latitude: selectedLocation?.latitude,
      longitude: selectedLocation?.longitude,
      address: selectedLocation?.address,
      name: selectedLocation?.name,
      onLocationSelect: (loc: MapLocation) => {
        setSelectedLocation(loc);
        setEditorVisible(true);
      },
    });
  };

  const handleSaveFavourite = async () => {
    const trimmedName = placeName.trim();
    if (!trimmedName) {
      showToast("warn", "Enter a name such as Home, Office, or College.");
      return;
    }
    if (!selectedLocation?.address) {
      showToast("warn", "Select a location using search or the map.");
      return;
    }

    const lower = trimmedName.toLowerCase();
    const hasExistingHome = favouritePlaces.some(
      (p) => p.label === "home" && p.id !== editingPlaceId,
    );
    const hasExistingWork = favouritePlaces.some(
      (p) => p.label === "work" && p.id !== editingPlaceId,
    );

    let resolvedLabel: SavedPlaceLabel = "custom";
    if (editingOriginalLabel && editingPlaceId) {
      if (editingOriginalLabel === "home" && lower === "home" && !hasExistingHome) {
        resolvedLabel = "home";
      } else if (
        editingOriginalLabel === "work" &&
        (lower === "work" || lower === "office") &&
        !hasExistingWork
      ) {
        resolvedLabel = "work";
      } else {
        resolvedLabel = "custom";
      }
    } else if (lower === "home" && !hasExistingHome) {
      resolvedLabel = "home";
    } else if ((lower === "work" || lower === "office") && !hasExistingWork) {
      resolvedLabel = "work";
    }

    setSavingPlace(true);
    try {
      const saved = await upsertSavedPlace({
        id: editingPlaceId,
        label: resolvedLabel,
        customName: trimmedName,
        addressText: selectedLocation.address,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
      });
      setFavouritePlaces((prev) => [
        saved,
        ...prev.filter((item) => item.id !== saved.id),
      ]);
      setEditorVisible(false);
      showToast("success", `"${saved.customName}" saved to Favourite Places.`);
    } catch (error: any) {
      showToast("error", error?.message || "Unable to save favourite place.");
    } finally {
      setSavingPlace(false);
    }
  };

  const confirmDeletePlace = (item: SavedPlaceItem) => {
    Alert.alert(
      "Delete favourite place?",
      `Remove "${item.customName}" from your saved places?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteSavedPlace(item.id);
              setFavouritePlaces((prev) => prev.filter((p) => p.id !== item.id));
              showToast("success", "Favourite place removed.");
            } catch (error: any) {
              showToast("error", error?.message || "Unable to delete place.");
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title={translations.settings} />

        {/* Favourite Places Section */}
        <View style={styles.sectionHeaderRow}>
          <ThemedText style={[styles.sectionTitle, { color: colors.text, marginTop: 12, marginBottom: 0 }]}>
            Favourite Places
          </ThemedText>
          <TouchableOpacity
            style={[styles.addPlaceButton, { backgroundColor: colors.tokens.action.primary }]}
            onPress={openAddPlace}
            accessibilityRole="button"
            accessibilityLabel="Add favourite place"
          >
            <Ionicons name="add" size={18} color={colors.tokens.action.onPrimary} />
            <ThemedText
              style={[styles.addPlaceText, { color: colors.tokens.action.onPrimary }]}
              fontWeight="semibold"
            >
              Add
            </ThemedText>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.favouritesCard,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
        >
          {placesLoading && favouritePlaces.length === 0 ? (
            <View style={styles.emptyFavBox}>
              <ActivityIndicator size="small" color={colors.primary} />
              <ThemedText style={{ color: colors.secondary_gray, marginTop: 6 }}>
                Loading favourite places...
              </ThemedText>
            </View>
          ) : favouritePlaces.length === 0 ? (
            <View style={styles.emptyFavBox}>
              <Ionicons name="star-outline" size={24} color={colors.secondary_gray} />
              <ThemedText style={[styles.emptyFavText, { color: colors.secondary_gray }]}>
                Add Home, Office, College, or frequent stops for one-tap pickup and drop selection.
              </ThemedText>
            </View>
          ) : (
            favouritePlaces.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.favouriteRow,
                  idx < favouritePlaces.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.liteGray,
                  },
                ]}
              >
                <View style={[styles.favIconWrap, { backgroundColor: colors.surfaceSecondary }]}>
                  <Ionicons name={iconForPlace(item)} size={20} color={colors.primary} />
                </View>
                <View style={styles.favCopy}>
                  <ThemedText style={[styles.favName, { color: colors.text }]} fontWeight="semibold">
                    {item.customName}
                  </ThemedText>
                  <ThemedText
                    style={[styles.favAddress, { color: colors.secondary_gray }]}
                    numberOfLines={2}
                  >
                    {item.addressText}
                  </ThemedText>
                </View>
                <TouchableOpacity
                  onPress={() => openEditPlace(item)}
                  style={styles.iconActionBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.customName}`}
                >
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => confirmDeletePlace(item)}
                  style={styles.iconActionBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.customName}`}
                >
                  <Ionicons
                    name="trash-outline"
                    size={20}
                    color={colors.tokens.semantic.error.foreground}
                  />
                </TouchableOpacity>
              </View>
            ))
          )}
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

      {/* Add / Edit Favourite Place Modal */}
      <Modal
        visible={editorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditorVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.subtle,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <ThemedText style={[styles.modalTitle, { color: colors.text }]} fontWeight="semibold">
                {editingPlaceId ? "Edit Favourite Place" : "Add Favourite Place"}
              </ThemedText>
              <TouchableOpacity
                onPress={() => setEditorVisible(false)}
                accessibilityLabel="Close modal"
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ThemedText style={[styles.fieldLabel, { color: colors.text }]} fontWeight="medium">
              Place name
            </ThemedText>
            <View style={styles.presetRow}>
              {PRESET_NAMES.map((preset) => {
                const selected = placeName.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <TouchableOpacity
                    key={preset}
                    onPress={() => setPlaceName(preset)}
                    style={[
                      styles.presetChip,
                      {
                        borderColor: selected ? colors.tokens.action.primary : colors.border,
                        backgroundColor: selected
                          ? colors.tokens.selection.background
                          : colors.surfaceSecondary,
                      },
                    ]}
                  >
                    <ThemedText
                      style={{
                        color: selected ? colors.tokens.selection.foreground : colors.text,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {preset}
                    </ThemedText>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={placeName}
              onChangeText={setPlaceName}
              placeholder="e.g. Home, Office, College"
              placeholderTextColor={colors.secondary_gray}
              style={[
                styles.modalInput,
                {
                  backgroundColor:
                    mode === "dark" ? colors.surfaceSecondary : colors.background,
                  borderColor: colors.tokens.border.control,
                  color: colors.text,
                },
              ]}
            />

            <ThemedText style={[styles.fieldLabel, { color: colors.text }]} fontWeight="medium">
              Location
            </ThemedText>
            <TouchableOpacity
              onPress={openMapPickerForFavourite}
              style={[
                styles.mapPickerBtn,
                {
                  backgroundColor:
                    mode === "dark" ? colors.surfaceSecondary : colors.background,
                  borderColor: colors.tokens.border.control,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Search or choose location on map"
            >
              <Ionicons name="map-outline" size={20} color={colors.primary} />
              <ThemedText
                style={[
                  styles.mapPickerText,
                  { color: selectedLocation?.address ? colors.text : colors.secondary_gray },
                ]}
                numberOfLines={2}
              >
                {selectedLocation?.address || "Search address or choose on map"}
              </ThemedText>
              <Ionicons name="chevron-forward" size={18} color={colors.secondary_gray} />
            </TouchableOpacity>

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setEditorVisible(false)}
                style={[
                  styles.modalBtn,
                  { borderColor: colors.border, borderWidth: 1, backgroundColor: colors.surfaceSecondary },
                ]}
                disabled={savingPlace}
              >
                <ThemedText style={{ color: colors.text, fontWeight: "600" }}>Cancel</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void handleSaveFavourite()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: colors.tokens.action.primary },
                ]}
                disabled={savingPlace}
              >
                {savingPlace ? (
                  <ActivityIndicator size="small" color={colors.tokens.action.onPrimary} />
                ) : (
                  <ThemedText style={{ color: colors.tokens.action.onPrimary, fontWeight: "700" }}>
                    Save Place
                  </ThemedText>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingBottom: ResponsiveSpacing.large,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
  },
  addPlaceButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addPlaceText: {
    fontSize: 13,
  },
  favouritesCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: ResponsiveSpacing.small,
  },
  emptyFavBox: {
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 8,
    gap: 6,
  },
  emptyFavText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  favouriteRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 10,
  },
  favIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  favCopy: {
    flex: 1,
  },
  favName: {
    fontSize: 15,
  },
  favAddress: {
    fontSize: 13,
    marginTop: 2,
  },
  iconActionBtn: {
    padding: 6,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11, 20, 32, 0.55)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
  },
  fieldLabel: {
    fontSize: 14,
    marginTop: 4,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 15,
  },
  mapPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 54,
  },
  mapPickerText: {
    flex: 1,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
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
