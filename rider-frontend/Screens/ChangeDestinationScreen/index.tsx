import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  TextInput,
  TouchableOpacity,
  FlatList,
  BackHandler,
  Alert,
  StyleSheet,
  ScrollView,
  StatusBar,
  Modal,
  ActivityIndicator,
} from "react-native";
import {
  useNavigation,
  useRoute,
  useFocusEffect,
} from "@react-navigation/native";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";

import { Colors } from "@/constants/Colors";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { Logger } from "@/utilities/utilityFunctions";
import SafeAreaWrapper from "@/src/components/SafeAreaWrapper";
import ScreenRouteNames from "@/routes/ScreenRouteNames";
import { RootState } from "@/redux/store";
import { postReq } from "@/config/apiService";
import { ENDPOINTS } from "@/config/apiConfig";
import { debounce } from "lodash";
import { calculateDistance } from "@/utilities/utilityFunctions";
import { isValidCoordinate } from "@/src/services/maps/mapTypes";
import { searchGeocodedLocations } from "@/src/services/maps/locationService";
import { useAppTheme } from "@/hooks/useAppTheme";

interface ChangeDestinationScreenProps {
  navigation: any;
  route: any;
}

interface AddressItem {
  place_id: string;
  description: string;
  structured_formatting: {
    main_text: string;
    secondary_text: string;
  };
  coordinates: {
    latitude: number;
    longitude: number;
  };
}

interface DestinationChangeCallback {
  address: string;
  coordinates: [number, number];
  updatedRideData?: any; // Optional updated ride data with new fare information
}

interface EstimateDestinationChangeRequest {
  rideId: string;
  pickup: [string, string];
  destination: [string, string];
  address: string;
}

interface EstimateDestinationChangeResponse {
  success: boolean;
  message: string;
  data: {
    estimate_id: string;
    estimated_total_fare: number;
    distance: string;
    duration: string;
  };
}

interface DestinationChangeRequest {
  estimate_id: string;
}

interface DestinationChangeResponse {
  success: boolean;
  message: string;
  data?: {
    fare: {
      estimated_total_fare: number;
      distance: string;
      duration: string;
    };
  };
}

const ChangeDestinationScreen: React.FC<ChangeDestinationScreenProps> = () => {
  const { colors, mode } = useAppTheme();
  const navigation = useNavigation();
  const route = useRoute();

  // Get data from route params
  const currentRide = (route.params as any)?.currentRide || null;
  const onDestinationChange:
    | ((destination: DestinationChangeCallback) => void)
    | null = (route.params as any)?.onDestinationChange;

  // Debug logging to check what data we're receiving
  useEffect(() => {
    Logger.log("🔍 ChangeDestinationScreen - Route params:", {
      currentRide,
      hasOnDestinationChange: !!onDestinationChange,
      routeParams: route.params,
    });
  }, [currentRide, onDestinationChange, route.params]);

  // Read-only Redux selectors (no state changes)
  const currentLocation = useSelector(
    (state: RootState) => state.location.currentLocation
  );
  const recentDestinations = useSelector(
    (state: RootState) => state.recentDestinations.recentList
  );

  // Local state only
  const [destinationAddress, setDestinationAddress] = useState("");
  const [destinationLatitude, setDestinationLatitude] = useState<
    number | undefined
  >(undefined);
  const [destinationLongitude, setDestinationLongitude] = useState<
    number | undefined
  >(undefined);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdatingDestination, setIsUpdatingDestination] = useState(false);
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [isEstimating, setIsEstimating] = useState(false);
  const [estimateData, setEstimateData] = useState<
    EstimateDestinationChangeResponse["data"] | null
  >(null);
  const searchSequence = useRef(0);

  // Refs
  const destinationInputRef = useRef<any>(null);

  // Initialize with current destination
  useEffect(() => {
    if (currentRide?.destination?.address) {
      setDestinationAddress(currentRide.destination.address);
      setDestinationLatitude(currentRide.destination.coordinates?.[0]);
      setDestinationLongitude(currentRide.destination.coordinates?.[1]);
    }
  }, [currentRide]);


  // These functions are now implemented below with Google Places integration

  // Handle recent destination selection
  const handleRecentDestinationSelect = useCallback(
    async (item: AddressItem) => {
      try {
        setDestinationAddress(item.description);
        setDestinationLatitude(item.coordinates.latitude);
        setDestinationLongitude(item.coordinates.longitude);
        setSuggestions([]);

      } catch (error) {
        Logger.error("❌ Error selecting recent destination:", error);
      }
    },
    []
  );

  const debouncedSearch = useCallback(
    debounce(async (query: string) => {
      const requestId = ++searchSequence.current;
      if (query.trim().length < 3) {
        setSuggestions([]);
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const results = await searchGeocodedLocations(query, 5);
        if (requestId !== searchSequence.current) return;
        setSuggestions(results.map((location) => ({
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
        })));
      } catch {
        if (requestId === searchSequence.current) {
          Logger.warn("Platform location search is unavailable.");
          setSuggestions([]);
        }
      } finally {
        if (requestId === searchSequence.current) setIsLoading(false);
      }
    }, 300),
    []
  );

  useEffect(() => {
    return () => {
      debouncedSearch.cancel();
      searchSequence.current += 1;
    };
  }, [debouncedSearch]);

  // Handle destination input change
  const handleDestinationChange = (text: string) => {
    searchSequence.current += 1;
    setDestinationAddress(text);
    debouncedSearch(text);
  };

  const handleSuggestionSelect = async (suggestion: any) => {
    if (isValidCoordinate(suggestion.coordinates)) {
      setDestinationAddress(suggestion.description);
      setDestinationLatitude(suggestion.coordinates.latitude);
      setDestinationLongitude(suggestion.coordinates.longitude);
      setSuggestions([]);
    }
  };

  // Handle map selection (simple navigation without Redux)
  const handleMapSelection = useCallback(() => {
    (navigation as any).navigate(ScreenRouteNames.SELECT_ON_MAP, {
      latitude: currentLocation?.latitude,
      longitude: currentLocation?.longitude,
      address: currentLocation?.address || "",
      isSourceActive: false,
      onLocationSelect: (location: any) => {
        setDestinationAddress(location.address || "");
        setDestinationLatitude(location.latitude);
        setDestinationLongitude(location.longitude);
      },
    });
  }, [navigation, currentLocation]);

  // API function to estimate destination change
  const estimateDestinationChange = useCallback(async (): Promise<
    EstimateDestinationChangeResponse["data"] | null
  > => {
    // Extract ride ID from currentRide (using _id as seen in RideScreen)
    const rideId = currentRide?._id;

    // Get pickup coordinates from currentRide.source.coordinates array [lat, lng]
    const pickupCoords = currentRide?.source?.coordinates;
    const pickupLat = pickupCoords?.[0];
    const pickupLng = pickupCoords?.[1];

    // Validation
    if (!rideId) {
      Logger.error("❌ Missing ride ID. CurrentRide data:", currentRide);
      return null;
    }

    if (!isValidCoordinate({ latitude: pickupLat, longitude: pickupLng })) {
      Logger.error(
        "❌ Missing pickup coordinates. CurrentRide source:",
        currentRide?.source
      );
      return null;
    }

    if (!destinationLatitude || !destinationLongitude) {
      Logger.error("❌ Missing destination coordinates");
      return null;
    }

    try {
      setIsEstimating(true);

      // Construct API payload in the exact format you specified
      const apiPayload: EstimateDestinationChangeRequest = {
        rideId: rideId.toString(),
        pickup: [pickupLat.toString(), pickupLng.toString()],
        destination: [
          destinationLatitude.toString(),
          destinationLongitude.toString(),
        ],
        address: destinationAddress,
      };


      // Log the exact format you requested to see in console
      Logger.log("🎯 EXACT API DATA:");
      Logger.log(`"rideId":"${apiPayload.rideId}",`);
      Logger.log(
        `"pickup":["${apiPayload.pickup[0]}","${apiPayload.pickup[1]}"],`
      );
      Logger.log(
        `"destination":["${apiPayload.destination[0]}","${apiPayload.destination[1]}"]`
      );

      // Call the estimate API
      const response = (await postReq({
        url: ENDPOINTS.ESTIMATE_DESTINATION_CHANGE,
        data: apiPayload,
        server: 2,
      })) as EstimateDestinationChangeResponse;

      if (response.success && response.data) {
        Logger.log("✅ Destination estimate successful:", response.data);
        return response.data;
      } else {
        Logger.error("❌ Estimate API returned error:", response.message);
        return null;
      }
    } catch (error) {
      Logger.error("❌ Error estimating destination change:", error);
      return null;
    } finally {
      setIsEstimating(false);
    }
  }, [currentRide, destinationLatitude, destinationLongitude]);

  // API function to update ride destination (will be called after confirmation)
  const updateRideDestination = useCallback(async () => {
    if (!estimateData?.estimate_id) {
      Logger.error("❌ Missing estimate_id for destination change");
      Alert.alert("Error", "Missing estimate data. Please try again.", [
        { text: "OK" },
      ]);
      return;
    }

    try {
      setIsUpdatingDestination(true);

      Logger.log("🚀 Updating ride destination after confirmation");

      // Call the destination change API with estimate_id
      const apiPayload: DestinationChangeRequest = {
        estimate_id: estimateData.estimate_id,
      };

      Logger.log("🎯 Destination Change API Payload:", apiPayload);

      const response = (await postReq({
        url: ENDPOINTS.DESTINATION_CHANGE,
        data: apiPayload,
        server: 2,
      })) as DestinationChangeResponse;

      if (response.success && response.data) {
        Logger.log("✅ Destination change successful:", response.data);

        // Update the active ride fare object with new fare data
        const updatedRideData = {
          ...currentRide,
          fare: response.data.fare.estimated_total_fare,
          distance: response.data.fare.distance,
          duration: response.data.fare.duration,
          // Update destination information
          destination: {
            ...currentRide?.destination,
            address: destinationAddress,
            coordinates: [destinationLatitude!, destinationLongitude!],
          },
        };

        // Call parent callback with the updated ride data including new fare
        if (onDestinationChange) {
          onDestinationChange({
            address: destinationAddress,
            coordinates: [destinationLatitude!, destinationLongitude!],
            updatedRideData, // Pass the complete updated ride data
          });
        }

        // Show success message
        Alert.alert("Success", "Destination updated successfully!", [
          {
            text: "OK",
            onPress: () => navigation.goBack(),
          },
        ]);
      } else {
        Logger.error(
          "❌ Destination change API returned error:",
          response.message
        );

        // Handle specific error cases
        if (response.message.includes("expired")) {
          Alert.alert(
            "Estimate Expired",
            "The fare estimate has expired. Please select your destination again to get a fresh estimate.",
            [
              {
                text: "OK",
                onPress: () => {
                  // Reset the modal and estimate data
                  setShowConfirmationModal(false);
                  setEstimateData(null);
                },
              },
            ]
          );
        } else {
          Alert.alert(
            "Error",
            response.message ||
              "Failed to update destination. Please try again.",
            [{ text: "OK" }]
          );
        }
      }
    } catch (error) {
      Logger.error("❌ Error updating ride destination:", error);
      Alert.alert(
        "Error",
        "Failed to update destination. Please check your connection and try again.",
        [{ text: "OK" }]
      );
    } finally {
      setIsUpdatingDestination(false);
    }
  }, [
    estimateData,
    currentRide,
    destinationAddress,
    destinationLatitude,
    destinationLongitude,
    onDestinationChange,
    navigation,
  ]);

  // Handle saving the new destination
  const handleSaveDestination = useCallback(async () => {
    if (!destinationAddress || !destinationLatitude || !destinationLongitude) {
      Logger.error("Missing destination data");
      return;
    }

    // First, call the estimate API to get fare details
    const estimate = await estimateDestinationChange();

    if (estimate) {
      // Show confirmation modal with fare details
      setEstimateData(estimate);
      setShowConfirmationModal(true);
    } else {
      // If estimate fails, show error
      Alert.alert("Error", "Unable to get fare estimate. Please try again.", [
        { text: "OK" },
      ]);
    }
  }, [
    destinationAddress,
    destinationLatitude,
    destinationLongitude,
    estimateDestinationChange,
  ]);

  // Handle confirmation of destination change
  const handleConfirmDestinationChange = useCallback(async () => {
    setShowConfirmationModal(false);
    // Call the actual update API after confirmation
    await updateRideDestination();
  }, [updateRideDestination]);

  // Handle cancellation of destination change
  const handleCancelDestinationChange = useCallback(() => {
    setShowConfirmationModal(false);
    setEstimateData(null);
  }, []);

  // Handle hardware back button
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        try {
          // If confirmation modal is open, close it instead of going back
          if (showConfirmationModal) {
            handleCancelDestinationChange();
            return true;
          }

          // If any loading operation is in progress, prevent back navigation
          if (isEstimating || isUpdatingDestination) {
            return true;
          }

          // Normal back navigation
          navigation.goBack();
          return true;
        } catch (error) {
          Logger.error("❌ Error in back navigation:", error);
          // Fallback: still try to go back
          navigation.goBack();
          return true;
        }
      };

      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        onBackPress
      );
      return () => subscription.remove();
    }, [
      navigation,
      showConfirmationModal,
      isEstimating,
      isUpdatingDestination,
      handleCancelDestinationChange,
    ])
  );

  // Clear destination input
  const clearDestination = () => {
    setDestinationAddress("");
    setDestinationLatitude(undefined);
    setDestinationLongitude(undefined);
    setSuggestions([]);
    destinationInputRef.current?.focus();
  };

  // Render suggestion item
  const renderSuggestionItem = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={[
        styles.suggestionItem,
        { backgroundColor: colors.tokens.background.surface },
      ]}
      onPress={() => handleSuggestionSelect(item)}
    >
      <Ionicons
        name="location-outline"
        size={20}
        color={colors.tokens.text.secondary}
        style={styles.suggestionIcon}
      />
      <ThemedView style={styles.suggestionContent}>
        <ThemedText style={styles.suggestionTitle} fontWeight="medium">
          {item.structured_formatting?.main_text || item.description}
        </ThemedText>
        <ThemedText style={styles.suggestionSubtitle} fontWeight="regular">
          {item.structured_formatting?.secondary_text || ""}
        </ThemedText>
      </ThemedView>
    </TouchableOpacity>
  );

  // Render recent destination item
  const renderRecentItem = ({ item }: { item: AddressItem }) => (
    <TouchableOpacity
      style={[
        styles.recentItem,
        { backgroundColor: colors.tokens.background.surface },
      ]}
      onPress={() => handleRecentDestinationSelect(item)}
    >
      <Ionicons
        name="time-outline"
        size={20}
        color={colors.tokens.text.secondary}
        style={styles.recentIcon}
      />
      <ThemedView style={styles.recentContent}>
        <ThemedText style={styles.recentItemTitle} fontWeight="medium">
          {item.structured_formatting?.main_text || item.description}
        </ThemedText>
        <ThemedText style={styles.recentItemAddress} fontWeight="regular">
          {item.structured_formatting?.secondary_text || item.description}
        </ThemedText>
      </ThemedView>
    </TouchableOpacity>
  );

  return (
    <SafeAreaWrapper>
      <StatusBar
        barStyle={mode === "dark" ? "light-content" : "dark-content"}
        backgroundColor={colors.tokens.background.canvas}
        translucent={false}
      />

      {/* Header */}
      <ThemedView
        style={[
          styles.header,
          { borderBottomColor: colors.tokens.border.subtle },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.backButton,
            { backgroundColor: colors.tokens.background.surface },
          ]}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
        </TouchableOpacity>
        <ThemedText style={styles.headerTitle} fontWeight="semibold">Change Destination</ThemedText>
      </ThemedView>

      {/* Location Inputs */}
      <ThemedView style={styles.locationContainer}>
        {/* From (Source) - Fixed */}
        <ThemedView style={styles.locationRow}>
          <ThemedView style={styles.locationIcon}>
            <Ionicons
              name="radio-button-on"
              size={16}
              color={colors.tokens.map.pickup}
            />
          </ThemedView>
          <ThemedView style={styles.locationInput}>
            <ThemedText style={styles.locationLabel} fontWeight="medium">From</ThemedText>
            <ThemedText style={styles.fixedLocationText} fontWeight="regular">
              {currentLocation?.address || "Current Location"}
            </ThemedText>
          </ThemedView>
        </ThemedView>

        {/* Separator Line */}
        <ThemedView
          style={[
            styles.separatorLine,
            { backgroundColor: colors.tokens.border.subtle },
          ]}
        />

        {/* To (Destination) - Editable */}
        <ThemedView style={styles.locationRow}>
          <ThemedView style={styles.locationIcon}>
            <Ionicons
              name="location"
              size={16}
              color={colors.tokens.map.destination}
            />
          </ThemedView>
          <ThemedView style={styles.locationInput}>
            <ThemedText style={styles.locationLabel} fontWeight="medium">To</ThemedText>
            <ThemedView
              style={[
                styles.destinationInputContainer,
                { borderBottomColor: colors.tokens.border.subtle },
              ]}
            >
              <TextInput
                ref={destinationInputRef}
                style={[
                  styles.destinationInput,
                  {
                    backgroundColor: colors.tokens.background.subtle,
                    color: colors.tokens.text.primary,
                    borderColor: colors.tokens.border.control,
                  },
                ]}
                placeholder="Where to?"
                placeholderTextColor={colors.tokens.text.secondary}
                value={destinationAddress}
                onChangeText={handleDestinationChange}
                allowFontScaling={false}
                autoFocus
              />
              {destinationAddress.length > 0 && (
                <TouchableOpacity
                  style={styles.clearButton}
                  onPress={() => {
                    setDestinationAddress("");
                    setDestinationLatitude(undefined);
                    setDestinationLongitude(undefined);
                    setSuggestions([]);
                  }}
                >
                  <Ionicons
                    name="close-circle"
                    size={20}
                    color={colors.tokens.text.secondary}
                  />
                </TouchableOpacity>
              )}
            </ThemedView>
          </ThemedView>
        </ThemedView>
      </ThemedView>

      {/* Select on Map Option */}
      <TouchableOpacity
        style={[
          styles.selectOnMapButton,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.subtle,
            borderBottomColor: colors.tokens.border.subtle,
          },
        ]}
        onPress={handleMapSelection}
      >
        <Ionicons name="map-outline" size={20} color={colors.tokens.action.primary} />
        <ThemedText style={styles.selectOnMapText} fontWeight="medium">Select on Map</ThemedText>
      </TouchableOpacity>

      {/* Suggestions and Recent Destinations */}
      <ScrollView
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Autocomplete Suggestions */}
        {suggestions.length > 0 && (
          <ThemedView style={styles.suggestionsContainer}>
            {suggestions.map((suggestion, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.suggestionItem,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderBottomColor: colors.tokens.border.subtle,
                  },
                ]}
                onPress={() => handleSuggestionSelect(suggestion)}
              >
                <Ionicons
                  name="location-outline"
                  size={20}
                  color={colors.tokens.text.secondary}
                  style={styles.suggestionIcon}
                />
                <ThemedView style={styles.suggestionContent}>
                  <ThemedText style={styles.suggestionTitle} fontWeight="medium">
                    {suggestion.structured_formatting?.main_text ||
                      suggestion.description}
                  </ThemedText>
                  <ThemedText style={styles.suggestionSubtitle} fontWeight="regular">
                    {suggestion.structured_formatting?.secondary_text || ""}
                  </ThemedText>
                </ThemedView>
              </TouchableOpacity>
            ))}
          </ThemedView>
        )}

        {/* Recent Destinations */}
        {suggestions.length === 0 &&
          recentDestinations &&
          recentDestinations.length > 0 && (
            <ThemedView style={styles.recentContainer}>
              <ThemedText style={styles.recentTitle} fontWeight="semibold">Recent Destinations</ThemedText>
              {recentDestinations.map((destination, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.recentItem,
                    {
                      backgroundColor: colors.tokens.background.surface,
                      borderBottomColor: colors.tokens.border.subtle,
                    },
                  ]}
                  onPress={() => handleRecentDestinationSelect(destination)}
                >
                  <Ionicons
                    name="time-outline"
                    size={20}
                    color={colors.tokens.text.secondary}
                    style={styles.recentIcon}
                  />
                  <ThemedView style={styles.recentContent}>
                    <ThemedText style={styles.recentItemTitle} fontWeight="medium">
                      {destination.structured_formatting?.main_text ||
                        destination.description}
                    </ThemedText>
                    <ThemedText style={styles.recentItemAddress} fontWeight="regular">
                      {destination.structured_formatting?.secondary_text ||
                        destination.description}
                    </ThemedText>
                  </ThemedView>
                </TouchableOpacity>
              ))}
            </ThemedView>
          )}
      </ScrollView>

      {/* Save Button */}
      <ThemedView
        style={[
          styles.saveButtonContainer,
          { borderTopColor: colors.tokens.border.subtle },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.saveButton,
            (!destinationAddress ||
              !destinationLatitude ||
              !destinationLongitude ||
              isEstimating ||
              isUpdatingDestination) && { opacity: 0.5 },
          ]}
          onPress={handleSaveDestination}
          disabled={
            !destinationAddress ||
            !destinationLatitude ||
            !destinationLongitude ||
            isEstimating ||
            isUpdatingDestination
          }
        >
          <ThemedText style={styles.saveButtonText} fontWeight="semibold">
            {isEstimating
              ? "Getting Estimate..."
              : isUpdatingDestination
              ? "Updating..."
              : "Update Destination"}
          </ThemedText>
          {isEstimating || isUpdatingDestination ? (
            <ActivityIndicator size="small" color={colors.tokens.action.onPrimary} />
          ) : (
            <Ionicons
              name="arrow-forward"
              size={20}
              color={colors.tokens.action.onPrimary}
            />
          )}
        </TouchableOpacity>
      </ThemedView>

      {/* Fare Confirmation Modal */}
      <Modal
        visible={showConfirmationModal}
        transparent={true}
        animationType="slide"
        onRequestClose={handleCancelDestinationChange}
      >
        <ThemedView style={styles.modalOverlay}>
          <ThemedView style={styles.modalContainer}>
            {/* Header */}
            <ThemedView style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle} fontWeight="semibold">Confirm Destination Change</ThemedText>
              <TouchableOpacity
                onPress={handleCancelDestinationChange}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color={colors.tokens.text.primary} />
              </TouchableOpacity>
            </ThemedView>

            {/* Location Details */}
            <ThemedView style={styles.modalLocationContainer}>
              <ThemedView style={styles.modalLocationRow}>
                <ThemedView style={styles.modalLocationIcon}>
                  <ThemedView
                    style={[
                      styles.modalPickupDot,
                      { backgroundColor: colors.tokens.map.pickup },
                    ]}
                  />
                </ThemedView>
                <ThemedView style={styles.modalLocationText}>
                  <ThemedText style={styles.modalLocationLabel} fontWeight="medium">From</ThemedText>
                  <ThemedText style={styles.modalLocationAddress} numberOfLines={2} fontWeight="regular">
                    {currentLocation?.address || "Current Location"}
                  </ThemedText>
                </ThemedView>
              </ThemedView>

              <ThemedView
                style={[
                  styles.modalLocationConnector,
                  { backgroundColor: colors.tokens.border.subtle },
                ]}
              />

              <ThemedView style={styles.modalLocationRow}>
                <ThemedView style={styles.modalLocationIcon}>
                  <ThemedView
                    style={[
                      styles.modalDropDot,
                      { backgroundColor: colors.tokens.map.destination },
                    ]}
                  />
                </ThemedView>
                <ThemedView style={styles.modalLocationText}>
                  <ThemedText style={styles.modalLocationLabel} fontWeight="medium">To</ThemedText>
                  <ThemedText style={styles.modalLocationAddress} numberOfLines={2} fontWeight="regular">
                    {destinationAddress}
                  </ThemedText>
                </ThemedView>
              </ThemedView>
            </ThemedView>

            {/* Fare Details */}
            {estimateData && (
              <ThemedView style={styles.modalFareContainer}>
                <ThemedText style={styles.modalFareTitle} fontWeight="semibold">Updated Fare Estimate</ThemedText>

                {/* Current vs New Fare Comparison */}
                <ThemedView style={styles.modalFareComparisonContainer}>
                  <ThemedView style={styles.modalFareRow}>
                    <ThemedText style={styles.modalFareLabel} fontWeight="medium">New Total Fare:</ThemedText>
                    <ThemedText style={styles.modalFareAmount} fontWeight="semibold">
                      ₹{estimateData.estimated_total_fare}
                    </ThemedText>
                  </ThemedView>

                  {/* Show fare increase if applicable */}
                  {currentRide?.fare &&
                    estimateData.estimated_total_fare > currentRide.fare && (
                      <ThemedView
                        style={[
                          styles.modalFareIncreaseRow,
                          { borderTopColor: colors.tokens.border.subtle },
                        ]}
                      >
                        <ThemedText style={styles.modalFareIncreaseLabel} fontWeight="medium">
                          Additional Charge:
                        </ThemedText>
                        <ThemedText style={styles.modalFareIncreaseAmount} fontWeight="semibold">
                          +₹
                          {(
                            estimateData.estimated_total_fare - currentRide.fare
                          ).toFixed(2)}
                        </ThemedText>
                      </ThemedView>
                    )}
                </ThemedView>

                {/* Trip Details */}
                <ThemedView
                  style={[
                    styles.modalTripDetailsContainer,
                    { borderTopColor: colors.tokens.border.subtle },
                  ]}
                >
                  <ThemedView style={styles.modalFareRow}>
                    <ThemedText style={styles.modalFareLabel} fontWeight="medium">Distance:</ThemedText>
                    <ThemedText style={styles.modalFareValue} fontWeight="regular">
                      {estimateData.distance}
                    </ThemedText>
                  </ThemedView>
                  <ThemedView style={styles.modalFareRow}>
                    <ThemedText style={styles.modalFareLabel} fontWeight="medium">Duration:</ThemedText>
                    <ThemedText style={styles.modalFareValue} fontWeight="regular">
                      {estimateData.duration}
                    </ThemedText>
                  </ThemedView>
                </ThemedView>
              </ThemedView>
            )}

            {/* Action Buttons */}
            <ThemedView style={styles.modalButtonContainer}>
              <TouchableOpacity
                style={[
                  styles.modalCancelButton,
                  {
                    backgroundColor: colors.tokens.background.subtle,
                    borderColor: colors.tokens.border.control,
                  },
                ]}
                onPress={handleCancelDestinationChange}
                disabled={isUpdatingDestination}
              >
                <ThemedText style={styles.modalCancelButtonText} fontWeight="medium">Cancel</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmButton,
                  {
                    backgroundColor: isUpdatingDestination
                      ? colors.tokens.disabled.background
                      : colors.tokens.action.primary,
                  },
                ]}
                onPress={handleConfirmDestinationChange}
                disabled={isUpdatingDestination}
              >
                {isUpdatingDestination ? (
                  <ActivityIndicator
                    size="small"
                    color={
                      isUpdatingDestination
                        ? colors.tokens.disabled.foreground
                        : colors.tokens.action.onPrimary
                    }
                  />
                ) : (
                  <ThemedText style={styles.modalConfirmButtonText} fontWeight="semibold">
                    Confirm Change
                  </ThemedText>
                )}
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
        </ThemedView>
      </Modal>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.white,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "600",
    color: Colors.light.text,
    marginRight: 32,
  },
  locationContainer: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    backgroundColor: Colors.light.white,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 8,
  },
  locationIcon: {
    width: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  locationInput: {
    flex: 1,
  },
  locationLabel: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tertiary,
    marginBottom: 4,
  },
  fixedLocationText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    fontWeight: "500",
  },
  separatorLine: {
    width: 2,
    height: 20,
    backgroundColor: Colors.light.liteGray,
    marginLeft: 10,
    marginVertical: 4,
  },
  destinationInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
    paddingBottom: 8,
  },
  destinationInput: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    paddingVertical: 0,
  },
  clearButton: {
    padding: 4,
  },
  selectOnMapButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  selectOnMapText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.primary,
    fontWeight: "500",
    marginLeft: 12,
  },
  scrollContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  suggestionsContainer: {
    paddingTop: 16,
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  suggestionIcon: {
    marginRight: 16,
  },
  suggestionContent: {
    flex: 1,
  },
  suggestionTitle: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    fontWeight: "500",
    marginBottom: 4,
  },
  suggestionSubtitle: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tertiary,
  },
  recentContainer: {
    paddingTop: 16,
  },
  recentTitle: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "600",
    color: Colors.light.text,
    marginBottom: 16,
  },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  recentIcon: {
    marginRight: 16,
  },
  recentContent: {
    flex: 1,
  },
  recentItemTitle: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    fontWeight: "500",
    marginBottom: 4,
  },
  recentItemAddress: {
    fontSize:   ResponsiveFontSizes.medium,
    color: Colors.light.tertiary,
  },
  saveButtonContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: Colors.light.white,
    borderTopWidth: 1,
    borderTopColor: Colors.light.liteGray,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.primary,
    paddingVertical: 16,
    borderRadius: 12,
  },
  saveButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.white,
    marginRight: 8,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContainer: {
    backgroundColor: Colors.light.white,
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 400,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "600",
    color: Colors.light.text,
  },
  modalCloseButton: {
    padding: 5,
  },
  modalLocationContainer: {
    backgroundColor: Colors.light.background,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  modalLocationRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  modalLocationIcon: {
    width: 20,
    alignItems: "center",
    paddingTop: 2,
  },
  modalPickupDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.light.primary,
  },
  modalDropDot: {
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: Colors.light.tokens.map.destination,
  },
  modalLocationConnector: {
    width: 2,
    height: 20,
    backgroundColor: Colors.light.gray,
    marginLeft: 9,
    marginVertical: 8,
  },
  modalLocationText: {
    flex: 1,
    marginLeft: 12,
  },
  modalLocationLabel: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.primary,
    marginBottom: 2,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  modalLocationAddress: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    lineHeight: 20,
  },
  modalFareContainer: {
    backgroundColor: Colors.light.background,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  modalFareTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.text,
    marginBottom: 12,
  },
  modalFareRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalFareLabel: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
  },
  modalFareAmount: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.primary,
  },
  modalFareValue: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
  },
  modalFareComparisonContainer: {
    marginBottom: 12,
  },
  modalFareIncreaseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.light.gray,
  },
  modalFareIncreaseLabel: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.tokens.semantic.warning.foreground,
    fontWeight: "500",
  },
  modalFareIncreaseAmount: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.tokens.semantic.warning.foreground,
  },
  modalTripDetailsContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.light.gray,
  },
  modalButtonContainer: {
    flexDirection: "row",
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: Colors.light.background,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.light.gray,
  },
  modalCancelButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.text,
  },
  modalConfirmButton: {
    flex: 1,
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  modalConfirmButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.white,
  },
});

export default ChangeDestinationScreen;
