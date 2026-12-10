import { Logger } from '@/utilities/utilityFunctions';
import RadioButton from "@/components/RadioButton";
import { Colors } from "@/constants/Colors";
import {
  setCurrentLocation,
  setDestinationLocationSelectionType,
  setDropLocation,
  setPickupLocation,
  setSourceLocationSelectionType,
  setPickupCity,
  setDropCity,
} from "@/redux/slice/locationSlice";
import {
  addRecentDestination,
  setRecentDestinations,
} from "@/redux/slice/recentDestinationsSlice";
import { RootState } from "@/redux/store";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight,    } from "@/utils/scalingUtils";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useLocalization } from "@/utilities/LocalizationContext";
import {
  LOCATION_INPUT_TYPES,
  RIDE_STATUS_CODES,
} from "@/utilities/utilityFunctions";
import { Feather, Ionicons, MaterialIcons } from "@expo/vector-icons";
import {
  BottomSheetModal,
  BottomSheetModalProvider,
} from "@gorhom/bottom-sheet";
import mmkvStorage from "../../config/storage/mmkvStorage";
import { useNavigation, useRoute } from "@react-navigation/native";
import { debounce } from "lodash";
import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput as NativeTextInput,
  TouchableOpacity,
} from "react-native";
import { TextInput } from "react-native-paper";
import { useDispatch, useSelector } from "react-redux";
import { setActiveRide, setSelectedSegment } from "@/redux/slice/RideSlice";
import {
  getDeviceLocation,
  reverseGeocodeLocation,
  calculateStraightLineDistance,
  searchGeocodedLocations,
} from "@/src/services/maps/locationService";
import {
  isValidCoordinate,
  MapLocation,
} from "@/src/services/maps/mapTypes";
import { DEFAULT_BHUTAN_LOCATIONS } from "@/src/services/maps/defaultBhutanLocations";
import type { AddressItem } from "@/redux/slice/types";
import { useAppTheme } from "@/hooks/useAppTheme";

type LocationSearchStatus = "idle" | "loading" | "results" | "empty" | "error";
type SavedPlaceName = "home" | "work";
type LocationSuggestion = AddressItem & {
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  source?: MapLocation["source"];
  distanceMeters?: number;
  category?: MapLocation["category"];
  aliases?: string[];
};

const SAVED_PLACES_KEY = "saved_ride_places";
const isMapLocationSource = (value: unknown): value is MapLocation["source"] =>
  value === "gps" ||
  value === "search" ||
  value === "map" ||
  value === "saved" ||
  value === "recent" ||
  value === "preset";

const isAddressItem = (value: unknown): value is AddressItem => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const coordinates = item.coordinates;
  const formatting = item.structured_formatting;
  if (!coordinates || typeof coordinates !== "object" || !formatting || typeof formatting !== "object") {
    return false;
  }
  const coordinate = coordinates as Record<string, unknown>;
  const formatted = formatting as Record<string, unknown>;
  return (
    typeof item.place_id === "string" &&
    typeof item.description === "string" &&
    typeof formatted.main_text === "string" &&
    typeof formatted.secondary_text === "string" &&
    typeof coordinate.latitude === "number" &&
    coordinate.latitude >= -90 &&
    coordinate.latitude <= 90 &&
    typeof coordinate.longitude === "number" &&
    coordinate.longitude >= -180 &&
    coordinate.longitude <= 180
  );
};

const toLocationSuggestion = (location: MapLocation): LocationSuggestion => ({
  place_id: `${location.latitude.toFixed(6)},${location.longitude.toFixed(6)}`,
  description: location.address,
  structured_formatting: {
    main_text: location.name || location.address.split(",")[0],
    secondary_text: location.address,
  },
  coordinates: {
    latitude: location.latitude,
    longitude: location.longitude,
  },
  city: location.city,
  state: location.state,
  country: location.country,
  postalCode: location.postalCode,
  source: location.source,
  distanceMeters: location.distanceMeters,
  category: location.category,
  aliases: location.aliases,
});

const highlightedText = (
  text: string,
  query: string,
  highlightColor: string
): React.ReactNode => {
  const trimmedQuery = query.trim();
  const matchIndex = text.toLocaleLowerCase().indexOf(trimmedQuery.toLocaleLowerCase());
  if (!trimmedQuery || matchIndex < 0) return text;
  const matchEnd = matchIndex + trimmedQuery.length;
  return (
  <>
    {text.slice(0, matchIndex)}
    <ThemedText style={{ color: highlightColor, fontWeight: "700" }}>
      {text.slice(matchIndex, matchEnd)}
    </ThemedText>
    {text.slice(matchEnd)}
  </>
  );
};

function RideSearchScreen() {
  const { params } = useRoute<any>();
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const { mode, colors } = useAppTheme();
  const { loading } = useSelector((state: any) => state.contacts);
  const { recentList } = useSelector(
    (state: RootState) => state.recentDestinations
  );
  const {
    currentLocation,
    sourceLocationSelectionType,
    pickupLocation,
    destinationLocationSelectionType,
    dropLocation,
    pickupCity,
    dropCity,
  } = useSelector((state: any) => state?.location);
  // State for the TextInputs
  const [sourceAddress, setSourceAddress] = useState<string>("");
  const [destinationAddress, setDestinationAddress] = useState<string>("");
  const [sourceLatitude, setSourceLatitude] = useState<number | undefined>(
    undefined
  );
  const [sourceLongitude, setSourceLongitude] = useState<number | undefined>(
    undefined
  );
  const [destinationLatitude, setDestinationLatitude] = useState<
    number | undefined
  >(undefined);
  const [destinationLongitude, setDestinationLongitude] = useState<
    number | undefined
  >(undefined);
  const [cursorPosition, setCursorPosition] = useState<{
    start: number;
    end: number;
  }>({ start: 0, end: 0 });
  const [cursorPosition2, setCursorPosition2] = useState<{
    start: number;
    end: number;
  }>({ start: 0, end: 0 });
  // State for address suggestions
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searchStatus, setSearchStatus] = useState<LocationSearchStatus>("idle");
  const [savedPlaces, setSavedPlaces] = useState<
    Partial<Record<SavedPlaceName, MapLocation>>
  >({});
  const [isCurrentLocationLoading, setIsCurrentLocationLoading] = useState(false);
  const [isSourceActive, setIsSourceActive] = useState<boolean>(false);
  const suggestionSequence = useRef(0);
  const [isOverlayVisible, setOverlayVisible] = useState(false);
  const [selectedOption, setSelectedOption] = useState<"Self" | "Contact">(
    "Self"
  );
  const { translations, locale } = useLocalization();
  // Bottom sheet ref
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);
  const searchInputRef = useRef<
    NativeTextInput & React.ElementRef<typeof TextInput>
  >(null);
  const [hasNavigated, setHasNavigated] = useState(false);
  const activeAddress = isSourceActive ? sourceAddress : destinationAddress;

  useEffect(() => {
    if (!params?.focusSearch) return;
    if (typeof params.isSourceActive === "boolean") {
      setIsSourceActive(params.isSourceActive);
    }
    requestAnimationFrame(() => searchInputRef.current?.focus());
    navigation.setParams({ focusSearch: false });
  }, [navigation, params?.focusSearch, params?.isSourceActive]);

  // Handle map option card click - integrated map selection functionality
  const handleMapOptionClick = useCallback(() => {
    const activeLocation = isSourceActive ? pickupLocation : dropLocation;
    if (isSourceActive) {
      dispatch(setSourceLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
    } else {
      dispatch(setDestinationLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
    }
    
    const navigationParams = {
      isSourceActive,
      latitude: isSourceActive ? sourceLatitude : destinationLatitude,
      longitude: isSourceActive ? sourceLongitude : destinationLongitude,
      address: isSourceActive ? sourceAddress : destinationAddress,
      name: activeLocation?.name,
      city: activeLocation?.city,
      state: activeLocation?.state,
      country: activeLocation?.country,
      postalCode: activeLocation?.postalCode,
      source: activeLocation?.source,
      rideType_id: params?.rideType_id,
      returnToSearch: true,
    };
    
    navigation.navigate(ScreenRouteNames.SELECT_ON_MAP, navigationParams);
  }, [isSourceActive, pickupLocation, dropLocation, sourceLatitude, destinationLatitude, sourceLongitude, destinationLongitude, sourceAddress, destinationAddress, params?.rideType_id, dispatch, navigation]);

  useEffect(() => {
    if (currentLocation && !sourceLocationSelectionType) {
      setSourceAddress(currentLocation.address);
      setSourceLatitude(currentLocation.latitude);
      setSourceLongitude(currentLocation.longitude);
      dispatch(
        setSourceLocationSelectionType({
          type: LOCATION_INPUT_TYPES.DEFAULT,
        })
      );
    }
  }, [currentLocation, sourceLocationSelectionType, dispatch]);

  useEffect(() => {
    const loadSavedAddresses = async () => {
      try {
        const saved = await mmkvStorage.getItem("recent_destinations");
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            const recentItems = parsed.filter(isAddressItem);
            if (recentItems.length !== parsed.length) {
              Logger.warn("Ignored invalid entries in stored recent destinations.");
            }
            dispatch(setRecentDestinations(recentItems));
          } else {
            Logger.warn("Stored recent destinations have an invalid format.");
          }
        }

        const savedPlacesValue = await mmkvStorage.getItem(SAVED_PLACES_KEY);
        if (savedPlacesValue) {
          const parsed: unknown = JSON.parse(savedPlacesValue);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const validPlaces: Partial<Record<SavedPlaceName, MapLocation>> = {};
            for (const placeName of ["home", "work"] as const) {
              const place = (parsed as Record<string, unknown>)[placeName];
              if (!place || typeof place !== "object") continue;
              const candidate = place as Record<string, unknown>;
              const latitude = candidate.latitude;
              const longitude = candidate.longitude;
              const address = candidate.address;
              if (
                typeof latitude !== "number" ||
                typeof longitude !== "number" ||
                typeof address !== "string" ||
                !isValidCoordinate({ latitude, longitude })
              ) continue;
              validPlaces[placeName] = {
                latitude,
                longitude,
                address,
                name: typeof candidate.name === "string" ? candidate.name : undefined,
                city: typeof candidate.city === "string" ? candidate.city : undefined,
                source: "saved",
              };
            }
            setSavedPlaces(validPlaces);
          } else {
            Logger.warn("Stored saved places have an invalid format.");
          }
        }
      } catch (error) {
        Logger.error("Unable to load saved ride locations.", error);
      }
    };

    loadSavedAddresses();
  }, [dispatch]);

  const onBackPress = () => {
    dispatch(setSourceLocationSelectionType({ type: null }));
    dispatch(setPickupLocation({ pickupLocation: null }));
    dispatch(setDropLocation({ dropLocation: null }));
    dispatch(setDestinationLocationSelectionType({ type: null }));
    // Reset city data when navigating back
    dispatch(setPickupCity({ pickupCity: "" }));
    dispatch(setDropCity({ dropCity: "" }));
    navigation.navigate(ScreenRouteNames.MAIN_APP);
    return true; // Prevent default behavior
  };
  useEffect(() => {
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress
    );
    return () => {
      backHandler.remove();
    };
  }, [dispatch, navigation]);

  useEffect(() => {
    // Source location logic
    if (sourceLocationSelectionType === LOCATION_INPUT_TYPES.MAP) {
      if (pickupLocation) {
        setSourceAddress(pickupLocation.address);
        setSourceLatitude(pickupLocation.latitude);
        setSourceLongitude(pickupLocation.longitude);
        setSuggestions([]);
        setSearchStatus("idle");
      }
    } else if (sourceLocationSelectionType === LOCATION_INPUT_TYPES.DEFAULT) {
      if (currentLocation) {
        setSourceAddress(currentLocation.address);
        setSourceLatitude(currentLocation.latitude);
        setSourceLongitude(currentLocation.longitude);
      }
    }

    // Destination location logic
    if (
      destinationLocationSelectionType === LOCATION_INPUT_TYPES.MAP &&
      dropLocation
    ) {
      setDestinationAddress(dropLocation.address);
      setDestinationLatitude(dropLocation.latitude);
      setDestinationLongitude(dropLocation.longitude);
      setSuggestions([]);
      setSearchStatus("idle");
    }
  }, [
    pickupLocation,
    dropLocation,
    currentLocation,
    sourceLocationSelectionType,
    destinationLocationSelectionType,
  ]);
  // Separate effect to trigger navigation when all location fields are available
  useEffect(() => {
    if (hasNavigated) return; // Prevent duplicate navigation

    if (
      sourceAddress &&
      isValidCoordinate({ latitude: sourceLatitude, longitude: sourceLongitude }) &&
      destinationAddress &&
      isValidCoordinate({ latitude: destinationLatitude, longitude: destinationLongitude })
    ) {
      setHasNavigated(true);
      void handleRider(
        sourceLatitude,
        sourceLongitude,
        sourceAddress,
        destinationLatitude,
        destinationLongitude,
        destinationAddress
      );
    }
  }, [
    sourceAddress,
    sourceLatitude,
    sourceLongitude,
    destinationAddress,
    destinationLatitude,
    destinationLongitude,
    hasNavigated,
  ]);
  const handleBackNavigation = async () => {
    await onBackPress();
  };

  const handleSwapAddresses = () => {
    // Swap the addresses
    setSourceAddress(destinationAddress);
    setDestinationAddress(sourceAddress);
    setSourceLatitude(destinationLatitude);
    setSourceLongitude(destinationLongitude);
    setDestinationLatitude(sourceLatitude);
    setDestinationLongitude(sourceLongitude);
    
    // Swap city information in Redux using the values from the selector at component level
    dispatch(setPickupCity({ pickupCity: dropCity || "" }));
    dispatch(setDropCity({ dropCity: pickupCity || "" }));

  };

  const fetchAddressSuggestions = useCallback(async (query: string) => {
    const requestId = ++suggestionSequence.current;
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      setSuggestions([]);
      setSearchStatus("idle");
      return;
    }

    const pickupCoordinate = {
      latitude: sourceLatitude,
      longitude: sourceLongitude,
    };
    const nearby = isValidCoordinate(pickupCoordinate)
      ? pickupCoordinate
      : isValidCoordinate(currentLocation)
        ? currentLocation
        : undefined;
    const normalizedLocaleQuery = normalizedQuery.toLocaleLowerCase(locale);
    const matchingBhutanLocations = DEFAULT_BHUTAN_LOCATIONS.filter((location) =>
      [
        location.name,
        location.city,
        location.state,
        location.address,
        ...(location.aliases ?? []),
      ]
        .filter((part): part is string => !!part)
        .some((part) => part.toLocaleLowerCase(locale).includes(normalizedLocaleQuery))
    ).map((location) =>
      toLocationSuggestion({
        ...location,
        distanceMeters: nearby
          ? calculateStraightLineDistance(nearby, location)
          : undefined,
      })
    );

    if (normalizedQuery.length < 3) {
      setSuggestions(matchingBhutanLocations.slice(0, 5));
      setSearchStatus(matchingBhutanLocations.length ? "results" : "idle");
      return;
    }

    setSearchStatus("loading");
    try {
      const results = await searchGeocodedLocations(normalizedQuery, 8, nearby);
      if (requestId !== suggestionSequence.current) return;
      const combined = [...matchingBhutanLocations, ...results.map(toLocationSuggestion)];
      const seenCoordinates = new Set<string>();
      const uniqueResults = combined.filter((location) => {
        if (seenCoordinates.has(location.place_id)) return false;
        seenCoordinates.add(location.place_id);
        return true;
      });
      if (nearby) {
        uniqueResults.sort(
          (left, right) =>
            (left.distanceMeters ?? Number.POSITIVE_INFINITY) -
            (right.distanceMeters ?? Number.POSITIVE_INFINITY)
        );
      }
      const nextSuggestions = uniqueResults.slice(0, 6);
      setSuggestions(nextSuggestions);
      setSearchStatus(nextSuggestions.length ? "results" : "empty");
    } catch (error) {
      if (requestId === suggestionSequence.current) {
        Logger.warn("Platform location search is unavailable.", error);
        setSuggestions(matchingBhutanLocations.slice(0, 5));
        setSearchStatus(matchingBhutanLocations.length ? "results" : "error");
      }
    }
  }, [currentLocation, locale, sourceLatitude, sourceLongitude]);

  const debouncedFetchSuggestions = useMemo(
    () => debounce((query: string) => void fetchAddressSuggestions(query), 350),
    [fetchAddressSuggestions]
  );

  useEffect(() => {
    return () => {
      debouncedFetchSuggestions.cancel();
      suggestionSequence.current += 1;
    };
  }, [debouncedFetchSuggestions]);

  const handleInputChange = useCallback((text: string, isSource: boolean) => {
    suggestionSequence.current += 1;
    setHasNavigated(false);
    if (isSource) {
      setCursorPosition({
        start: text?.length,
        end: text?.length,
      });
      setSourceAddress(text);
      setSourceLatitude(undefined);
      setSourceLongitude(undefined);
      dispatch(setSourceLocationSelectionType({ type: LOCATION_INPUT_TYPES.SEARCH }));
      dispatch(setPickupLocation({ pickupLocation: null }));
      dispatch(setPickupCity({ pickupCity: "" }));
    } else {
      setCursorPosition2({
        start: text ? text?.length : 0,
        end: text ? text?.length : 0,
      });
      setDestinationAddress(text);
      setDestinationLatitude(undefined);
      setDestinationLongitude(undefined);
      dispatch(setDestinationLocationSelectionType({ type: LOCATION_INPUT_TYPES.SEARCH }));
      dispatch(setDropLocation({ dropLocation: null }));
      dispatch(setDropCity({ dropCity: "" }));
    }
    setSuggestions([]);
    setSearchStatus(text.trim().length >= 3 ? "loading" : "idle");
    debouncedFetchSuggestions(text);
  }, [debouncedFetchSuggestions, dispatch]);

  const submitAddressSearch = useCallback((isSource: boolean) => {
    const query = isSource ? sourceAddress : destinationAddress;
    if (!query.trim()) return;
    suggestionSequence.current += 1;
    debouncedFetchSuggestions.cancel();
    Keyboard.dismiss();
    void fetchAddressSuggestions(query);
  }, [
    debouncedFetchSuggestions,
    destinationAddress,
    fetchAddressSuggestions,
    sourceAddress,
  ]);
  // Clears the respective input field
  const handleClearInput = useCallback((isSource: boolean) => {
    suggestionSequence.current += 1;
    debouncedFetchSuggestions.cancel();
    setSuggestions([]);
    setSearchStatus("idle");
    setHasNavigated(false);
    if (isSource) {
      setSourceAddress("");
      setSourceLatitude(undefined);
      setSourceLongitude(undefined);
      dispatch(setCurrentLocation({ currentLocation: null }));
      dispatch(setSourceLocationSelectionType({ type: null }));
      dispatch(setPickupLocation({ pickupLocation: null }));
      // Clear pickup city when clearing source input
      dispatch(setPickupCity({ pickupCity: "" }));
    } else {
      setDestinationAddress("");
      // dispatch(setUserAddress({ destinationAddress: "" }));
      setDestinationLatitude(undefined);
      setDestinationLongitude(undefined);
      dispatch(setDestinationLocationSelectionType({ type: null }));
      dispatch(setDropLocation({ dropLocation: null }));
      // Clear drop city when clearing destination input
      dispatch(setDropCity({ dropCity: "" }));
    }
  }, [debouncedFetchSuggestions, dispatch]);

  // Search results are provisional until the user confirms the pin on the map.
  const handleSuggestionClick = useCallback((suggestion: LocationSuggestion | AddressItem) => {
    Keyboard.dismiss();
    const { latitude, longitude } = suggestion.coordinates;
    if (!isValidCoordinate({ latitude, longitude })) {
      Logger.warn("Ignored a location suggestion with invalid coordinates.");
      return;
    }
    suggestionSequence.current += 1;
    debouncedFetchSuggestions.cancel();
    const locationSource =
      "source" in suggestion && isMapLocationSource(suggestion.source)
        ? suggestion.source
        : "recent";
    navigation.navigate(ScreenRouteNames.SELECT_ON_MAP, {
      isSourceActive,
      latitude,
      longitude,
      address: suggestion.description,
      name: suggestion.structured_formatting.main_text,
      city:
        "city" in suggestion && typeof suggestion.city === "string"
          ? suggestion.city
          : undefined,
      state:
        "state" in suggestion && typeof suggestion.state === "string"
          ? suggestion.state
          : undefined,
      country:
        "country" in suggestion && typeof suggestion.country === "string"
          ? suggestion.country
          : undefined,
      postalCode:
        "postalCode" in suggestion && typeof suggestion.postalCode === "string"
          ? suggestion.postalCode
          : undefined,
      source: locationSource,
      rideType_id: params?.rideType_id,
      returnToSearch: true,
    });
  }, [
    debouncedFetchSuggestions,
    isSourceActive,
    navigation,
    params?.rideType_id,
  ]);

  const handleUseCurrentLocation = async () => {
    setIsCurrentLocationLoading(true);
    try {
      const location = await getDeviceLocation(true);
      dispatch(setCurrentLocation({ currentLocation: location }));
      handleSuggestionClick(toLocationSuggestion(location));
    } catch (error) {
      Logger.error("Unable to use the current device location.", error);
      Alert.alert(
        translations.currentLocationUnavailable,
        error instanceof Error
          ? error.message
          : translations.unableReadDeviceLocation
      );
    } finally {
      setIsCurrentLocationLoading(false);
    }
  };

  const handleSavePlace = async (placeName: SavedPlaceName) => {
    const address = isSourceActive ? sourceAddress : destinationAddress;
    const coordinate = {
      latitude: isSourceActive ? sourceLatitude : destinationLatitude,
      longitude: isSourceActive ? sourceLongitude : destinationLongitude,
    };
    if (!address.trim() || !isValidCoordinate(coordinate)) {
      Alert.alert(
        translations.chooseLocationFirst,
        translations.chooseLocationBeforeSaving
      );
      return;
    }

    const location: MapLocation = {
      ...coordinate,
      address,
      name: address.split(",")[0],
      city: isSourceActive ? pickupCity || undefined : dropCity || undefined,
      source: "saved",
    };
    const nextSavedPlaces = { ...savedPlaces, [placeName]: location };
    try {
      await mmkvStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(nextSavedPlaces));
      setSavedPlaces(nextSavedPlaces);
    } catch (error) {
      Logger.error(`Unable to save the ${placeName} address locally.`, error);
      Alert.alert(translations.unableToSaveAddress, translations.pleaseTryAgainLater);
    }
  };

  const renderLocationSuggestion = (
    suggestion: LocationSuggestion | AddressItem,
    iconName: "location-outline" | "time-outline" | "airplane-outline" | "business-outline",
    highlightQuery = ""
  ) => (
    <TouchableOpacity
      key={suggestion.place_id}
      style={[
        styles.suggestionCard,
        { backgroundColor: colors.tokens.background.surface },
      ]}
      onPress={() => handleSuggestionClick(suggestion)}
      accessibilityRole="button"
      accessibilityLabel={`${translations.selectOnMap}: ${suggestion.description}`}
      activeOpacity={0.7}
    >
      <ThemedView
        style={styles.suggestionIconColumn}
        >
        <ThemedView
          style={[
            styles.suggestionIconContainer,
            { backgroundColor: colors.tokens.background.subtle },
          ]}
        >
          <Ionicons
            name={
              "category" in suggestion && suggestion.category === "airport"
                ? "airplane-outline"
                : "category" in suggestion && suggestion.category === "landmark"
                  ? "business-outline"
                  : iconName
            }
            size={20}
            color={colors.tokens.action.primary}
          />
        </ThemedView>
        {"distanceMeters" in suggestion &&
        typeof suggestion.distanceMeters === "number" ? (
          <ThemedText
            style={[styles.suggestionDistance, { color: colors.tokens.text.secondary }]}
            numberOfLines={1}
          >
            ≈ {suggestion.distanceMeters < 1000
              ? `${Math.round(suggestion.distanceMeters)} m`
              : `${(suggestion.distanceMeters / 1000).toFixed(1)} km`}
          </ThemedText>
        ) : null}
        </ThemedView>
      <ThemedView style={styles.suggestionTextContainer}>
        <ThemedView style={styles.suggestionTitleRow}>
        <ThemedText
          style={[styles.suggestionTitle, { color: colors.tokens.text.primary }]}
          numberOfLines={1}
        >
          {highlightedText(
            suggestion.structured_formatting.main_text,
            highlightQuery,
            colors.tokens.action.primary
          )}
        </ThemedText>
        {iconName === "time-outline" ? (
          <ThemedText style={[styles.recentLabel, { color: colors.tokens.text.secondary }]}>
            {translations.recent}
          </ThemedText>
        ) : null}
        </ThemedView>
        <ThemedText
          style={[styles.suggestionAddress, { color: colors.tokens.text.secondary }]}
          numberOfLines={2}
        >
          {highlightedText(
            suggestion.structured_formatting.secondary_text,
            highlightQuery,
            colors.tokens.action.primary
          )}
        </ThemedText>
      </ThemedView>
    </TouchableOpacity>
  );

  const renderSavedPlace = (placeName: SavedPlaceName) => {
    const savedLocation = savedPlaces[placeName];
    const title = placeName === "home"
      ? translations.home
      : translations.work;
    return (
      <ThemedView
        key={placeName}
        style={[
          styles.savedPlaceRow,
          { backgroundColor: colors.tokens.background.surface },
        ]}
      >
        <TouchableOpacity
          style={styles.savedPlaceContent}
          onPress={() => {
            if (savedLocation) {
              handleSuggestionClick(toLocationSuggestion(savedLocation));
            } else {
              void handleSavePlace(placeName);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={savedLocation ? `Select saved ${title}` : `Save current location as ${title}`}
        >
          <ThemedView
            style={[
              styles.suggestionIconContainer,
              { backgroundColor: colors.tokens.background.subtle },
            ]}
          >
            <Ionicons
              name={placeName === "home" ? "home-outline" : "briefcase-outline"}
              size={20}
              color={colors.tokens.action.primary}
            />
          </ThemedView>
          <ThemedView style={styles.suggestionTextContainer}>
            <ThemedText style={[styles.suggestionTitle, { color: colors.tokens.text.primary }]}>
              {title}
            </ThemedText>
            <ThemedText
              style={[styles.suggestionAddress, { color: colors.tokens.text.secondary }]}
              numberOfLines={1}
            >
              {savedLocation?.address || translations.saveLocationAsHomeOrWork}
            </ThemedText>
          </ThemedView>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.savedPlaceAction}
          onPress={() => void handleSavePlace(placeName)}
          accessibilityRole="button"
          accessibilityLabel={`${savedLocation ? "Update" : "Save"} ${title} address`}
        >
          <ThemedText style={[
            styles.savedPlaceActionText,
            { color: colors.tokens.action.primary },
          ]}>
            {savedLocation ? translations.update : translations.save}
          </ThemedText>
        </TouchableOpacity>
      </ThemedView>
    );
  };

  const normalizedActiveQuery = activeAddress.trim().toLocaleLowerCase(locale);
  const visibleSavedPlaces = (["home", "work"] as const).filter((placeName) => {
    const savedLocation = savedPlaces[placeName];
    return (
      !normalizedActiveQuery ||
      Boolean(
        savedLocation &&
          `${placeName} ${savedLocation.address}`
              .toLocaleLowerCase(locale)
            .includes(normalizedActiveQuery)
      )
    );
  });
  const visibleRecentDestinations = recentList.filter(
    (item) =>
      !normalizedActiveQuery ||
      item.description.toLocaleLowerCase(locale).includes(normalizedActiveQuery)
  );
  const pickupCoordinate = {
    latitude: sourceLatitude,
    longitude: sourceLongitude,
  };
  const suggestionCenter = isValidCoordinate(pickupCoordinate)
    ? pickupCoordinate
    : isValidCoordinate(currentLocation)
      ? currentLocation
      : undefined;
  const visiblePopularLocations = DEFAULT_BHUTAN_LOCATIONS
    .filter(
      (location) =>
        !normalizedActiveQuery ||
        [
          location.name,
          location.address,
          location.city,
          ...(location.aliases ?? []),
        ]
          .filter((part): part is string => !!part)
          .some((part) =>
            part.toLocaleLowerCase(locale).includes(normalizedActiveQuery)
          )
    )
    .map((location) =>
      toLocationSuggestion({
        ...location,
        distanceMeters: suggestionCenter
          ? calculateStraightLineDistance(suggestionCenter, location)
          : undefined,
      })
    );

  // Handle open bottom sheet
  const handlePresentModalPress = useCallback(() => {
    Keyboard.dismiss();
    setOverlayVisible(true); // Show overlay when opening
    bottomSheetModalRef.current?.present();
  }, []);

  // Handle bottom sheet close
  const handleDismissModal = useCallback(() => {
    setOverlayVisible(false); // Hide overlay when closing
    bottomSheetModalRef.current?.dismiss();
  }, []);

  // This function is used to validate the input fields
  const handleValidation = (
    sourceLatitude: any,
    sourceLongitude: any,
    sourceAddress: any,
    destinationLatitude: any,
    destinationLongitude: any,
    destinationAddress: any
  ) => {
    if (
      !sourceAddress ||
      !destinationAddress ||
      !isValidCoordinate({ latitude: sourceLatitude, longitude: sourceLongitude }) ||
      !isValidCoordinate({ latitude: destinationLatitude, longitude: destinationLongitude })
    ) {
      return false;
    } else {
      return true;
    }
  };

  const handleRider = async (
    sourceLatitude: any,
    sourceLongitude: any,
    sourceAddress: any,
    destinationLatitude: any,
    destinationLongitude: any,
    destinationAddress: any
  ) => {
    if (
      !handleValidation(
        sourceLatitude,
        sourceLongitude,
        sourceAddress,
        destinationLatitude,
        destinationLongitude,
        destinationAddress
      )
    ) {
      return;
    }

    // Set pickup and drop locations in Redux
    dispatch(
      setPickupLocation({
        pickupLocation: {
          latitude: sourceLatitude,
          longitude: sourceLongitude,
          address: sourceAddress
        }
      })
    );
    
    dispatch(
      setDropLocation({
        dropLocation: {
          latitude: destinationLatitude,
          longitude: destinationLongitude,
          address: destinationAddress
        }
      })
    );
    
    if (!pickupCity && !dropCity) {
      try {
        const place = await reverseGeocodeLocation(
          { latitude: sourceLatitude, longitude: sourceLongitude },
          "search"
        );
        if (place?.city) dispatch(setPickupCity({ pickupCity: place.city }));
      } catch (error) {
        Logger.warn("Unable to resolve the pickup locality on this device.", error);
      }
    }

    const rideInfo = {
      source: {
        coordinates: [sourceLatitude, sourceLongitude],
        address: sourceAddress,
      },
      destination: {
        coordinates: [destinationLatitude, destinationLongitude],
        address: destinationAddress,
      },
      rideCategory: (params?.rideType_id && typeof params.rideType_id === 'string' && params.rideType_id.trim() !== '') ? parseInt(params.rideType_id) : 10, // Default to 10 (daily) if invalid
      segment_id: params?.segment_id || null,
      status: RIDE_STATUS_CODES?.DEFAULT,
    };
    dispatch(setActiveRide({ activeRide: rideInfo }));
    navigation.navigate(ScreenRouteNames.REQUEST_RIDE, { requestRideData: rideInfo });
  };

  // Inside RideSearchScreen component, add this validation function
  const validateLocationData = () => {
    if (
      !sourceAddress ||
      !isValidCoordinate({ latitude: sourceLatitude, longitude: sourceLongitude })
    ) {
      return {
        isValid: false,
        message:
          translations.pleaseSelectPickupLocation ||
          "Please select pickup location",
      };
    }

    if (
      !destinationAddress ||
      !isValidCoordinate({ latitude: destinationLatitude, longitude: destinationLongitude })
    ) {
      return {
        isValid: false,
        message:
          translations.pleaseSelectDestinationLocation ||
          "Please select destination location",
      };
    }

    return { isValid: true, message: "" };
  };

  const handleShowRides = () => {
    const validation = validateLocationData();

    if (!validation.isValid) {
      Alert.alert(translations.locationRequired, validation.message);
      return;
    }

    try {
      setHasNavigated(true);
      void handleRider(
        sourceLatitude,
        sourceLongitude,
        sourceAddress,
        destinationLatitude,
        destinationLongitude,
        destinationAddress
      );
    } catch (error) {
      Logger.error("Error navigating to rides screen:", error);
      Alert.alert(
        translations.error,
        translations.errorNavigatingToRidesScreen || "An error occurred. Please try again."
      );
    }
  };

  useEffect(() => {
    if (params?.segment_id) {
      dispatch(setSelectedSegment({ selectedSegment: params.segment_id }));
    }
  }, [params?.segment_id, dispatch]);

  return (
    <>
    <StatusBar
      barStyle={mode === "dark" ? "light-content" : "dark-content"}
      backgroundColor={colors.tokens.background.canvas}
      translucent={false}
    />
      <BottomSheetModalProvider>
        <KeyboardAvoidingView
          style={[
            styles.container,
            { backgroundColor: colors.tokens.background.canvas },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
        >
          {/* Modern Header */}
          <ThemedView style={styles.headerContainer}>
            <ThemedView style={styles.header}>
              <TouchableOpacity
                onPress={onBackPress}
                style={[
                  styles.backButton,
                  { backgroundColor: colors.tokens.background.surface },
                ]}
                accessibilityLabel={translations.back}
              >
                <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
              </TouchableOpacity>
              <ThemedText style={styles.headerTitle} fontWeight="semibold">
                {isSourceActive ? translations.pickup : translations.drop}
              </ThemedText>
              <Pressable
                style={styles.rideContainer}
                onPress={handlePresentModalPress}
              >
                <ThemedView style={styles.riderOption}>
                  <Feather
                    name="user"
                    size={18}
                    color={colors.tokens.action.primary}
                    style={styles.icon}
                  />
                  <ThemedText style={styles.title}>{translations.selectRider}</ThemedText>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color={colors.tokens.action.primary}
                    style={styles.icon}
                  />
                </ThemedView>
              </Pressable>
            </ThemedView>

            {/* Modern Input Card */}
            <ThemedView style={styles.inputCard}>
              <ThemedView style={styles.rideSelectionContainer}>
                <ThemedView style={styles.inputColumn}>
                  <ThemedView style={styles.locationTargetSelector}>
                    {([true, false] as const).map((isSource) => (
                      <TouchableOpacity
                        key={isSource ? "pickup" : "drop"}
                        style={[
                          styles.locationTarget,
                          isSource === isSourceActive && {
                            backgroundColor: colors.tokens.selection.background,
                          },
                        ]}
                        onPress={() => {
                          if (isSource === isSourceActive) return;
                          suggestionSequence.current += 1;
                          debouncedFetchSuggestions.cancel();
                          setIsSourceActive(isSource);
                          setSuggestions([]);
                          const nextAddress = isSource
                            ? sourceAddress
                            : destinationAddress;
                          if (nextAddress.trim().length >= 3) {
                            setSearchStatus("loading");
                            debouncedFetchSuggestions(nextAddress);
                          } else {
                            setSearchStatus("idle");
                          }
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSource === isSourceActive }}
                      >
                        <ThemedText
                          style={[
                            styles.locationTargetText,
                            {
                              color: isSource === isSourceActive
                                ? colors.tokens.action.primary
                                : colors.tokens.text.secondary,
                            },
                          ]}
                        >
                          {isSource ? translations.pickup : translations.drop}
                        </ThemedText>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      style={styles.swapLocationsButton}
                      onPress={handleSwapAddresses}
                      accessibilityRole="button"
                      accessibilityLabel={translations.swapLocations}
                    >
                      <Ionicons
                        name="swap-vertical"
                        size={20}
                        color={colors.tokens.action.primary}
                      />
                    </TouchableOpacity>
                  </ThemedView>
                  <TextInput
                    ref={searchInputRef}
                    mode="outlined"
                    placeholder={
                      isSourceActive
                        ? translations.sourceAddress
                        : translations.destinationAddress
                    }
                    style={[
                      styles.modernInput,
                      {
                        backgroundColor: colors.tokens.background.surface,
                        color: colors.tokens.text.primary,
                      },
                    ]}
                    placeholderTextColor={colors.tokens.text.secondary}
                    value={activeAddress}
                    outlineColor={colors.tokens.border.control}
                    onChangeText={(text) => handleInputChange(text, isSourceActive)}
                    autoFocus
                    activeOutlineColor={colors.tokens.action.primary}
                    allowFontScaling={false}
                    onFocus={() => {
                      suggestionSequence.current += 1;
                      debouncedFetchSuggestions.cancel();
                      if (activeAddress.trim().length >= 3) {
                        setSearchStatus("loading");
                        debouncedFetchSuggestions(activeAddress);
                      } else {
                        setSuggestions([]);
                        setSearchStatus("idle");
                      }
                    }}
                    onEndEditing={() => {
                      if (isSourceActive) {
                        setCursorPosition({ start: 0, end: 0 });
                      } else {
                        setCursorPosition2({ start: 0, end: 0 });
                      }
                    }}
                    selection={isSourceActive ? cursorPosition : cursorPosition2}
                    onSubmitEditing={() => submitAddressSearch(isSourceActive)}
                    right={
                      activeAddress.length > 0 ? (
                        <TextInput.Icon
                          onPress={() => handleClearInput(isSourceActive)}
                          icon="close-circle"
                          size={20}
                        />
                      ) : undefined
                    }
                  />
                </ThemedView>
              </ThemedView>
            </ThemedView>
          </ThemedView>

          {/* Content Area */}
          <ThemedView style={styles.contentContainer}>
            {/* Map Option Card */}
            <TouchableOpacity 
              style={[
                styles.mapOptionCard,
                { backgroundColor: colors.tokens.background.surface },
              ]}
              onPress={handleMapOptionClick}
              activeOpacity={0.7}
              accessibilityLabel={translations.selectOnMap}
              accessibilityHint={translations.selectOnMap}
              accessibilityRole="button"
            >
              <ThemedView style={styles.mapOptionContent}>
                <MaterialIcons
                  name="pin-drop"
                  size={24}
                  color={colors.tokens.action.primary}
                  style={styles.mapIcon}
                />
                <ThemedText style={styles.mapOptionText}>{translations.selectOnMap}</ThemedText>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.tokens.text.secondary}
                />
              </ThemedView>
            </TouchableOpacity>

            {/* Suggestions List */}
            <ThemedView style={styles.suggestionsContainer}>
              <ScrollView
                style={styles.suggestionsScroll}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator
              >
                <TouchableOpacity
                  style={[
                    styles.suggestionCard,
                    { backgroundColor: colors.tokens.background.surface },
                  ]}
                  onPress={() => void handleUseCurrentLocation()}
                  disabled={isCurrentLocationLoading}
                  accessibilityRole="button"
                  accessibilityLabel={translations.currentLocation}
                  activeOpacity={0.7}
                >
                  <ThemedView
                    style={[
                      styles.suggestionIconContainer,
                      { backgroundColor: colors.tokens.background.subtle },
                    ]}
                  >
                    {isCurrentLocationLoading ? (
                      <ActivityIndicator size="small" color={colors.tokens.action.primary} />
                    ) : (
                      <Ionicons
                        name="navigate-outline"
                        size={20}
                        color={colors.tokens.action.primary}
                      />
                    )}
                  </ThemedView>
                  <ThemedView style={styles.suggestionTextContainer}>
                    <ThemedText style={[
                      styles.suggestionTitle,
                      { color: colors.tokens.text.primary },
                    ]}>{translations.currentLocation}</ThemedText>
                            <ThemedText style={[
                              styles.suggestionAddress,
                              { color: colors.tokens.text.secondary },
                            ]}>
                      {translations.useCurrentPosition}
                    </ThemedText>
                  </ThemedView>
                </TouchableOpacity>

                {visibleSavedPlaces.length > 0 ? (
                  <>
                    <ThemedText style={[
                      styles.sectionTitle,
                      { color: colors.tokens.text.primary },
                    ]}>{translations.savedPlaces}</ThemedText>
                    {visibleSavedPlaces.map(renderSavedPlace)}
                  </>
                ) : null}

                {visibleRecentDestinations.length > 0 ? (
                  <>
                    <ThemedText style={[
                      styles.sectionTitle,
                      { color: colors.tokens.text.primary },
                    ]}>{translations.recentDestinations}</ThemedText>
                    {visibleRecentDestinations.map((item) =>
                      renderLocationSuggestion(item, "time-outline")
                    )}
                  </>
                ) : null}

                {visiblePopularLocations.length > 0 ? (
                  <>
                    <ThemedText style={[
                      styles.sectionTitle,
                      { color: colors.tokens.text.primary },
                    ]}>
                      {translations.popularBhutanLocations}
                    </ThemedText>
                    {visiblePopularLocations.map((item) =>
                      renderLocationSuggestion(item, "location-outline")
                    )}
                  </>
                ) : null}

                {suggestions.length > 0 ? (
                  <>
                    <ThemedText style={[
                      styles.sectionTitle,
                      { color: colors.tokens.text.primary },
                    ]}>{translations.searchSuggestions}</ThemedText>
                    {suggestions.map((item) =>
                      renderLocationSuggestion(
                        item,
                        recentList.some((recent) => recent.place_id === item.place_id)
                          ? "time-outline"
                          : "location-outline",
                        activeAddress
                      )
                    )}
                  </>
                ) : null}

                {activeAddress.trim().length > 0 && searchStatus === "loading" ? (
                  <ThemedView style={styles.searchFeedback}>
                    <ActivityIndicator size="small" color={colors.tokens.action.primary} />
                    <ThemedText style={styles.searchFeedbackText}>
                      {translations.searchingNearby}
                    </ThemedText>
                  </ThemedView>
                ) : null}

                {activeAddress.trim().length >= 3 && searchStatus === "empty" ? (
                  <ThemedText style={styles.searchFeedbackText}>
                    {translations.noMatchingLocations}
                  </ThemedText>
                ) : null}

                {activeAddress.trim().length >= 3 && searchStatus === "error" ? (
                  <TouchableOpacity
                    style={styles.searchRetry}
                    onPress={() => submitAddressSearch(isSourceActive)}
                    accessibilityRole="button"
                  >
                    <ThemedText style={[
                      styles.searchFeedbackText,
                      { color: colors.tokens.action.primary },
                    ]}>
                      {translations.searchUnavailableTapToRetry}
                    </ThemedText>
                  </TouchableOpacity>
                ) : null}

                {activeAddress.trim().length > 0 &&
                activeAddress.trim().length < 3 &&
                suggestions.length === 0 ? (
                  <ThemedText style={styles.searchFeedbackText}>
                    {translations.searchAddressesAndLandmarks}
                  </ThemedText>
                ) : null}
              </ScrollView>
            </ThemedView>
          </ThemedView>

          {/* Modern Show Rides Button */}
          <ThemedView style={styles.showRidesButtonContainer}>
            <TouchableOpacity
              style={[
                styles.showRidesButton,
                { backgroundColor: colors.tokens.action.primary },
              ]}
              onPress={handleShowRides}
              activeOpacity={0.9}
            >
              <ThemedText style={styles.showRidesButtonText}>
                {translations.showRides || "Show Rides"}
              </ThemedText>
              <Ionicons name="arrow-forward" size={20} color={colors.tokens.action.onPrimary} />
            </TouchableOpacity>
          </ThemedView>

          {isOverlayVisible && <ThemedView style={styles.overlay} />}
          
          {/* Modern Bottom Sheet */}
          <BottomSheetModal
            ref={bottomSheetModalRef}
            snapPoints={["39%"]}
            onDismiss={handleDismissModal}
            backgroundStyle={[
              styles.bottomSheetBackground,
              { backgroundColor: colors.tokens.background.surface },
            ]}
            handleIndicatorStyle={[
              styles.bottomSheetIndicator,
              { backgroundColor: colors.tokens.border.subtle },
            ]}
          >
            <ThemedView style={styles.bottomSheetContent}>
              <ThemedText style={styles.bottomSheetTitle}>
                {translations.someoneElseTakingThisRide}
              </ThemedText>
              <ThemedText style={styles.bottomSheetDesc}>
                {translations.chooseAContact}
              </ThemedText>
              
              <ThemedView style={styles.horizontalLine} />

              <ThemedView style={styles.radioGroup}>
                <TouchableOpacity
                  onPress={() => setSelectedOption("Self")}
                  style={styles.radioRow}
                  activeOpacity={0.7}
                >
                  <RadioButton
                    selected={selectedOption === "Self"}
                    onPress={() => setSelectedOption("Self")}
                  />
                  <ThemedText style={styles.radioText}>{translations.self}</ThemedText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setSelectedOption("Contact")}
                  style={styles.radioRow}
                  activeOpacity={0.7}
                >
                  <RadioButton
                    selected={selectedOption === "Contact"}
                    onPress={() => setSelectedOption("Contact")}
                  />
                  <ThemedText style={styles.radioText}>
                    {translations.chooseAnotherContact}
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>

              <ThemedView style={styles.buttonGroup}>
                <TouchableOpacity
                  style={[
                    styles.skipButton,
                    { backgroundColor: colors.tokens.background.subtle },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    handleDismissModal();
                    if (
                      handleValidation(
                        sourceLatitude,
                        sourceLongitude,
                        sourceAddress,
                        destinationLatitude,
                        destinationLongitude,
                        destinationAddress
                      )
                    ) {
                      void handleRider(
                        sourceLatitude,
                        sourceLongitude,
                        sourceAddress,
                        destinationLatitude,
                        destinationLongitude,
                        destinationAddress
                      );
                    }
                  }}
                >
                  <ThemedText style={styles.skipButtonText}>{translations.skip}</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.continueButton,
                    { backgroundColor: colors.tokens.action.primary },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    handleDismissModal();
                    if (selectedOption === "Contact") {
                      navigation.navigate(ScreenRouteNames.SELECT_CONTACT_SCREEN, {
                        mode: "ride_recipient",
                      });
                      return;
                    }
                    if (
                      handleValidation(
                        sourceLatitude,
                        sourceLongitude,
                        sourceAddress,
                        destinationLatitude,
                        destinationLongitude,
                        destinationAddress
                      )
                    ) {
                      void handleRider(
                        sourceLatitude,
                        sourceLongitude,
                        sourceAddress,
                        destinationLatitude,
                        destinationLongitude,
                        destinationAddress
                      );
                    } else {
                      requestAnimationFrame(() => searchInputRef.current?.focus());
                    }
                  }}
                >
                  <ThemedText style={styles.buttonText}>
                    {loading ? translations.loading : translations.continue}
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            </ThemedView>
          </BottomSheetModal>
        </KeyboardAvoidingView>
      </BottomSheetModalProvider>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.gray,
  },
  headerContainer: {
    backgroundColor: Colors.light.white,
    paddingTop: Platform.OS === 'ios' ? 45 : 25,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.gray,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: Colors.light.text,
    flex: 1,
    textAlign: "center",
    marginHorizontal: 16,
  },
  rideContainer: {
    opacity: 0, // Keep hidden as per original functionality
  },
  riderOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.light.gray,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  icon: {
    marginHorizontal: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: "500",
    color: Colors.light.primary,
  },
  inputCard: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 16,
    backgroundColor: Colors.light.white,
    borderRadius: 16,
    padding: 12,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  rideSelectionContainer: {
    width: "100%",
  },
  inputColumn: {
    width: "100%",
  },
  locationTargetSelector: {
    flexDirection: "row",
    alignSelf: "stretch",
    justifyContent: "space-between",
    padding: 3,
    borderRadius: 12,
    backgroundColor: Colors.light.tokens.background.subtle,
    marginBottom: 10,
  },
  locationTarget: {
    minWidth: 78,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  locationTargetText: {
    fontSize: 13,
    fontWeight: "600",
  },
  swapLocationsButton: {
    width: 40,
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  modernInput: {
    backgroundColor: Colors.light.gray,
    borderRadius: 14,
    fontSize: 16,
    minHeight: 52,
    paddingVertical: 8,
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  mapOptionCard: {
    backgroundColor: Colors.light.white,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  mapOptionContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mapIcon: {
    marginRight: 12,
  },
  mapOptionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: "#1A1A1A",
  },
  suggestionsContainer: {
    flex: 1,
    paddingBottom: 80,
  },
  suggestionsScroll: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A1A1A",
    marginBottom: 10,
    marginLeft: 4,
  },
  suggestionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.light.tokens.border.subtle,
    borderStyle: "dotted",
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  suggestionIconColumn: {
    width: 68,
    alignItems: "center",
    marginRight: 10,
  },
  suggestionDistance: {
    maxWidth: 68,
    marginTop: 4,
    fontSize: 12,
    textAlign: "center",
  },
  suggestionIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  suggestionTextContainer: {
    flex: 1,
  },
  suggestionTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1A1A1A",
    marginBottom: 2,
  },
  suggestionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recentLabel: {
    fontSize: 13,
    color: Colors.light.primary,
    fontWeight: "500",
    marginLeft: 8,
  },
  suggestionAddress: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 20,
  },
  savedPlaceRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    marginBottom: 6,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 4,
    elevation: 2,
  },
  savedPlaceContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
  },
  savedPlaceAction: {
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  savedPlaceActionText: {
    fontSize: 13,
    fontWeight: "600",
  },
  searchFeedback: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchFeedbackText: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Colors.light.tokens.text.secondary,
    fontSize: 14,
    lineHeight: 20,
  },
  searchRetry: {
    alignSelf: "flex-start",
  },
  showRidesButtonContainer: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
    zIndex: 10,
  },
  showRidesButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  showRidesButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
    marginRight: 8,
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
  },
  bottomSheetBackground: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  bottomSheetIndicator: {
    backgroundColor: "#E2E8F0",
    width: 40,
    height: 4,
  },
  bottomSheetContent: {
    padding: 24,
    flex: 1,
  },
  bottomSheetTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1A1A1A",
    marginBottom: 8,
  },
  bottomSheetDesc: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 20,
  },
  horizontalLine: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 20,
  },
  radioGroup: {
    marginBottom: 24,
  },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  radioText: {
    fontSize: 16,
    color: "#1A1A1A",
    marginLeft: 12,
    fontWeight: "400",
  },
  buttonGroup: {
    flexDirection: "row",
    gap: 12,
  },
  skipButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  skipButtonText: {
    color: "#64748B",
    fontSize: 16,
    fontWeight: "500",
  },
  continueButton: {
    flex: 1,
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  
  // Legacy styles for compatibility - keeping original selectors but with updated values
  input: {
    width: "100%",
    backgroundColor: "#F8FAFC",
    borderColor: "transparent",
    height: normalizeHeight(32),
    justifyContent: "center",
    borderRadius: 6,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1A1A1A",
    marginBottom: 4,
  },
  resultAddress: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 20,
  },
});

export default RideSearchScreen;
