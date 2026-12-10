import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ThemedText } from "@/components/ThemedText";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";
import { normalizeHeight, normalizeWidth } from "@/utils/scalingUtils";
import {
  COUNTRY_PHONE_OPTIONS,
  FREQUENT_COUNTRY_ISO2,
  getCountryByIso2,
  getMaxDigitsForCountry,
  normalizePhoneInput,
} from "@/src/services/phone/countryPhoneService";
import type { CountryPhoneOption } from "@/src/services/phone/countryPhoneService";

interface InternationalPhoneInputProps {
  value: string;
  countryIso2: string;
  onChangeText: (value: string) => void;
  onCountryChange: (isoAlpha2: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  allowedIsoCodes?: readonly string[];
}

const InternationalPhoneInput = ({
  value,
  countryIso2,
  onChangeText,
  onCountryChange,
  placeholder,
  accessibilityLabel,
  allowedIsoCodes,
}: InternationalPhoneInputProps) => {
  const { colors } = useAppTheme();
  const { translations } = useLocalization();
  const [isCountryPickerVisible, setCountryPickerVisible] = useState(false);
  const [query, setQuery] = useState("");
  const allowedSet = useMemo(
    () =>
      allowedIsoCodes
        ? new Set(allowedIsoCodes.map((c) => c.toUpperCase()))
        : null,
    [allowedIsoCodes],
  );
  const selectedCountry = useMemo(() => {
    const upper = countryIso2.toUpperCase();
    if (allowedSet && !allowedSet.has(upper)) {
      const firstAllowed = Array.from(allowedSet)[0] || "BT";
      return getCountryByIso2(firstAllowed) || getCountryByIso2("BT")!;
    }
    return getCountryByIso2(upper) || getCountryByIso2("BT")!;
  }, [allowedSet, countryIso2]);
  const maxLength = allowedSet
    ? getMaxDigitsForCountry(selectedCountry.isoAlpha2)
    : undefined;
  const isCompactList = Boolean(allowedIsoCodes && allowedIsoCodes.length <= 4);

  const sections = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const queryDigits = normalizedQuery.replace(/\D/g, "");
    const filteredCountries = COUNTRY_PHONE_OPTIONS.filter((country) => {
      if (allowedSet && !allowedSet.has(country.isoAlpha2.toUpperCase())) {
        return false;
      }
      if (!normalizedQuery) return true;
      const searchable = [
        country.name,
        country.isoAlpha2,
        country.isoAlpha3 || "",
        country.callingCode,
        ...country.dialingPrefixes,
      ]
        .join(" ")
        .toLocaleLowerCase();
      const searchableDigits = searchable.replace(/\D/g, "");
      return (
        searchable.includes(normalizedQuery) ||
        (!!queryDigits && searchableDigits.includes(queryDigits))
      );
    });
    const frequentCodes = new Set<string>(FREQUENT_COUNTRY_ISO2);
    const frequent = filteredCountries
      .filter((country) => frequentCodes.has(country.isoAlpha2))
      .sort((left, right) => {
        return (
          FREQUENT_COUNTRY_ISO2.indexOf(
            left.isoAlpha2 as (typeof FREQUENT_COUNTRY_ISO2)[number],
          ) -
          FREQUENT_COUNTRY_ISO2.indexOf(
            right.isoAlpha2 as (typeof FREQUENT_COUNTRY_ISO2)[number],
          )
        );
      });
    const allCountries = filteredCountries
      .filter((country) => !frequentCodes.has(country.isoAlpha2))
      .sort((left, right) => left.name.localeCompare(right.name));

    if (isCompactList) {
      return [
        {
          title: "",
          data: [...frequent, ...allCountries],
        },
      ].filter((section) => section.data.length > 0);
    }

    return [
      {
        title: translations.frequentlyUsedCountries || "Frequently used",
        data: frequent,
      },
      {
        title: translations.allCountriesAndTerritories || "All countries and territories",
        data: allCountries,
      },
    ].filter((section) => section.data.length > 0);
  }, [allowedSet, isCompactList, query, translations.allCountriesAndTerritories, translations.frequentlyUsedCountries]);

  const closeCountryPicker = () => {
    setCountryPickerVisible(false);
    setQuery("");
  };

  const selectCountry = (country: CountryPhoneOption) => {
    if (country.status !== "active") return;
    onCountryChange(country.isoAlpha2);
    if (allowedSet) {
      const limit = getMaxDigitsForCountry(country.isoAlpha2);
      const digits = value.replace(/\D/g, "");
      const clamped = limit ? digits.slice(0, limit) : digits;
      if (clamped !== value) {
        onChangeText(clamped);
      }
    }
    closeCountryPicker();
  };

  const updatePhoneNumber = (text: string) => {
    const normalized = normalizePhoneInput(text, selectedCountry.isoAlpha2, allowedIsoCodes);
    if (normalized.countryIso2 !== selectedCountry.isoAlpha2) {
      onCountryChange(normalized.countryIso2);
    }
    onChangeText(normalized.nationalNumber);
  };

  const renderCountry = ({ item }: { item: CountryPhoneOption }) => {
    const isSelected = item.isoAlpha2 === selectedCountry.isoAlpha2;
    const isUnavailable = item.status !== "active";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isUnavailable, selected: isSelected }}
        disabled={isUnavailable}
        onPress={() => selectCountry(item)}
        style={[
          styles.countryRow,
          { borderBottomColor: colors.border },
          isUnavailable && styles.unavailableCountry,
        ]}
      >
        <ThemedText style={styles.countryFlag}>{item.flag}</ThemedText>
        <View style={styles.countryDetails}>
          <ThemedText style={[styles.countryName, { color: colors.text }]}>
            {item.name}
          </ThemedText>
          <ThemedText style={[styles.countryCodes, { color: colors.secondary_gray }]}>
            {item.isoAlpha2}
            {item.isoAlpha3 ? ` · ${item.isoAlpha3}` : ""}
          </ThemedText>
          {isUnavailable ? (
            <ThemedText style={[styles.countryStatus, { color: colors.secondary_gray }]}>
              {item.status === "obsolete"
                ? translations.obsoleteCountryCode || "Obsolete dialing code"
                : translations.noMobileService || "No mobile-number service"}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText style={[styles.countryCallingCode, { color: colors.text }]}>
          {item.callingCode}
        </ThemedText>
        {isSelected ? (
          <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
        ) : null}
      </Pressable>
    );
  };

  return (
    <>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: colors.surfaceSecondary, borderColor: colors.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${translations.selectCountry || "Select country"}: ${selectedCountry.name} ${selectedCountry.callingCode}`}
          onPress={() => setCountryPickerVisible(true)}
          style={[styles.countryButton, { borderRightColor: colors.border }]}
        >
          <ThemedText style={styles.inlineFlag}>{selectedCountry.flag}</ThemedText>
          <ThemedText style={[styles.inlineCallingCode, { color: colors.text }]}>
            {selectedCountry.callingCode}
          </ThemedText>
          <Ionicons name="chevron-down" size={16} color={colors.secondary_gray} />
        </Pressable>
        <TextInput
          accessibilityLabel={accessibilityLabel || translations.mobileNumber || "Mobile number"}
          value={value}
          onChangeText={updatePhoneNumber}
          placeholder={placeholder || translations.mobileNumber || "Mobile number"}
          placeholderTextColor={colors.secondary_gray}
          keyboardType={allowedSet ? "number-pad" : "phone-pad"}
          maxLength={maxLength}
          textContentType="telephoneNumber"
          autoComplete="tel"
          style={[styles.phoneInput, { color: colors.text }]}
        />
      </View>

      <Modal
        visible={isCountryPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCountryPicker}
      >
        <View style={styles.modalBackdrop}>
          <SafeAreaView
            style={[styles.modalContent, { backgroundColor: colors.background }]}
          >
            <View style={styles.modalHeader}>
              <ThemedText style={[styles.modalTitle, { color: colors.text }]}>
                {translations.selectCountry || "Select country"}
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translations.close || "Close"}
                onPress={closeCountryPicker}
                hitSlop={8}
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            {!isCompactList ? (
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border },
                ]}
              >
                <Ionicons name="search" size={19} color={colors.secondary_gray} />
                <TextInput
                  accessibilityLabel={translations.searchCountry || "Search by country, code, or ISO"}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={translations.searchCountry || "Search by country, code, or ISO"}
                  placeholderTextColor={colors.secondary_gray}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.searchInput, { color: colors.text }]}
                />
              </View>
            ) : null}
            <SectionList
              sections={sections}
              keyExtractor={(item) => item.isoAlpha2}
              renderItem={renderCountry}
              renderSectionHeader={({ section }) =>
                section.title ? (
                  <ThemedText
                    style={[styles.sectionTitle, { color: colors.secondary_gray }]}
                  >
                    {section.title}
                  </ThemedText>
                ) : null
              }
              keyboardShouldPersistTaps="handled"
              stickySectionHeadersEnabled={false}
              ListEmptyComponent={
                <ThemedText style={[styles.emptyText, { color: colors.secondary_gray }]}>
                  {translations.noCountriesFound || "No countries found"}
                </ThemedText>
              }
            />
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  inputRow: {
    minHeight: normalizeHeight(54),
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  countryButton: {
    minHeight: normalizeHeight(52),
    flexDirection: "row",
    alignItems: "center",
    borderRightWidth: 1,
    paddingHorizontal: normalizeWidth(10),
    gap: normalizeWidth(5),
  },
  inlineFlag: { fontSize: normalizeWidth(20) },
  inlineCallingCode: { fontSize: 16, fontWeight: "600" },
  phoneInput: {
    flex: 1,
    minHeight: normalizeHeight(52),
    paddingHorizontal: normalizeWidth(12),
    fontSize: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: normalizeWidth(18),
    paddingVertical: normalizeHeight(20),
  },
  modalContent: {
    maxHeight: "92%",
    borderRadius: normalizeWidth(20),
    paddingHorizontal: normalizeWidth(16),
    paddingTop: normalizeHeight(12),
    overflow: "hidden",
  },
  modalHeader: {
    minHeight: normalizeHeight(48),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: { fontSize: normalizeWidth(19), fontWeight: "700" },
  searchBox: {
    minHeight: normalizeHeight(48),
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    marginVertical: normalizeHeight(10),
    paddingHorizontal: normalizeWidth(12),
    flexDirection: "row",
    alignItems: "center",
    gap: normalizeWidth(8),
  },
  searchInput: { flex: 1, minHeight: normalizeHeight(46), fontSize: normalizeWidth(15) },
  sectionTitle: {
    paddingTop: normalizeHeight(12),
    paddingBottom: normalizeHeight(6),
    fontSize: normalizeWidth(13),
    fontWeight: "700",
  },
  countryRow: {
    minHeight: normalizeHeight(62),
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: normalizeWidth(10),
  },
  countryFlag: { width: normalizeWidth(34), fontSize: normalizeWidth(24) },
  countryDetails: { flex: 1 },
  countryName: { fontSize: 16, fontWeight: "600" },
  countryCodes: { marginTop: 2, fontSize: 13 },
  countryStatus: { marginTop: 2, fontSize: 13 },
  countryCallingCode: { fontSize: 16, fontWeight: "600" },
  unavailableCountry: { opacity: 0.55 },
  emptyText: { paddingVertical: normalizeHeight(22), textAlign: "center" },
});

export default InternationalPhoneInput;
