import { LOCATION_INPUT_TYPES, Logger } from '@/utilities/utilityFunctions';
import { Colors } from "@/constants/Colors";
import {
  setDestinationLocationSelectionType,
  setDropCity,
  setDropLocation,
  setPickupLocation,
  setPickupCity,
  setSourceLocationSelectionType,
} from "@/redux/slice/locationSlice";
import { updateRequestRideDraftLocation } from "@/redux/slice/RideSlice";
import { addRecentDestination } from "@/redux/slice/recentDestinationsSlice";
import { ScreenRouteNames } from "@/routes";
import { useToast } from "@/utilities";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet from "@gorhom/bottom-sheet";
import { useNavigation, useRoute } from "@react-navigation/native";
import { debounce } from "lodash";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import RealMapView, { RealMapHandle } from "@/src/components/RealMapView";
import { MapRegion } from "@/src/services/maps/mapTypes";
import { useDispatch } from "react-redux";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  calculateStraightLineDistance,
  getDeviceLocation,
  reverseGeocodeLocation,
  searchGeocodedLocations,
} from "@/src/services/maps/locationService";
import { DEFAULT_BHUTAN_LOCATIONS } from "@/src/services/maps/defaultBhutanLocations";
import { REAL_MAPS_CONFIGURED } from "@/src/services/maps/mapConfig";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";
import {
  isValidCoordinate,
  MapCoordinate,
  MapLocation,
} from "@/src/services/maps/mapTypes";

const { height } = Dimensions.get("window");
type LocationSearchStatus = "idle" | "loading" | "results" | "empty" | "error";

const DEFAULT_REGION: MapRegion = {
  latitude: 27.4728,
  longitude: 89.639,
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

const matchesBhutanLocation = (
  location: MapLocation,
  query: string,
  locale: string
) => {
  const normalizedQuery = query.trim().toLocaleLowerCase(locale);
  return [
    location.name,
    location.city,
    location.state,
    location.address,
    ...(location.aliases ?? []),
  ]
    .filter((part): part is string => !!part)
    .some((part) => part.toLocaleLowerCase(locale).includes(normalizedQuery));
};

const highlightedText = (
  text: string,
  query: string,
  color: string
): React.ReactNode => {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const index = text.toLocaleLowerCase().indexOf(normalizedQuery);
  if (!normalizedQuery || index < 0) return text;
  const end = index + normalizedQuery.length;
  return (
    <>
      {text.slice(0, index)}
      <ThemedText style={{ color, fontWeight: "700" }}>
        {text.slice(index, end)}
      </ThemedText>
      {text.slice(end)}
    </>
  );
};

function SelectOnMapScreen() {
  const { params } = useRoute<any>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { mode, colors } = useAppTheme();
  const { translations, locale } = useLocalization();
  const [initialRegion, setInitialRegion] = useState(DEFAULT_REGION);
  const [selectedLocation, setSelectedLocation] = useState<MapLocation | null>(null);
  const [selectedCoordinate, setSelectedCoordinate] = useState<MapCoordinate>({
    latitude: DEFAULT_REGION.latitude,
    longitude: DEFAULT_REGION.longitude,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isAddressLoading, setIsAddressLoading] = useState(false);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const [isUsingDefaultRegion, setIsUsingDefaultRegion] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<MapLocation[]>([]);
  const [searchStatus, setSearchStatus] = useState<LocationSearchStatus>("idle");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMapMoving, setIsMapMoving] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | undefined>();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const mapRef = useRef<RealMapHandle | null>(null);
  const reverseGeocodeSequence = useRef(0);
  const searchSequence = useRef(0);
  const searchInputRef = useRef<TextInput>(null);
  const mapMovementActive = useRef(false);
  const mapRegionIdleTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCenteringOnGps = useRef(false);
  const gpsCenteringTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasConfirmedLocation = useRef(false);

  useEffect(() => {
    let isMounted = true;
    const initializePicker = async () => {
      if (!REAL_MAPS_CONFIGURED) {
        setIsLoading(false);
        return;
      }
      const { latitude, longitude, address } = params || {};
      const previousCoordinate = { latitude, longitude };
      if (
        isValidCoordinate(previousCoordinate) &&
        !(typeof address === "string" && address.toLowerCase().includes("demo location"))
      ) {
        setInitialRegion({ ...DEFAULT_REGION, ...previousCoordinate });
        setSelectedCoordinate(previousCoordinate);
        setSelectedLocation({
          ...previousCoordinate,
          address: typeof address === "string" && address.trim()
            ? address
            : "Address unavailable",
          name: typeof params.name === "string" ? params.name : undefined,
          city: typeof params.city === "string" ? params.city : undefined,
          state: typeof params.state === "string" ? params.state : undefined,
          country: typeof params.country === "string" ? params.country : undefined,
          postalCode:
            typeof params.postalCode === "string" ? params.postalCode : undefined,
          source: params.source ?? "search",
        });
        setGpsAccuracy(undefined);
        setIsUsingDefaultRegion(false);
        setIsLoading(false);
        return;
      }

      try {
        const location = await getDeviceLocation(false);
        if (!isMounted) return;
        const region = { ...DEFAULT_REGION, ...location };
        setIsUsingDefaultRegion(false);
        setHasLocationPermission(true);
        setGpsAccuracy(location.accuracy);
        setInitialRegion(region);
        setSelectedCoordinate(location);
        setSelectedLocation(location);
      } catch {
        if (!isMounted) return;
        setSelectedLocation(null);
        setIsUsingDefaultRegion(true);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initializePicker();
    return () => {
      isMounted = false;
      reverseGeocodeSequence.current += 1;
      if (gpsCenteringTimeout.current) clearTimeout(gpsCenteringTimeout.current);
    };
  }, [params]);

  const performLocationSearch = useCallback(async (query: string) => {
    const normalizedQuery = query.trim();
    const requestId = ++searchSequence.current;
    const presetResults = DEFAULT_BHUTAN_LOCATIONS
      .filter((location) =>
        matchesBhutanLocation(location, normalizedQuery, locale)
      )
      .map((location) => ({
        ...location,
        distanceMeters: calculateStraightLineDistance(
          selectedCoordinate,
          location
        ),
      }));
    if (normalizedQuery.length < 3) {
      setSearchResults(presetResults);
      setSearchStatus(presetResults.length ? "results" : "idle");
      return;
    }

    setSearchStatus("loading");
    try {
      const geocodedResults = await searchGeocodedLocations(
        normalizedQuery,
        5,
        selectedCoordinate
      );
      if (requestId !== searchSequence.current) return;
      const candidates = [...presetResults, ...geocodedResults];
      const uniqueResults = candidates.filter(
        (location, index, list) =>
          list.findIndex(
            (candidate) =>
              candidate.latitude.toFixed(5) === location.latitude.toFixed(5) &&
              candidate.longitude.toFixed(5) === location.longitude.toFixed(5)
          ) === index
      );
      uniqueResults.sort(
        (left, right) =>
          (left.distanceMeters ?? Number.POSITIVE_INFINITY) -
          (right.distanceMeters ?? Number.POSITIVE_INFINITY)
      );
      setSearchResults(uniqueResults);
      setSearchStatus(uniqueResults.length ? "results" : "empty");
    } catch {
      if (requestId !== searchSequence.current) return;
      setSearchResults(presetResults);
      setSearchStatus(presetResults.length ? "results" : "error");
      Logger.warn("Platform location search is unavailable.");
    }
  }, [locale, selectedCoordinate]);

  const debouncedLocationSearch = useMemo(
    () => debounce((query: string) => {
      void performLocationSearch(query);
    }, 500),
    [performLocationSearch]
  );

  useEffect(() => {
    return () => {
      debouncedLocationSearch.cancel();
      searchSequence.current += 1;
    };
  }, [debouncedLocationSearch]);

  const handleSearchTextChange = useCallback((text: string) => {
    setSearchText(text);
    searchSequence.current += 1;
    setSearchResults([]);
    if (text.trim().length < 3) {
      debouncedLocationSearch.cancel();
      const presets = text.trim()
        ? DEFAULT_BHUTAN_LOCATIONS.filter((location) =>
            matchesBhutanLocation(location, text, locale)
          ).map((location) => ({
            ...location,
            distanceMeters: calculateStraightLineDistance(
              selectedCoordinate,
              location
            ),
          }))
        : [];
      setSearchResults(presets);
      setSearchStatus(presets.length ? "results" : "idle");
      setIsSearchFocused(text.trim().length > 0);
      return;
    }
    setIsSearchFocused(true);
    setSearchStatus("loading");
    debouncedLocationSearch(text);
  }, [debouncedLocationSearch, locale, selectedCoordinate]);

  const submitLocationSearch = useCallback(() => {
    debouncedLocationSearch.cancel();
    setIsSearchFocused(true);
    void performLocationSearch(searchText);
  }, [debouncedLocationSearch, performLocationSearch, searchText]);

  const centerMapOnCurrentLocation = useCallback(async () => {
    if (!REAL_MAPS_CONFIGURED) {
      showToast("error", translations.configureMapsKey);
      return;
    }
    try {
      const location = await getDeviceLocation(true);
      setHasLocationPermission(true);
      setGpsAccuracy(location.accuracy);
      isCenteringOnGps.current = true;
      if (gpsCenteringTimeout.current) clearTimeout(gpsCenteringTimeout.current);
      gpsCenteringTimeout.current = setTimeout(() => {
        isCenteringOnGps.current = false;
        gpsCenteringTimeout.current = null;
      }, 1500);
      setIsUsingDefaultRegion(false);
      setSelectedCoordinate(location);
      setSelectedLocation(location);
      mapRef.current?.animateToRegion(
        { ...DEFAULT_REGION, latitude: location.latitude, longitude: location.longitude },
        1000
      );
    } catch (error) {
      showToast(
        "error",
        error instanceof Error
          ? error.message
          : translations.unableReadDeviceLocationShort
      );
    }
  }, [showToast, translations]);

  const debouncedFetchAddress = useMemo(
    () => debounce(async (coordinate: MapCoordinate, requestId: number) => {
      try {
        const location = await reverseGeocodeLocation(coordinate, "map");
        if (requestId === reverseGeocodeSequence.current) {
          setSelectedLocation(location);
        }
      } catch {
        if (requestId === reverseGeocodeSequence.current) {
          setSelectedLocation(null);
        }
        Logger.warn("Reverse geocoding unavailable for the selected map point.");
      } finally {
        if (requestId === reverseGeocodeSequence.current) {
          setIsAddressLoading(false);
        }
      }
    }, 500),
    []
  );

  const onRegionChangeComplete = useCallback((region: MapRegion) => {
    if (mapRegionIdleTimeout.current) {
      clearTimeout(mapRegionIdleTimeout.current);
      mapRegionIdleTimeout.current = null;
    }
    const coordinate = { latitude: region.latitude, longitude: region.longitude };
    if (!isValidCoordinate(coordinate)) return;
    const requestId = ++reverseGeocodeSequence.current;
    if (isCenteringOnGps.current) {
      isCenteringOnGps.current = false;
      if (gpsCenteringTimeout.current) clearTimeout(gpsCenteringTimeout.current);
      gpsCenteringTimeout.current = null;
    }
    mapMovementActive.current = false;
    searchSequence.current += 1;
    debouncedLocationSearch.cancel();
    setSearchResults([]);
    setIsSearchFocused(false);
    setIsMapMoving(false);
    setIsAddressLoading(true);
    setIsUsingDefaultRegion(false);
    setSelectedCoordinate(coordinate);
    debouncedFetchAddress(coordinate, requestId);
  }, [debouncedFetchAddress, debouncedLocationSearch]);

  const handleMapRegionChange = useCallback((region: MapRegion) => {
    if (!mapMovementActive.current) {
      mapMovementActive.current = true;
      if (!isCenteringOnGps.current) {
        setGpsAccuracy(undefined);
      }
      reverseGeocodeSequence.current += 1;
      debouncedFetchAddress.cancel();
      searchSequence.current += 1;
      debouncedLocationSearch.cancel();
      setIsMapMoving(true);
      setIsAddressLoading(true);
      setSelectedLocation(null);
      setSearchStatus("idle");
      setSearchResults([]);
      setIsSearchFocused(false);
    }
    if (mapRegionIdleTimeout.current) {
      clearTimeout(mapRegionIdleTimeout.current);
    }
    mapRegionIdleTimeout.current = setTimeout(() => {
      onRegionChangeComplete(region);
    }, 700);
  }, [debouncedFetchAddress, debouncedLocationSearch, onRegionChangeComplete]);

  const handleMapPress = useCallback((coordinate: MapCoordinate) => {
    if (!isValidCoordinate(coordinate)) return;
    mapRef.current?.animateToRegion({
      ...DEFAULT_REGION,
      ...coordinate,
      latitudeDelta: 0.008,
      longitudeDelta: 0.008,
    }, 500);
  }, []);

  const handleSearchResultSelect = useCallback((location: MapLocation) => {
    if (!isValidCoordinate(location)) return;
    searchSequence.current += 1;
    debouncedLocationSearch.cancel();
    debouncedFetchAddress.cancel();
    reverseGeocodeSequence.current += 1;
    Keyboard.dismiss();
    setSearchText(location.address === "Address unavailable"
      ? location.name ?? ""
      : location.address);
    setSearchResults([]);
    setSearchStatus("idle");
    setIsSearchFocused(false);
    setIsUsingDefaultRegion(false);
    setGpsAccuracy(undefined);
    setSelectedCoordinate(location);
    setSelectedLocation(location);
    setIsAddressLoading(false);
    mapRef.current?.animateToRegion({
      ...DEFAULT_REGION,
      latitude: location.latitude,
      longitude: location.longitude,
      latitudeDelta: location.source === "preset" ? 0.06 : 0.006,
      longitudeDelta: location.source === "preset" ? 0.06 : 0.006,
    }, 300);
  }, [debouncedFetchAddress, debouncedLocationSearch]);

  const handleChangeLocation = useCallback(() => {
    Keyboard.dismiss();
    if (params?.returnToSearch && navigation.canGoBack()) {
      navigation.navigate(ScreenRouteNames.RIDE_SEARCH, {
        focusSearch: true,
        isSourceActive: params.isSourceActive === true,
        rideType_id: params.rideType_id,
      });
      return;
    }

    setSearchText("");
    setSearchResults([]);
    setSearchStatus("idle");
    setIsSearchFocused(true);
    searchInputRef.current?.focus();
  }, [navigation, params?.returnToSearch]);

  useEffect(() => {
    return () => {
      debouncedFetchAddress.cancel();
      reverseGeocodeSequence.current += 1;
      if (mapRegionIdleTimeout.current) {
        clearTimeout(mapRegionIdleTimeout.current);
      }
      if (gpsCenteringTimeout.current) clearTimeout(gpsCenteringTimeout.current);
    };
  }, [debouncedFetchAddress]);

  const handleButtonPress = useCallback(() => {
    if (hasConfirmedLocation.current) return;
    if (!isValidCoordinate(selectedCoordinate)) {
      showToast("error", translations.selectValidMapLocation);
      return;
    }
    Keyboard.dismiss();
    const address = selectedLocation?.address || translations.addressUnavailable;
    const confirmedLocation = {
      ...selectedCoordinate,
      address,
      name: selectedLocation?.name,
      city: selectedLocation?.city,
      state: selectedLocation?.state,
      country: selectedLocation?.country,
      postalCode: selectedLocation?.postalCode,
      accuracy: gpsAccuracy ?? selectedLocation?.accuracy,
      source: gpsAccuracy !== undefined ? "gps" : selectedLocation?.source ?? "map",
    };
    const draftTarget = params?.requestRideDraftTarget;
    const isPickup =
      draftTarget === "pickup" ||
      (draftTarget !== "destination" && params?.isSourceActive === true);
    const isDestination =
      draftTarget === "destination" ||
      (draftTarget !== "pickup" && params?.isSourceActive !== true);
    if (isDestination) {
      const mainText =
        confirmedLocation.name || confirmedLocation.address.split(",")[0];
      dispatch(
        addRecentDestination({
          place_id: `${confirmedLocation.latitude.toFixed(6)},${confirmedLocation.longitude.toFixed(6)}`,
          description: confirmedLocation.address,
          structured_formatting: {
            main_text: mainText,
            secondary_text: confirmedLocation.address,
          },
          coordinates: {
            latitude: confirmedLocation.latitude,
            longitude: confirmedLocation.longitude,
          },
        })
      );
    }
    if (typeof params?.onLocationSelect === "function") {
      hasConfirmedLocation.current = true;
      params.onLocationSelect(confirmedLocation);
      if (navigation.canGoBack()) navigation.goBack();
      return;
    }
    if (
      typeof params?.requestRideDraftKey === "string" &&
      typeof params?.requestRideDraftFingerprint === "string" &&
      (draftTarget === "pickup" || draftTarget === "destination")
    ) {
      dispatch(updateRequestRideDraftLocation({
        routeKey: params.requestRideDraftKey,
        fingerprint: params.requestRideDraftFingerprint,
        target: draftTarget,
        location: confirmedLocation,
      }));
    }

    if (isPickup) {
      dispatch(setPickupLocation({ pickupLocation: confirmedLocation }));
      dispatch(setPickupCity({ pickupCity: confirmedLocation.city || "Unknown" }));
      dispatch(setSourceLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
    } else {
      dispatch(setDropLocation({ dropLocation: confirmedLocation }));
      dispatch(setDropCity({ dropCity: confirmedLocation.city || "Unknown" }));
      dispatch(setDestinationLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
    }

    hasConfirmedLocation.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ScreenRouteNames.RIDE_SEARCH, {
        rideType_id: params?.rideType_id,
      });
    }
  }, [dispatch, navigation, params, selectedCoordinate, selectedLocation, gpsAccuracy, showToast, translations]);

  const handleSearchFocus = useCallback(() => {
    setIsSearchFocused(true);
    if (searchText.trim().length >= 3 && searchStatus === "idle") {
      debouncedLocationSearch(searchText);
      setSearchStatus("loading");
    }
  }, [debouncedLocationSearch, searchStatus, searchText]);

  const popularLocationGroups = [
    {
      title: translations.bhutanCities,
      locations: DEFAULT_BHUTAN_LOCATIONS.filter(
        (location) => location.category === "city"
      ),
    },
    {
      title: translations.landmarksAndAirports,
      locations: DEFAULT_BHUTAN_LOCATIONS.filter(
        (location) =>
          location.category === "landmark" || location.category === "airport"
      ),
    },
  ];

  // Loading screen
  if (isLoading) {
    return (
      <ThemedView style={{ justifyContent: "center", alignItems: "center", flex: 1 }}>
        <ActivityIndicator size={50} />
      </ThemedView>
    );
  }

  // Screen
  return (
    <>
      <StatusBar
        barStyle={mode === "dark" ? "light-content" : "dark-content"}
        backgroundColor={colors.tokens.background.canvas}
        translucent={false}
      />
      <ThemedView style={styles.container}>
        <RealMapView
          ref={mapRef}
          style={styles.map}
          initialRegion={initialRegion}
          centerMarker
          centerLabel={
            params?.isSourceActive
              ? translations.pickupLocation
              : translations.dropLocation
          }
          onRegionChange={handleMapRegionChange}
          onRegionChangeComplete={onRegionChangeComplete}
          onMapPress={handleMapPress}
          showsUserLocation={hasLocationPermission}
        />

        <View style={[styles.searchContainer, { top: insets.top + normalizeHeight(60) }]}>
          <View style={[
            styles.searchBar,
            { backgroundColor: colors.tokens.background.surface },
          ]}>
            <Ionicons name="search" size={20} color={colors.tokens.text.secondary} />
            <TextInput
              ref={searchInputRef}
              value={searchText}
              onChangeText={handleSearchTextChange}
              onFocus={handleSearchFocus}
              onSubmitEditing={submitLocationSearch}
              placeholder={translations.searchMapPlaceholder}
              placeholderTextColor={colors.tokens.text.secondary}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="words"
              accessibilityLabel={translations.searchMapPlaceholder}
              style={[styles.searchInput, { color: colors.tokens.text.primary }]}
            />
            {searchStatus === "loading" ? (
              <ActivityIndicator size="small" color={colors.tokens.action.primary} />
            ) : null}
            {searchText.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  searchSequence.current += 1;
                  debouncedLocationSearch.cancel();
                  setSearchText("");
                  setSearchResults([]);
                  setSearchStatus("idle");
                  setIsSearchFocused(true);
                  searchInputRef.current?.focus();
                }}
                accessibilityRole="button"
                accessibilityLabel={translations.clearLocationSearch}
                style={styles.searchAction}
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={colors.tokens.text.secondary}
                />
              </TouchableOpacity>
            ) : null}
          </View>

          {searchText.trim().length === 0 ? (
            <View style={[
              styles.searchDropdown,
              { backgroundColor: colors.tokens.background.surface },
            ]}>
              <ThemedText style={styles.popularLocationsTitle}>
                {translations.popularBhutanLocations}
              </ThemedText>
              <ScrollView keyboardShouldPersistTaps="always">
                {popularLocationGroups.map((group) => (
                  <React.Fragment key={group.title}>
                    <ThemedText style={styles.popularLocationsTitle}>
                      {group.title}
                    </ThemedText>
                    {group.locations.map((location) => (
                      <TouchableOpacity
                        key={`${location.name}-${location.latitude}`}
                        onPress={() => handleSearchResultSelect(location)}
                        accessibilityRole="button"
                        accessibilityLabel={`${translations.selectOnMap}: ${location.name}`}
                        style={[
                          styles.searchResult,
                          { borderBottomColor: colors.tokens.border.subtle },
                        ]}
                      >
                        <Ionicons
                          name={
                            location.category === "airport"
                              ? "airplane-outline"
                              : location.category === "landmark"
                                ? "business-outline"
                                : "location-outline"
                          }
                          size={20}
                          color={colors.tokens.action.primary}
                        />
                        <View style={styles.searchResultText}>
                          <ThemedText style={styles.searchResultTitle} numberOfLines={1}>
                            {location.name}
                          </ThemedText>
                          <ThemedText style={styles.searchResultAddress} numberOfLines={2}>
                            {location.address}
                          </ThemedText>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </React.Fragment>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {isSearchFocused && searchText.trim().length > 0 ? (
            <View style={[
              styles.searchDropdown,
              { backgroundColor: colors.tokens.background.surface },
            ]}>
              {searchText.trim().length < 3 && searchResults.length === 0 ? (
                <ThemedText style={styles.searchMessage}>
                  {translations.enterThreeCharacters}
                </ThemedText>
              ) : searchStatus === "loading" ? (
                <ThemedText style={styles.searchMessage}>{translations.searchingNearby}</ThemedText>
              ) : searchStatus === "empty" ? (
                <ThemedText style={styles.searchMessage}>
                  {translations.noMatchingLocations}
                </ThemedText>
              ) : searchStatus === "error" ? (
                <View style={styles.searchError}>
                  <ThemedText style={styles.searchMessage}>
                    {translations.locationSearchUnavailable}
                  </ThemedText>
                  <TouchableOpacity
                    onPress={submitLocationSearch}
                    accessibilityRole="button"
                    accessibilityLabel={translations.retry}
                    style={[
                      styles.retrySearchButton,
                      { backgroundColor: colors.tokens.action.primary },
                    ]}
                  >
                    <ThemedText style={[
                      styles.retrySearchText,
                      { color: colors.tokens.action.onPrimary },
                    ]}>{translations.retry}</ThemedText>
                  </TouchableOpacity>
                </View>
              ) : searchStatus === "results" ? (
                <ScrollView keyboardShouldPersistTaps="always">
                  {searchResults.map((location, index) => (
                    <TouchableOpacity
                      key={`${location.latitude},${location.longitude},${index}`}
                      onPress={() => handleSearchResultSelect(location)}
                      accessibilityRole="button"
                      accessibilityLabel={`${translations.selectOnMap}: ${location.name || location.address}`}
                      style={[
                        styles.searchResult,
                        { borderBottomColor: colors.tokens.border.subtle },
                        index === searchResults.length - 1 && styles.lastSearchResult,
                      ]}
                    >
                      <Ionicons
                        name={
                          location.category === "airport"
                            ? "airplane-outline"
                            : location.category === "landmark"
                              ? "business-outline"
                              : "location-outline"
                        }
                        size={20}
                        color={colors.tokens.action.primary}
                      />
                      <View style={styles.searchResultText}>
                        <ThemedText style={styles.searchResultTitle} numberOfLines={1}>
                          {highlightedText(location.name ||
                            (location.address === "Address unavailable"
                              ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                              : location.address.split(",")[0]), searchText, colors.tokens.action.primary)}
                        </ThemedText>
                        <ThemedText style={styles.searchResultAddress} numberOfLines={2}>
                          {highlightedText(location.address, searchText, colors.tokens.action.primary)}
                          {typeof location.distanceMeters === "number" ? (
                            <ThemedText style={styles.locationDetails}>
                              {" · "}
                              {translations.distanceAway.replace(
                                "{distance}",
                                location.distanceMeters < 1000
                                  ? `${Math.round(location.distanceMeters)} m`
                                  : `${(location.distanceMeters / 1000).toFixed(1)} km`
                              )}
                            </ThemedText>
                          ) : null}
                        </ThemedText>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={[
            styles.currentLocationButton,
            {
              bottom: height * 0.32 + insets.bottom,
              backgroundColor: colors.tokens.action.primary,
            },
          ]}
          onPress={centerMapOnCurrentLocation}
          activeOpacity={0.8}
          accessibilityLabel={translations.centerMapCurrentLocation}
          accessibilityRole="button"
        >
          <Ionicons
            name="locate"
            size={24}
            color={colors.tokens.action.onPrimary}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mapBackButton,
            {
              bottom: height * 0.32 + insets.bottom,
              backgroundColor: colors.tokens.background.surface,
            },
          ]}
          onPress={() => {
            if (navigation.canGoBack()) navigation.goBack();
          }}
          activeOpacity={0.8}
          accessibilityLabel={translations.back}
          accessibilityRole="button"
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={colors.tokens.text.primary}
          />
        </TouchableOpacity>

      </ThemedView>

      {/* Modern Bottom Sheet */}
      <BottomSheet 
        index={0} 
        snapPoints={["30%"]}
        backgroundStyle={[
          styles.bottomSheetBackground,
          { backgroundColor: colors.tokens.background.surface },
        ]}
        handleIndicatorStyle={[
          styles.bottomSheetIndicator,
          { backgroundColor: colors.tokens.border.subtle },
        ]}
      >
        <ThemedView style={[styles.bottomSheetContainer, { paddingBottom: insets.bottom + 16 }]}>
          <ThemedView style={styles.addressSection}>
            <ThemedView style={styles.addressHeader}>
              <ThemedView
                style={[
                  styles.locationIndicator,
                  { backgroundColor: colors.tokens.background.subtle },
                ]}
              >
                <Ionicons 
                  name={params.isSourceActive ? "radio-button-on" : "location"} 
                  size={20} 
                  color={params.isSourceActive
                    ? colors.tokens.map.pickup
                    : colors.tokens.map.destination}
                />
              </ThemedView>
              <ThemedView style={styles.addressContent}>
                <ThemedView style={styles.addressTitleRow}>
                  <ThemedText style={styles.addressLabel} fontWeight="medium">
                    {params.isSourceActive
                      ? translations.pickupLocation
                      : translations.dropLocation}
                  </ThemedText>
                  <TouchableOpacity
                    onPress={handleChangeLocation}
                    style={styles.changeLocationButton}
                    accessibilityRole="button"
                    accessibilityLabel={translations.change}
                  >
                    <ThemedText
                      style={[
                        styles.changeLocationText,
                        { color: colors.tokens.action.primary },
                      ]}
                      fontWeight="semibold"
                    >
                      {translations.change}
                    </ThemedText>
                  </TouchableOpacity>
                </ThemedView>
                {selectedLocation?.name &&
                selectedLocation.name !== selectedLocation.address ? (
                  <ThemedText style={styles.selectedPlaceName} numberOfLines={1}>
                    {selectedLocation.name}
                  </ThemedText>
                ) : null}
                <ThemedText style={styles.addressText} numberOfLines={2}>
                  {isMapMoving
                    ? translations.movingMap
                    : isAddressLoading
                    ? translations.resolvingAddress
                    : selectedLocation?.address ||
                      `${isUsingDefaultRegion ? `${translations.defaultMapArea} ` : ""}${translations.addressUnavailable}. ${selectedCoordinate.latitude.toFixed(5)}, ${selectedCoordinate.longitude.toFixed(5)}`}
                </ThemedText>
                {[selectedLocation?.city, selectedLocation?.state, selectedLocation?.postalCode]
                  .filter((part): part is string => !!part)
                  .join(", ") ? (
                  <ThemedText style={styles.locationDetails} numberOfLines={1}>
                    {[selectedLocation?.city, selectedLocation?.state, selectedLocation?.postalCode]
                      .filter((part): part is string => !!part)
                      .join(", ")}
                  </ThemedText>
                ) : null}
                {gpsAccuracy !== undefined ? (
                  <ThemedText style={styles.accuracyText}>
                    {translations.gpsAccuracy.replace(
                      "{meters}",
                      String(Math.round(gpsAccuracy))
                    )}
                  </ThemedText>
                ) : null}
              </ThemedView>
            </ThemedView>
          </ThemedView>

          {/* Modern Confirm Button */}
          <TouchableOpacity
            style={[
              styles.confirmButton,
              {
                backgroundColor: isValidCoordinate(selectedCoordinate)
                  ? colors.tokens.action.primary
                  : colors.tokens.disabled.background,
                shadowColor: isValidCoordinate(selectedCoordinate)
                  ? colors.tokens.action.primary
                  : colors.tokens.disabled.background,
              },
              !isValidCoordinate(selectedCoordinate) && styles.confirmButtonDisabled,
            ]}
            onPress={handleButtonPress}
            disabled={!isValidCoordinate(selectedCoordinate)}
            activeOpacity={0.9}
            accessibilityLabel={
              params.isSourceActive
                ? translations.confirmPickup
                : translations.confirmDestination
            }
            accessibilityRole="button"
          >
            <ThemedText
              style={[
                styles.confirmButtonText,
                {
                  color: isValidCoordinate(selectedCoordinate)
                    ? colors.tokens.action.onPrimary
                    : colors.tokens.disabled.foreground,
                },
              ]}
              fontWeight="semibold"
            >
              {params.isSourceActive
                ? translations.confirmPickup
                : translations.confirmDestination}
            </ThemedText>
            <Ionicons
              name="checkmark"
              size={20}
              color={
                isValidCoordinate(selectedCoordinate)
                  ? colors.tokens.action.onPrimary
                  : colors.tokens.disabled.foreground
              }
            />
          </TouchableOpacity>
        </ThemedView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  searchContainer: {
    position: "absolute",
    left: normalizeWidth(16),
    right: normalizeWidth(16),
    zIndex: 4,
    elevation: 4,
  },
  searchBar: {
    minHeight: normalizeHeight(52),
    flexDirection: "row",
    alignItems: "center",
    borderRadius: normalizeWidth(14),
    paddingHorizontal: ResponsiveSpacing.small,
    backgroundColor: Colors.light.tokens.background.surface,
    shadowColor: Colors.light.tokens.border.subtle,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 5,
  },
  searchInput: {
    flex: 1,
    minHeight: normalizeHeight(48),
    marginLeft: ResponsiveSpacing.small,
    paddingVertical: 0,
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.medium,
  },
  searchAction: {
    minWidth: normalizeWidth(36),
    minHeight: normalizeHeight(44),
    alignItems: "center",
    justifyContent: "center",
  },
  searchDropdown: {
    maxHeight: height * 0.38,
    marginTop: normalizeHeight(6),
    overflow: "hidden",
    borderRadius: normalizeWidth(14),
    backgroundColor: "#FFFFFF",
    shadowColor: Colors.light.tokens.border.subtle,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  searchMessage: {
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.medium,
    color: Colors.light.tokens.text.secondary,
    fontSize: ResponsiveFontSizes.small,
  },
  popularLocationsTitle: {
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingTop: ResponsiveSpacing.medium,
    paddingBottom: ResponsiveSpacing.small,
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.small,
    fontWeight: "700",
  },
  searchError: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: ResponsiveSpacing.small,
  },
  retrySearchButton: {
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.tiny,
    borderRadius: normalizeWidth(8),
    backgroundColor: Colors.light.primary,
  },
  retrySearchText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.small,
    fontWeight: "600",
  },
  searchResult: {
    minHeight: normalizeHeight(62),
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.light.tokens.border.subtle,
  },
  lastSearchResult: {
    borderBottomWidth: 0,
  },
  searchResultText: {
    flex: 1,
    marginLeft: ResponsiveSpacing.small,
  },
  searchResultTitle: {
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
  },
  searchResultAddress: {
    marginTop: normalizeHeight(2),
    color: Colors.light.tokens.text.secondary,
    fontSize: ResponsiveFontSizes.small,
  },
  currentLocationButton: {
    position: "absolute",
    right: normalizeWidth(20),
    width: normalizeWidth(48),
    height: normalizeHeight(48),
    borderRadius: normalizeWidth(24),
    backgroundColor: Colors.light.tokens.action.primary,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: normalizeHeight(4) },
    shadowOpacity: 0.3,
    shadowRadius: normalizeWidth(8),
    elevation: 8,
  },
  mapBackButton: {
    position: "absolute",
    left: normalizeWidth(20),
    width: normalizeWidth(48),
    height: normalizeHeight(48),
    borderRadius: normalizeWidth(24),
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: normalizeHeight(4) },
    shadowOpacity: 0.2,
    shadowRadius: normalizeWidth(6),
    elevation: 6,
  },
  crosshairContainer: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginTop: normalizeHeight(-12),
    marginLeft: normalizeWidth(-12),
    zIndex: 1,
  },
  crosshair: {
    width: normalizeWidth(24),
    height: normalizeHeight(24),
    justifyContent: "center",
    alignItems: "center",
  },
  crosshairLine: {
    position: "absolute",
    backgroundColor: Colors.light.primary,
    width: normalizeWidth(2),
    height: normalizeHeight(12),
  },
  crosshairVertical: {
    transform: [{ rotate: "90deg" }],
  },
  bottomSheetBackground: {
    backgroundColor: Colors.light.tokens.background.surface,
    borderTopLeftRadius: normalizeWidth(24),
    borderTopRightRadius: normalizeWidth(24),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: normalizeHeight(-2) },
    shadowOpacity: 0.1,
    shadowRadius: normalizeWidth(12),
    elevation: 8,
  },
  bottomSheetIndicator: {
    backgroundColor: Colors.light.tokens.border.subtle,
    width: normalizeWidth(40),
    height: normalizeHeight(4),
  },
  bottomSheetContainer: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingTop: ResponsiveSpacing.small,
    justifyContent: "space-between",
  },
  addressSection: {
    flex: 1,
  },
  addressHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: ResponsiveSpacing.small,
  },
  addressTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  changeLocationButton: {
    minHeight: normalizeHeight(36),
    justifyContent: "center",
    paddingHorizontal: ResponsiveSpacing.small,
  },
  changeLocationText: {
    fontSize: ResponsiveFontSizes.small,
  },
  selectedPlaceName: {
    color: Colors.light.tokens.text.primary,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "700",
    marginBottom: normalizeHeight(2),
  },
  locationIndicator: {
    width: normalizeWidth(40),
    height: normalizeHeight(40),
    borderRadius: normalizeWidth(20),
    backgroundColor: Colors.light.tokens.background.subtle,
    justifyContent: "center",
    alignItems: "center",
    marginRight: ResponsiveSpacing.small,
  },
  addressContent: {
    flex: 1,
    paddingTop: ResponsiveSpacing.tiny,
  },
  addressLabel: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.tokens.text.primary,
    marginBottom: ResponsiveSpacing.tiny,
  },
  addressText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.tokens.text.secondary,
    lineHeight: ResponsiveFontSizes.medium * 1.4,
  },
  locationDetails: {
    marginTop: normalizeHeight(2),
    color: Colors.light.tokens.text.secondary,
    fontSize: ResponsiveFontSizes.small,
  },
  accuracyText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tokens.text.secondary,
    marginTop: ResponsiveSpacing.tiny,
  },
  confirmButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: normalizeWidth(16),
    paddingVertical: ResponsiveSpacing.small,
    paddingHorizontal: ResponsiveSpacing.medium,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: normalizeHeight(4) },
    shadowOpacity: 0.3,
    shadowRadius: normalizeWidth(8),
    elevation: 6,
    marginTop: ResponsiveSpacing.small,
  },
  confirmButtonText: {
    color: "#FFFFFF",
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    marginRight: ResponsiveSpacing.tiny,
  },
  confirmButtonDisabled: {
    opacity: 0.5,
  },
  
  // Legacy styles for compatibility
  backButton: {
    borderWidth: 1,
    borderColor: Colors.light.primary,
    borderRadius: 10,
    padding: 5,
    backgroundColor: Colors.light.white,
    position: "absolute",
    top: 20,
    left: 20,
  },
  bottomSheetContainer_legacy: {
    flex: 1,
    padding: 15,
    justifyContent: "space-between",
  },
  addressInfoContainer: {
    gap: 10,
  },
  buttonContainer: {
    backgroundColor: Colors.light.primary,
    padding: 15,
    borderRadius: 15,
    marginTop: 10,
    alignItems: "center",
    gap: 10,
  },
  buttonText: {
    color: Colors.light.white,
    fontSize: 18,
    fontWeight: "bold",
  },
});

export default SelectOnMapScreen;
