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
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  View,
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
import {
  fetchSavedPlaces,
  SavedPlaceItem,
  savedPlaceToMapLocation,
} from "@/src/services/savedPlacesService";
import { DEFAULT_BHUTAN_LOCATIONS } from "@/src/services/maps/defaultBhutanLocations";
import type { AddressItem } from "@/redux/slice/types";
import { useAppTheme } from "@/hooks/useAppTheme";

type LocationSearchStatus = "idle" | "loading" | "results" | "empty" | "error";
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

const iconForSavedPlace = (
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
  const [favouritePlaces, setFavouritePlaces] = useState<SavedPlaceItem[]>([]);
  const [isCurrentLocationLoading, setIsCurrentLocationLoading] = useState(false);
  const [isSourceActive, setIsSourceActive] = useState<boolean>(Boolean(params?.isSourceActive));
  const suggestionSequence = useRef(0);
  const [isOverlayVisible, setOverlayVisible] = useState(false);
  const [selectedOption, setSelectedOption] = useState<"Self" | "Contact">(
    "Self"
  );
  const { translations, locale } = useLocalization();
  const insets = useSafeAreaInsets();
  // Bottom sheet ref
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);
  const sourceInputRef = useRef<
    NativeTextInput & React.ElementRef<typeof TextInput>
  >(null);
  const destinationInputRef = useRef<
    NativeTextInput & React.ElementRef<typeof TextInput>
  >(null);
  const activeAddress = isSourceActive ? sourceAddress : destinationAddress;

  useEffect(() => {
    if (!params?.focusSearch) return;
    const focusSource = typeof params.isSourceActive === "boolean" ? params.isSourceActive : false;
    setIsSourceActive(focusSource);
    requestAnimationFrame(() => {
      if (focusSource) sourceInputRef.current?.focus();
      else destinationInputRef.current?.focus();
    });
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
    const loadRecentDestinations = async () => {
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
      } catch (error) {
        Logger.error("Unable to load saved recent destinations.", error);
      }
    };

    void loadRecentDestinations();
  }, [dispatch]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void fetchSavedPlaces().then((items) => {
        if (active) setFavouritePlaces(items);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  // Sync confirmed Redux pickup/drop when opening or returning to Search
  useEffect(() => {
    if (pickupLocation && isValidCoordinate(pickupLocation)) {
      const addr = (pickupLocation as { address?: string }).address;
      if (addr) setSourceAddress(addr);
      setSourceLatitude(pickupLocation.latitude);
      setSourceLongitude(pickupLocation.longitude);
    }
    if (dropLocation && isValidCoordinate(dropLocation)) {
      const addr = (dropLocation as { address?: string }).address;
      if (addr) setDestinationAddress(addr);
      setDestinationLatitude(dropLocation.latitude);
      setDestinationLongitude(dropLocation.longitude);
    }
  }, [pickupLocation, dropLocation]);

  const onBackPress = useCallback(() => {
    Keyboard.dismiss();
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ScreenRouteNames.MAIN_APP);
    }
    return true;
  }, [navigation]);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress
    );
    return () => {
      backHandler.remove();
    };
  }, [onBackPress]);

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
  const handleBackNavigation = () => {
    onBackPress();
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
    setIsSourceActive(isSource);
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
  // Clears the respective input field independently
  const handleClearInput = useCallback((isSource: boolean) => {
    suggestionSequence.current += 1;
    debouncedFetchSuggestions.cancel();
    setSuggestions([]);
    setSearchStatus("idle");
    setIsSourceActive(isSource);
    if (isSource) {
      setSourceAddress("");
      setSourceLatitude(undefined);
      setSourceLongitude(undefined);
      dispatch(setCurrentLocation({ currentLocation: null }));
      dispatch(setSourceLocationSelectionType({ type: null }));
      dispatch(setPickupLocation({ pickupLocation: null }));
      dispatch(setPickupCity({ pickupCity: "" }));
    } else {
      setDestinationAddress("");
      setDestinationLatitude(undefined);
      setDestinationLongitude(undefined);
      dispatch(setDestinationLocationSelectionType({ type: null }));
      dispatch(setDropLocation({ dropLocation: null }));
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

  const handleSelectFavouritePlace = useCallback(
    (place: SavedPlaceItem) => {
      Keyboard.dismiss();
      suggestionSequence.current += 1;
      debouncedFetchSuggestions.cancel();
      setSuggestions([]);
      setSearchStatus("idle");
      const loc = savedPlaceToMapLocation(place);
      if (isSourceActive) {
        setSourceAddress(loc.address);
        setSourceLatitude(loc.latitude);
        setSourceLongitude(loc.longitude);
        dispatch(setPickupLocation({ pickupLocation: loc }));
        dispatch(setSourceLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
        if (!destinationAddress) {
          setIsSourceActive(false);
          requestAnimationFrame(() => destinationInputRef.current?.focus());
        }
      } else {
        setDestinationAddress(loc.address);
        setDestinationLatitude(loc.latitude);
        setDestinationLongitude(loc.longitude);
        dispatch(setDropLocation({ dropLocation: loc }));
        dispatch(setDestinationLocationSelectionType({ type: LOCATION_INPUT_TYPES.MAP }));
      }
    },
    [debouncedFetchSuggestions, destinationAddress, dispatch, isSourceActive],
  );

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

  const renderFavouritePlace = (place: SavedPlaceItem) => (
    <TouchableOpacity
      key={place.id}
      style={[
        styles.savedPlaceRow,
        {
          backgroundColor: colors.tokens.background.surface,
          borderColor: colors.tokens.border.subtle,
        },
      ]}
      onPress={() => handleSelectFavouritePlace(place)}
      accessibilityRole="button"
      accessibilityLabel={`Select ${place.customName} for ${isSourceActive ? "pickup" : "destination"}`}
    >
      <View
        style={[
          styles.suggestionIconContainer,
          { backgroundColor: colors.tokens.background.subtle },
        ]}
      >
        <Ionicons
          name={iconForSavedPlace(place)}
          size={20}
          color={colors.tokens.action.primary}
        />
      </View>
      <View style={styles.suggestionTextContainer}>
        <ThemedText style={[styles.suggestionTitle, { color: colors.tokens.text.primary }]}>
          {place.customName}
        </ThemedText>
        <ThemedText
          style={[styles.suggestionAddress, { color: colors.tokens.text.secondary }]}
          numberOfLines={1}
        >
          {place.addressText}
        </ThemedText>
      </View>
      <ThemedText style={[styles.savedPlaceActionText, { color: colors.tokens.action.primary }]}>
        {isSourceActive ? "Pickup" : "Drop"}
      </ThemedText>
    </TouchableOpacity>
  );

  const normalizedActiveQuery = activeAddress.trim().toLocaleLowerCase(locale);
  const visibleSavedPlaces = favouritePlaces.filter(
    (place) =>
      !normalizedActiveQuery ||
      `${place.customName} ${place.addressText}`
        .toLocaleLowerCase(locale)
        .includes(normalizedActiveQuery),
  );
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
          <ThemedView
            style={[
              styles.headerContainer,
              {
                backgroundColor: colors.tokens.background.surface,
                paddingTop: Math.max(insets.top + 4, Platform.OS === "ios" ? 45 : 16),
              },
            ]}
          >
            <ThemedView style={[styles.header, { backgroundColor: colors.tokens.background.surface }]}>
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={[
                  styles.backButton,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderColor: colors.tokens.border.subtle,
                  },
                ]}
                accessibilityLabel={translations.back}
                accessibilityRole="button"
              >
                <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
              </TouchableOpacity>
              <ThemedText
                style={[styles.headerTitle, { color: colors.tokens.text.primary }]}
                fontWeight="semibold"
              >
                Plan your ride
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

            {/* Two Vertically Aligned, Equal-Width Source & Destination Fields */}
            <View
              style={[
                styles.inputCard,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.subtle,
                },
              ]}
            >
              <View style={styles.verticalFieldsRow}>
                <View style={styles.verticalFieldsColumn}>
                  <View style={styles.fieldLine}>
                    <Ionicons
                      name="radio-button-on"
                      size={18}
                      color={colors.tokens.map.pickup}
                      style={styles.fieldLeadIcon}
                    />
                    <TextInput
                      ref={sourceInputRef}
                      mode="outlined"
                      placeholder={translations.sourceAddress || "Pickup location"}
                      style={[
                        styles.modernInput,
                        {
                          backgroundColor: colors.tokens.background.surface,
                          color: colors.tokens.text.primary,
                        },
                      ]}
                      textColor={colors.tokens.text.primary}
                      placeholderTextColor={colors.tokens.text.secondary}
                      value={sourceAddress}
                      outlineColor={
                        isSourceActive ? colors.tokens.action.primary : colors.tokens.border.control
                      }
                      activeOutlineColor={colors.tokens.action.primary}
                      onChangeText={(text) => handleInputChange(text, true)}
                      onFocus={() => {
                        setIsSourceActive(true);
                        suggestionSequence.current += 1;
                        debouncedFetchSuggestions.cancel();
                        if (sourceAddress.trim().length >= 3) {
                          setSearchStatus("loading");
                          debouncedFetchSuggestions(sourceAddress);
                        } else {
                          setSuggestions([]);
                          setSearchStatus("idle");
                        }
                      }}
                      onEndEditing={() => setCursorPosition({ start: 0, end: 0 })}
                      selection={cursorPosition}
                      onSubmitEditing={() => submitAddressSearch(true)}
                      right={
                        sourceAddress.length > 0 ? (
                          <TextInput.Icon
                            onPress={() => handleClearInput(true)}
                            icon="close-circle"
                            size={20}
                          />
                        ) : undefined
                      }
                    />
                  </View>

                  <View style={styles.fieldLine}>
                    <Ionicons
                      name="location"
                      size={18}
                      color={colors.tokens.map.destination}
                      style={styles.fieldLeadIcon}
                    />
                    <TextInput
                      ref={destinationInputRef}
                      mode="outlined"
                      placeholder={translations.destinationAddress || "Destination location"}
                      style={[
                        styles.modernInput,
                        {
                          backgroundColor: colors.tokens.background.surface,
                          color: colors.tokens.text.primary,
                        },
                      ]}
                      textColor={colors.tokens.text.primary}
                      placeholderTextColor={colors.tokens.text.secondary}
                      value={destinationAddress}
                      outlineColor={
                        !isSourceActive ? colors.tokens.action.primary : colors.tokens.border.control
                      }
                      activeOutlineColor={colors.tokens.action.primary}
                      onChangeText={(text) => handleInputChange(text, false)}
                      autoFocus={!params?.isSourceActive}
                      onFocus={() => {
                        setIsSourceActive(false);
                        suggestionSequence.current += 1;
                        debouncedFetchSuggestions.cancel();
                        if (destinationAddress.trim().length >= 3) {
                          setSearchStatus("loading");
                          debouncedFetchSuggestions(destinationAddress);
                        } else {
                          setSuggestions([]);
                          setSearchStatus("idle");
                        }
                      }}
                      onEndEditing={() => setCursorPosition2({ start: 0, end: 0 })}
                      selection={cursorPosition2}
                      onSubmitEditing={() => submitAddressSearch(false)}
                      right={
                        destinationAddress.length > 0 ? (
                          <TextInput.Icon
                            onPress={() => handleClearInput(false)}
                            icon="close-circle"
                            size={20}
                          />
                        ) : undefined
                      }
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.swapLocationsButton,
                    { backgroundColor: colors.tokens.background.subtle },
                  ]}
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
              </View>
            </View>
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

                <View style={styles.sectionHeaderRow}>
                  <ThemedText style={[
                    styles.sectionTitle,
                    { color: colors.tokens.text.primary, marginBottom: 0 },
                  ]}>
                    Favourite Places ({isSourceActive ? "Pickup" : "Destination"})
                  </ThemedText>
                  <TouchableOpacity
                    onPress={() => navigation.navigate(ScreenRouteNames.SETTINGS_SCREEN)}
                    accessibilityRole="button"
                    accessibilityLabel="Manage favourite places in Settings"
                  >
                    <ThemedText style={{ color: colors.tokens.action.primary, fontSize: 13, fontWeight: "600" }}>
                      Manage
                    </ThemedText>
                  </TouchableOpacity>
                </View>
                {visibleSavedPlaces.length > 0 ? (
                  visibleSavedPlaces.map(renderFavouritePlace)
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.savedPlaceRow,
                      {
                        backgroundColor: colors.tokens.background.surface,
                        borderColor: colors.tokens.border.subtle,
                      },
                    ]}
                    onPress={() => navigation.navigate(ScreenRouteNames.SETTINGS_SCREEN)}
                  >
                    <ThemedText style={[styles.suggestionAddress, { color: colors.tokens.text.secondary, flex: 1 }]}>
                      Save Home, Office, or College in Settings for one-tap selection.
                    </ThemedText>
                    <Ionicons name="chevron-forward" size={18} color={colors.tokens.text.secondary} />
                  </TouchableOpacity>
                )}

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
                      requestAnimationFrame(() =>
                        isSourceActive
                          ? sourceInputRef.current?.focus()
                          : destinationInputRef.current?.focus(),
                      );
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
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "600",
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
    marginTop: 6,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  verticalFieldsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  verticalFieldsColumn: {
    flex: 1,
    gap: 8,
  },
  fieldLine: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },
  fieldLeadIcon: {
    marginRight: 8,
  },
  swapLocationsButton: {
    width: 38,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  modernInput: {
    flex: 1,
    borderRadius: 12,
    fontSize: 15,
    minHeight: 48,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 4,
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
    paddingBottom: 8,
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
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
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
