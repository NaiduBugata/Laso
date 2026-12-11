import { ENDPOINTS } from "@/config/apiConfig";
import { postReq } from "@/config/apiService";
import { Colors } from "@/constants/Colors";
import ScreenRouteNames from "@/routes/ScreenRouteNames";
import SafeAreaWrapper from "@/src/components/SafeAreaWrapper";
import {
  CouponDiscount,
  CouponValidationRequest,
  CouponValidationResponse,
  RequestRideData,
  RequestRideMapMarker,
  RideRequestPayload,
} from "@/types/requestRide";
import { useToast } from "@/utilities/Toast";
import {
  ResponsiveFontSizes,
  ResponsiveSpacing,
  normalizeWidth,
  normalizeHeight,
} from "@/utils/scalingUtils";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { isWithinActiveRegions } from "@/utilities/geofencingUtils";
import { useMemoryCleanup } from "@/utilities/memoryManager";
import { Logger } from "@/utilities/utilityFunctions";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet, {
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, StyleSheet, TouchableOpacity } from "react-native";
import RealMapView, { RealMapHandle } from "@/src/components/RealMapView";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import ServiceUnavailableModal from "../RideScreen/components/ServiceUnavailableModal";
import { FloatingActionButtons } from "./components/FloatingActionButtons";
import PromoCodeModal from "./components/PromoCodeModal";
import { RequestRideBottomSheet } from "./components/RequestRideBottomSheet";
import RideConfirmationBottomSheet from "./components/RideConfirmationBottomSheet";
import { TripDetailsHeader } from "./components/TripDetailsHeader";
import { useBottomSheetAnimation } from "./hooks/useBottomSheetAnimation";
import { useMapCamera } from "./hooks/useMapCamera";
import { useNearbyDriversAPI } from "./hooks/useNearbyDriversAPI";
import { useRequestRideRoute } from "./hooks/useRequestRideRoute";
import { store } from "@/redux/store";
import {
  clearRequestRideDraft,
  ensureRequestRideDraft,
  setActiveRide,
} from "@/redux/slice/RideSlice";
import { isValidCoordinate } from "@/src/services/maps/mapTypes";
import { useAppTheme } from "@/hooks/useAppTheme";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";

// Memoized components for better performance
const MemoizedTripDetailsHeader = memo(TripDetailsHeader);
const MemoizedFloatingActionButtons = memo(FloatingActionButtons);
const MemoizedRequestRideBottomSheet = memo(RequestRideBottomSheet);

const RequestRideScreen = () => {
  // Core hooks
  const route = useRoute();
  const navigation = useNavigation();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const { rideTypes, selectedSegment: reduxSelectedSegment } = useSelector((state: any) => state.rides);
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const mapRef = useRef<RealMapHandle | null>(null);
  const { showToast } = useToast();
  // Performance tracking - removed to prevent re-renders
  const { cleanup } = useMemoryCleanup("RequestRideScreen");

  // Get request ride data from route params - stable reference
  const routeRequestRideData = useMemo(() => {
    return (route.params as any)?.requestRideData as RequestRideData;
  }, [route.params]);
  const requestRideDraftFingerprint = useMemo(
    () => JSON.stringify(routeRequestRideData ?? null),
    [routeRequestRideData]
  );
  const reduxRequestRideDraft = useSelector(
    (state: any) => state.rides?.requestRideDraft
  );
  const routeRequestRideDraft =
    reduxRequestRideDraft?.routeKey === route.key &&
    reduxRequestRideDraft?.fingerprint === requestRideDraftFingerprint
      ? reduxRequestRideDraft
      : null;
  const [requestRideData, setRequestRideData] = useState<RequestRideData | undefined>(
    routeRequestRideDraft?.data ?? routeRequestRideData
  );
  const [editedLocationVersion, setEditedLocationVersion] = useState(0);
  const lastAppliedDraftRef = useRef({
    routeKey: route.key,
    fingerprint: requestRideDraftFingerprint,
    editVersion: routeRequestRideDraft?.editVersion ?? 0,
  });
  const dispatch = useDispatch();

  useEffect(() => {
    if (!routeRequestRideData) return;
    dispatch(ensureRequestRideDraft({
      routeKey: route.key,
      fingerprint: requestRideDraftFingerprint,
      data: routeRequestRideData,
    }));
  }, [dispatch, requestRideDraftFingerprint, route.key, routeRequestRideData]);

  useEffect(() => {
    if (
      routeRequestRideData &&
      !hasEditedLocationsRef.current &&
      (!routeRequestRideDraft || routeRequestRideDraft.editVersion === 0)
    ) {
      setRequestRideData(routeRequestRideData);
    }
  }, [routeRequestRideData, routeRequestRideDraft]);

  useEffect(() => {
    if (!routeRequestRideDraft) return;
    const identityChanged =
      lastAppliedDraftRef.current.routeKey !== routeRequestRideDraft.routeKey ||
      lastAppliedDraftRef.current.fingerprint !== routeRequestRideDraft.fingerprint;
    if (
      identityChanged ||
      routeRequestRideDraft.editVersion <= lastAppliedDraftRef.current.editVersion
    ) {
      lastAppliedDraftRef.current = {
        routeKey: routeRequestRideDraft.routeKey,
        fingerprint: routeRequestRideDraft.fingerprint,
        editVersion: routeRequestRideDraft.editVersion,
      };
      return;
    }

    lastAppliedDraftRef.current.editVersion = routeRequestRideDraft.editVersion;
    hasEditedLocationsRef.current = true;
    setRequestRideData(routeRequestRideDraft.data);
    setEditedLocationVersion(routeRequestRideDraft.editVersion);
  }, [routeRequestRideDraft]);

  // State management - all states declared upfront
  const [selectedRideCategory, setSelectedRideCategory] = useState(
    requestRideData?.rideCategory || 10
  );
  const [currentSnapIndex, setCurrentSnapIndex] = useState(1);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>(
    String((requestRideData as any)?.segment_id || reduxSelectedSegment || "")
  );
  const [isPromoModalVisible, setIsPromoModalVisible] = useState(false);
  const [selectedPromo, setSelectedPromo] = useState<
    { id: string; name: string } | string
  >("");
  const [promoCode, setPromoCode] = useState("");
  const [isRequestingRide, setIsRequestingRide] = useState(false);
  const requestInProgressRef = useRef(false);
  const [paymentType, setPaymentType] = useState<"cash" | "card" | "wallet">(
    "cash"
  );
  const { activeRegions } = useSelector((state: any) => state.activeRegions);
  const [serviceAreaMessage, setServiceAreaMessage] = useState(
    "We are not serviceable in your area"
  );
  const [isOutsideServiceArea, setIsOutsideServiceArea] = useState(false);
  const [couponDiscount, setCouponDiscount] = useState<CouponDiscount | null>(
    null
  );
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

  const { activeRide } = useSelector((state: any) => state.rides);
  // Confirmation bottom sheet ref
  const confirmationBottomSheetRef = useRef<BottomSheetModal>(null);

  // API hooks
  const {
    nearbyDrivers,
    fareEstimates,
    isLoading: isDriversLoading,
    error: driversError,
    fetchNearbyDrivers,
    pickupCity,
    dropCity,
  } = useNearbyDriversAPI();

  // Bottom sheet configuration - stable
  const snapPoints = useMemo(() => ["45%", "65%", "85%"], []);
  // Generate map markers - stable memoization
  const mapMarkers = useMemo((): RequestRideMapMarker[] => {
    if (!requestRideData?.source || !requestRideData?.destination) return [];

    const sourceCoords = requestRideData.source.coordinates;
    const destCoords = requestRideData.destination.coordinates;

    if (
      !sourceCoords ||
      !Array.isArray(sourceCoords) ||
      sourceCoords.length < 2 ||
      !destCoords ||
      !Array.isArray(destCoords) ||
      destCoords.length < 2
    ) {
      return [];
    }

    return [
      {
        id: "source",
        coordinate: {
          latitude: sourceCoords[0],
          longitude: sourceCoords[1],
        },
        title: "Pickup Location",
        description: requestRideData.source.address || "Pickup location",
        type: "source" as const,
      },
      {
        id: "destination",
        coordinate: {
          latitude: destCoords[0],
          longitude: destCoords[1],
        },
        title: "Drop Location",
        description: requestRideData.destination.address || "Drop location",
        type: "destination" as const,
      },
    ];
  }, [
    requestRideData?.source?.coordinates?.[0],
    requestRideData?.source?.coordinates?.[1],
    requestRideData?.destination?.coordinates?.[0],
    requestRideData?.destination?.coordinates?.[1],
    requestRideData?.source?.address,
    requestRideData?.destination?.address,
  ]);

  // Route and map hooks
  const { routePolyline, routeInfo, routeIsRoadRoute, isRouteLoading } = useRequestRideRoute({
    source: requestRideData?.source || null,
    destination: requestRideData?.destination || null,
  });

  const { animateToSourceWithZoom, animateToFitBothMarkers } = useMapCamera({
    mapMarkers,
    mapRef,
  });
  const { animatedIndex, handleSheetChange } = useBottomSheetAnimation({
    snapPoints,
  });

  // Initial map region - stable calculation
  const initialMapRegion = useMemo(() => {
    if (!requestRideData || mapMarkers.length === 0) {
      return {
        latitude: 17.385,
        longitude: 78.4867,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      };
    }

    const coords = mapMarkers.map((marker) => marker.coordinate);
    const minLat = Math.min(...coords.map((c) => c.latitude));
    const maxLat = Math.max(...coords.map((c) => c.latitude));
    const minLng = Math.min(...coords.map((c) => c.longitude));
    const maxLng = Math.max(...coords.map((c) => c.longitude));

    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const deltaLat = (maxLat - minLat) * 1.5;
    const deltaLng = (maxLng - minLng) * 1.5;

    return {
      latitude: centerLat,
      longitude: centerLng,
      latitudeDelta: Math.max(deltaLat, 0.02),
      longitudeDelta: Math.max(deltaLng, 0.02),
    };
  }, [requestRideData, mapMarkers]);

  // Bottom sheet change handler - stable
  const handleSheetChanges = useCallback(
    (index: number) => {
      Logger.log("🔄 Bottom sheet changed to index:", index);
      setCurrentSnapIndex(index);
      handleSheetChange(index);

      // Dynamic map camera based on bottom sheet state - with improved timing
      const timer = setTimeout(() => {
        Logger.log(
          "🗺️ Triggering camera animation for bottom sheet index:",
          index
        );
        if (index === 0) {
          // Bottom sheet at minimum height - show both markers
          animateToFitBothMarkers();
        } else {
          // Bottom sheet expanded - focus on source location
          animateToSourceWithZoom();
        }
      }, 400); // Slightly longer delay for smoother animation

      return () => clearTimeout(timer);
    },
    [handleSheetChange, animateToFitBothMarkers, animateToSourceWithZoom]
  );

  // Navigation handlers - stable
  const handleCenterToMap = useCallback(() => {
    Logger.log("📍 GPS button pressed - centering map to source location");
    animateToSourceWithZoom();

    // Optional: Add haptic feedback for better UX (if available)
    // Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [animateToSourceWithZoom]);

  const handleSafetyPress = useCallback(() => {
    (navigation as any).navigate(ScreenRouteNames.SAFETY_CENTER_SCREEN);
  }, [navigation]);

  // Handle back button press while preserving confirmed booking locations
  const handleBackPress = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      (navigation as any).navigate(ScreenRouteNames.MAIN_APP);
    }
  }, [navigation]);

  // Helper functions for promocode handling
  const getPromoCodeForAPI = useCallback(() => {
    if (typeof selectedPromo === "object" && selectedPromo.id) {
      return selectedPromo.id;
    }
    return typeof selectedPromo === "string" ? selectedPromo : undefined;
  }, [selectedPromo]);

  const getPromoDisplayName = useCallback(() => {
    if (typeof selectedPromo === "object" && selectedPromo.name) {
      return selectedPromo.name;
    }
    return typeof selectedPromo === "string" ? selectedPromo : "";
  }, [selectedPromo]);

  // Coupon validation function
  const validateCoupon = useCallback(
    async (couponId: string, segmentId: string, amount: number) => {
      if (!couponId || !segmentId || !amount) {
        Logger.error("Invalid coupon validation parameters");
        return null;
      }

      setIsValidatingCoupon(true);

      try {
        const requestPayload: CouponValidationRequest = {
          coupon_id: couponId,
          segment_id: segmentId,
          amount: amount.toString(),
        };


        const response = await postReq({
          url: ENDPOINTS.CHECK_COUPON_STATUS,
          data: requestPayload,
          server: 2,
        });

        // Check if response has the validation data directly
        if (response && typeof response === "object" && "valid" in response) {
          const validationData: CouponValidationResponse = response;

          if (validationData.valid) {
            const discountAmount =
              validationData.discount_type === 1
                ? validationData.discount // Fixed amount
                : (amount * validationData.discount) / 100; // Percentage

            const discountedFare = Math.max(0, amount - discountAmount);

            const couponDiscountData: CouponDiscount = {
              isValid: true,
              discount: validationData.discount,
              discountType: validationData.discount_type,
              originalFare: amount,
              discountedFare: discountedFare,
              message: validationData.message,
            };

            setCouponDiscount(couponDiscountData);
            showToast("success", validationData.message);
            Logger.log("✅ Coupon validation successful:", couponDiscountData);

            return couponDiscountData;
          } else {
            setCouponDiscount(null);
            showToast("error", validationData.message || "Invalid coupon");
            Logger.log("❌ Coupon validation failed:", validationData.message);
            return null;
          }
        } else {
          setCouponDiscount(null);
          showToast(
            "error",
            response?.reason ||
              response?.message ||
              "Failed to validate coupon. Please try again."
          );
          Logger.error("Coupon validation API failed:", response);
          return null;
        }
      } catch (error) {
        setCouponDiscount(null);
        showToast("error", "Error validating coupon. Please try again.");
        Logger.error("Coupon validation error:", error);
        return null;
      } finally {
        setIsValidatingCoupon(false);
      }
    },
    [showToast]
  );

  // Initialization tracking refs
  const isInitializedRef = useRef(false);
  const hasEditedLocationsRef = useRef(false);
  const lastFetchedCategoryRef = useRef<number | null>(null);
  const lastFetchTimeRef = useRef(0);

  // Single initialization effect
  useEffect(() => {
    if (!requestRideData?.source || !requestRideData?.destination) {
      return;
    }

    if (isInitializedRef.current) {
      return;
    }

    isInitializedRef.current = true;
    Logger.log("🚀 Initializing RequestRideScreen");

    // Check service area and fetch drivers
    const timer = setTimeout(() => {
      const isInServiceArea = checkServiceAreaAvailability();

      if (isInServiceArea) {
        Logger.log("✅ In service area - fetching nearby drivers");
        fetchNearbyDrivers(
          requestRideData.source,
          requestRideData.destination,
          selectedRideCategory
        );

        lastFetchedCategoryRef.current = selectedRideCategory;
        lastFetchTimeRef.current = Date.now();
      } else {
        Logger.log("🚫 Outside service area - skipping driver fetch");
      }
    }, 500); // Small delay to ensure activeRegions are loaded

    // Initial map animation with fallback
    const mapTimer = setTimeout(() => {
      Logger.log("🗺️ Setting up initial map view");
      if (mapMarkers.length > 0) {
        // Start with overview of both markers, then zoom to source after a delay
        animateToFitBothMarkers();

        // After showing overview, zoom to source location
        const sourceTimer = setTimeout(() => {
          animateToSourceWithZoom();
        }, 2000);

        return () => clearTimeout(sourceTimer);
      }
    }, 1500); // Slightly longer initial delay

    return () => {
      clearTimeout(timer);
      clearTimeout(mapTimer);
    };
  }, []); // Empty deps - run only once

  // Handle ride type selection - prevent duplicate fetches
  const handleRideTypeSelect = useCallback(
    (rideTypeId: number) => {
      if (rideTypeId === selectedRideCategory) return;

      setSelectedRideCategory(rideTypeId);

      // Skip API call if outside service area
      if (isOutsideServiceArea) {
        Logger.log("🚫 Cannot change ride type - outside service area");
        return;
      }

      // Prevent rapid API calls
      const now = Date.now();
      const timeSinceLastFetch = now - lastFetchTimeRef.current;

      if (timeSinceLastFetch < 1000) {
        return;
      }

      if (requestRideData?.source && requestRideData?.destination) {
        fetchNearbyDrivers(
          requestRideData.source,
          requestRideData.destination,
          rideTypeId
        );
        lastFetchedCategoryRef.current = rideTypeId;
        lastFetchTimeRef.current = now;
      }
    },
    [
      selectedRideCategory,
      requestRideData,
      fetchNearbyDrivers,
      isOutsideServiceArea,
    ]
  );

  // Handle segment selection
  const handleSegmentSelect = useCallback(
    (segmentId: string) => {
      if (segmentId === selectedSegmentId) return;
      setSelectedSegmentId(segmentId);
    },
    [selectedSegmentId]
  );

  // Keep the selected vehicle when available, otherwise choose the first refreshed fare.
  useEffect(() => {
    if (
      fareEstimates.length > 0 &&
      !fareEstimates.some((estimate) => estimate.segment_id === selectedSegmentId)
    ) {
      setSelectedSegmentId(fareEstimates[0].segment_id);
    }
  }, [fareEstimates, selectedSegmentId]);

  // Handle refresh drivers
  const handleRefreshDrivers = useCallback(() => {
    // Skip refresh if outside service area
    if (isOutsideServiceArea) {
      Logger.log("🚫 Cannot refresh drivers - outside service area");
      return;
    }

    const now = Date.now();
    const timeSinceLastFetch = now - lastFetchTimeRef.current;

    if (timeSinceLastFetch < 2000) {
      return;
    }

    if (requestRideData?.source && requestRideData?.destination) {
      fetchNearbyDrivers(
        requestRideData.source,
        requestRideData.destination,
        selectedRideCategory
      );
      lastFetchTimeRef.current = now;
    }
  }, [
    requestRideData,
    fetchNearbyDrivers,
    selectedRideCategory,
    isOutsideServiceArea,
  ]);

  // Promo code handlers
  const handlePromoCodePress = useCallback(() => {
    setIsPromoModalVisible(true);
  }, []);

  const handlePromoSelect = useCallback(
    async (promo: { id: string; name: string } | string) => {
      setIsPromoModalVisible(false);

      const displayName = typeof promo === "object" ? promo.name : promo;

      // For structured promo codes, validate first before setting as selected
      if (
        typeof promo === "object" &&
        selectedSegmentId &&
        fareEstimates.length > 0
      ) {
        const selectedSegment = fareEstimates.find(
          (est) => est.segment_id === selectedSegmentId
        );
        if (selectedSegment) {
          const validationResult = await validateCoupon(
            promo.id,
            selectedSegmentId,
            selectedSegment.estimated_total_fare
          );

          // Only set as selected if validation was successful
          if (validationResult && validationResult.isValid) {
            setSelectedPromo(promo);
            showToast(
              "success",
              `${displayName} has been applied successfully!`
            );
          }
          // If validation failed, the validateCoupon function already shows error toast
          return;
        }
      }

      // For custom promo codes (strings), set immediately and show success
      setSelectedPromo(promo);
      if (displayName) {
        showToast("success", `${displayName} has been applied successfully!`);
      }
    },
    [showToast, validateCoupon, selectedSegmentId, fareEstimates]
  );

  // Payment type handler
  const handlePaymentTypeChange = useCallback(() => {
    // Cycle through payment types: cash -> card -> wallet -> cash
    setPaymentType((current) => {
      switch (current) {
        case "cash":
          return "card";
        case "card":
          return "wallet";
        case "wallet":
          return "cash";
        default:
          return "cash";
      }
    });
  }, []);

  // Selected segment name
  const selectedSegmentName = useMemo(() => {
    const segment = fareEstimates.find(
      (est) => est.segment_id === selectedSegmentId
    );
    return segment?.taxiname || "Ride";
  }, [fareEstimates, selectedSegmentId]);

  // Function to check if coordinates are within service area
  const checkServiceAreaAvailability = useCallback(() => {
    if (
      !requestRideData ||
      !requestRideData.source ||
      !requestRideData.destination ||
      !activeRegions
    ) {
      return true; // Default to true if we don't have all the data yet
    }

    const sourceCoords = requestRideData.source.coordinates;
    const destCoords = requestRideData.destination.coordinates;
    if (
      !Array.isArray(sourceCoords) ||
      sourceCoords.length < 2 ||
      !Array.isArray(destCoords) ||
      destCoords.length < 2
    ) {
      setServiceAreaMessage("Choose valid pickup and destination locations");
      setIsOutsideServiceArea(true);
      return false;
    }

    const sourceCoordinates = {
      latitude: sourceCoords[0],
      longitude: sourceCoords[1],
    };
    const destinationCoordinates = {
      latitude: destCoords[0],
      longitude: destCoords[1],
    };

    if (LASO_SIMULATION_MODE) {
      const hasValidCoordinates =
        isValidCoordinate(sourceCoordinates) &&
        isValidCoordinate(destinationCoordinates);
      setIsOutsideServiceArea(!hasValidCoordinates);
      if (!hasValidCoordinates) {
        setServiceAreaMessage("Choose valid pickup and destination locations");
      }
      return hasValidCoordinates;
    }

    // Check if source is within any active region
    const isSourceWithinRegion = isWithinActiveRegions(
      sourceCoordinates,
      activeRegions
    );

    // Check if destination is within any active region
    const isDestinationWithinRegion = isWithinActiveRegions(
      destinationCoordinates,
      activeRegions
    );

    // Set appropriate message based on which location is outside service area
    if (!isSourceWithinRegion && !isDestinationWithinRegion) {
      setServiceAreaMessage(
        "Both pickup and drop locations are outside our service area"
      );
      setIsOutsideServiceArea(true);
      return false;
    } else if (!isSourceWithinRegion) {
      setServiceAreaMessage("Pickup location is outside our service area");
      setIsOutsideServiceArea(true);
      return false;
    } else if (!isDestinationWithinRegion) {
      setServiceAreaMessage("Drop location is outside our service area");
      setIsOutsideServiceArea(true);
      return false;
    }

    // Both locations are within service area
    setIsOutsideServiceArea(false);
    return true;
  }, [requestRideData, activeRegions]);

  // Simple effect to check service area when activeRegions change
  useEffect(() => {
    if (
      activeRegions &&
      requestRideData?.source &&
      requestRideData?.destination
    ) {
      checkServiceAreaAvailability();
    }
  }, [activeRegions, checkServiceAreaAvailability]);

  const handleEditLocation = useCallback((isPickup: boolean) => {
    if (!requestRideData) return;
    const currentLocation = isPickup
      ? requestRideData.source
      : requestRideData.destination;
    const [latitude, longitude] = currentLocation.coordinates;
    if (!isValidCoordinate({ latitude, longitude })) {
      showToast("error", "This location cannot be edited because its coordinates are invalid.");
      return;
    }

    (navigation as any).navigate(ScreenRouteNames.SELECT_ON_MAP, {
      isSourceActive: isPickup,
      latitude,
      longitude,
      address: currentLocation.address,
      requestRideDraftKey: route.key,
      requestRideDraftFingerprint,
      requestRideDraftTarget: isPickup ? "pickup" : "destination",
    });
  }, [
    navigation,
    requestRideData,
    requestRideDraftFingerprint,
    route.key,
    showToast,
  ]);

  useEffect(() => {
    if (
      editedLocationVersion === 0 ||
      !requestRideData?.source ||
      !requestRideData?.destination
    ) {
      return;
    }
    if (!checkServiceAreaAvailability()) return;

    mapRef.current?.fitToCoordinates(
      mapMarkers.map((marker) => marker.coordinate),
      {
        edgePadding: {
          top: normalizeHeight(180),
          right: normalizeWidth(40),
          bottom: normalizeHeight(450),
          left: normalizeWidth(40),
        },
        animated: true,
      }
    );
    void fetchNearbyDrivers(
      requestRideData.source,
      requestRideData.destination,
      selectedRideCategory
    );
    lastFetchedCategoryRef.current = selectedRideCategory;
    lastFetchTimeRef.current = Date.now();
  }, [
    checkServiceAreaAvailability,
    fetchNearbyDrivers,
    mapMarkers,
    requestRideData,
    selectedRideCategory,
    editedLocationVersion,
  ]);

  // Confirmation handlers
  const handleShowConfirmation = useCallback(() => {
    confirmationBottomSheetRef.current?.present();
  }, []);

  const handleCloseConfirmation = useCallback(() => {
    confirmationBottomSheetRef.current?.dismiss();
  }, []);

  // Handle request ride
  const handleRequestRide = useCallback(() => {
    // Prevent ride request if outside service area
    if (isOutsideServiceArea) {
      Logger.log("🚫 Cannot request ride - outside service area");
      return;
    }

    handleShowConfirmation();
  }, [handleShowConfirmation, isOutsideServiceArea]);

  // Handle confirmed ride request
  const handleConfirmRide = useCallback(async () => {
    if (requestInProgressRef.current || !requestRideData) return;

    requestInProgressRef.current = true;
    setIsRequestingRide(true);
    Logger.log(selectedPromo);
    try {
      // Get selected segment for cab details
      const selectedSegment = fareEstimates.find(
        (est) => est.segment_id === selectedSegmentId
      );

      if (!selectedSegment) {
        Logger.error("No selected segment found for ride request");
        Alert.alert("Error", "Please select a ride type before continuing.");
        setIsRequestingRide(false);
        return;
      }

      // Transform to required payload structure
      const requestPayload: RideRequestPayload = {
        source: {
          type: "Point",
          coordinates: requestRideData.source.coordinates,
          address: requestRideData.source.address,
          city: pickupCity || "Unknown",
        },
        destination: {
          type: "Point",
          coordinates: requestRideData.destination.coordinates,
          address: requestRideData.destination.address,
          city: dropCity || "Unknown",
        },
        cabType: selectedSegment.taxiname,
        cab_id: selectedSegment.segment_id,
        payment_type: paymentType,
        request_type: selectedRideCategory,
        ...(getPromoCodeForAPI() && { promocode: getPromoCodeForAPI() }),
      };


      const response = await postReq({
        url: ENDPOINTS.REQUEST_RIDE_API,
        data: requestPayload,
        server: 2,
      });

      if (response.success) {
        Logger.log("✅ Ride request successful:", response);
        dispatch(clearRequestRideDraft());
        store.dispatch(setActiveRide({ activeRide: response?.data }));
        // Navigate to RideSearchWaitingScreen with the API response data
        (navigation as any).navigate(ScreenRouteNames.RIDE_SEARCH_WAITING, {
          rideData: response.data, // API response data for display
          originalRequestRideData: requestRideData, // Original data to preserve state
          couponDiscount: couponDiscount, // Pass coupon discount information for UI display
        });
        handleCloseConfirmation();
      } else {
        Logger.error("❌ Ride request failed:", response);
        Alert.alert(
          "Request Failed",
          response.message || "Failed to request ride. Please try again."
        );
      }
    } catch (error) {
      Logger.error("❌ Error confirming ride:", error);
      Alert.alert(
        "Error",
        "An error occurred while requesting the ride. Please try again."
      );
    } finally {
      requestInProgressRef.current = false;
      setIsRequestingRide(false);
    }
  }, [
    isRequestingRide,
    dispatch,
    navigation,
    requestRideData,
    selectedRideCategory,
    selectedSegmentId,
    fareEstimates,
    selectedPromo,
    paymentType,
    pickupCity,
    dropCity,
    handleCloseConfirmation,
  ]);

  // Handle missing data
  useEffect(() => {
    if (!requestRideData) {
      const timer = setTimeout(() => {
        if (!requestRideData) {
          Alert.alert("Error", "Invalid ride request data. Please try again.", [
            { text: "OK", onPress: () => navigation.goBack() },
          ]);
        }
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [requestRideData, navigation]);

  // Cleanup on unmount
  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  // Handle loading state without early return to avoid hooks violation

  // Memoize driver coordinates with segment matching
  const driverCoordinates = useMemo(() => {
    return nearbyDrivers
      .filter((driver) => {
        // Check if driver has valid coordinates
        if (
          !driver.location?.coordinates?.length ||
          driver.location.coordinates.length < 2
        ) {
          return false;
        }

        // Check if driver's active_vehicle_segment matches the selected segment
        return driver.active_vehicle_segment === selectedSegmentId;
      })
      .map((driver) => ({
        id: driver._id,
        coordinate: {
          latitude: driver.location.coordinates[0],
          longitude: driver.location.coordinates[1],
        },
        description: `Driver ${driver._id}`,
        // Add heading support for future implementation
        heading: driver.heading || 0, // Default to 0 if heading not provided
      }));
  }, [nearbyDrivers, selectedSegmentId]);

  // Handle loading state without early return to avoid hooks violation
  if (!requestRideData) {
    return (
      <SafeAreaWrapper>
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText} allowFontScaling={false}>
            Loading ride data...
          </ThemedText>
        </ThemedView>
      </SafeAreaWrapper>
    );
  }

  return (
    <ThemedView
      style={[
        styles.container,
        { backgroundColor: colors.tokens.background.canvas },
      ]}
    >
      {/* Trip Details Header */}
      <MemoizedTripDetailsHeader
        routeInfo={routeInfo}
        isRouteLoading={isRouteLoading}
        requestRideData={requestRideData}
        topInset={Math.max(insets.top + 10, 50)}
        onEditPickup={() => handleEditLocation(true)}
        onEditDestination={() => handleEditLocation(false)}
      />

      {/* Back Button - Top Left */}
      <ThemedView
        style={[
          styles.backButtonContainer,
          { top: Math.max(insets.top + 10, 50) },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.backButton,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
          onPress={handleBackPress}
          activeOpacity={0.8}
          accessibilityLabel="Go back to main app"
          accessibilityHint="Tap to return to the main app screen"
          accessibilityRole="button"
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={colors.tokens.text.primary}
          />
        </TouchableOpacity>
      </ThemedView>

      <RealMapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialMapRegion}
        routeIsRoadRoute={routeIsRoadRoute}
        routeCoordinates={routePolyline}
        markers={[
          ...mapMarkers,
          ...driverCoordinates.map((driver) => ({
            ...driver,
            type: "driver" as const,
          })),
        ]}
      />

      {/* Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={1}
        snapPoints={snapPoints}
        onChange={handleSheetChanges}
        enablePanDownToClose={false}
        backgroundStyle={[
          styles.bottomSheetBackground,
          {
            backgroundColor: colors.tokens.background.surface,
            borderTopLeftRadius: colors.tokens.radius.sheet,
            borderTopRightRadius: colors.tokens.radius.sheet,
          },
        ]}
        handleIndicatorStyle={[
          styles.bottomSheetIndicator,
          { backgroundColor: colors.tokens.border.subtle },
        ]}
      >
        <BottomSheetScrollView
          contentContainerStyle={styles.bottomSheetContent}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          keyboardShouldPersistTaps="handled"
          bounces={true}
          alwaysBounceVertical={true}
        >
          <MemoizedRequestRideBottomSheet
            requestRideData={requestRideData}
            rideTypes={rideTypes}
            fareEstimates={fareEstimates}
            selectedRideCategory={selectedRideCategory}
            selectedSegmentId={selectedSegmentId}
            nearbyDrivers={nearbyDrivers}
            isDriversLoading={isDriversLoading}
            driversError={driversError}
            couponDiscount={couponDiscount}
            onRideTypeSelect={handleRideTypeSelect}
            onSegmentSelect={handleSegmentSelect}
            onRefreshDrivers={handleRefreshDrivers}
            onRequestRide={handleRequestRide}
          />
        </BottomSheetScrollView>
      </BottomSheet>

      {/* Floating Action Buttons */}
      <MemoizedFloatingActionButtons
        bottomSheetAnimatedIndex={animatedIndex}
        snapPoints={snapPoints}
        onCenterToMap={handleCenterToMap}
        onSafetyPress={handleSafetyPress}
      />

      {/* Sticky Payment and Button Section */}
      <ThemedView
        style={[
          styles.stickyButtonContainer,
          { paddingBottom: Math.max(50, insets.bottom) }, // Dynamic padding based on actual navigation bar
        ]}
      >
        <ThemedView style={styles.requestButtonContainer}>
          {/* Payment and Promo Code Section */}
          <ThemedView style={styles.paymentContainer}>
            <ThemedView style={styles.paymentRow}>
              <TouchableOpacity
                style={styles.paymentMethod}
                onPress={handlePaymentTypeChange}
              >
                <Ionicons
                  name={
                    paymentType === "cash"
                      ? "cash-outline"
                      : paymentType === "card"
                      ? "card-outline"
                      : "wallet-outline"
                  }
                  size={20}
                  color={colors.tokens.action.primary}
                />
                <ThemedText style={styles.paymentText} allowFontScaling={false}>
                  {paymentType === "cash"
                    ? "Cash"
                    : paymentType === "card"
                    ? "Card"
                    : "Wallet"}
                </ThemedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.promoCode}
                onPress={handlePromoCodePress}
              >
                <Ionicons
                  name="pricetag-outline"
                  size={20}
                  color={colors.tokens.action.primary}
                />
                <ThemedText style={styles.promoText} allowFontScaling={false}>
                  {getPromoDisplayName() || "Promo Code"}
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>

          {/* Request Ride Button */}
          <TouchableOpacity
            style={[
              styles.requestButton,
              (isDriversLoading || isRequestingRide || isOutsideServiceArea) &&
                styles.requestButtonDisabled,
              {
                backgroundColor:
                  isDriversLoading || isRequestingRide || isOutsideServiceArea
                    ? colors.tokens.disabled.background
                    : colors.tokens.action.primary,
              },
            ]}
            onPress={handleRequestRide}
            disabled={
              isDriversLoading || isRequestingRide || isOutsideServiceArea
            }
          >
            <ThemedText
              style={[
                styles.requestButtonText,
                {
                  color:
                    isDriversLoading || isRequestingRide || isOutsideServiceArea
                      ? colors.tokens.disabled.foreground
                      : colors.tokens.action.onPrimary,
                },
              ]}
              allowFontScaling={false}
            >
              {isOutsideServiceArea
                ? "Service Not Available"
                : isRequestingRide
                ? "Requesting Ride..."
                : isDriversLoading
                ? "Finding Drivers..."
                : `Request ${selectedSegmentName}`}
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ThemedView>

      {/* Promo Code Modal */}
      <PromoCodeModal
        visible={isPromoModalVisible}
        onClose={() => setIsPromoModalVisible(false)}
        onPromoSelect={handlePromoSelect}
        selectedPromo={selectedPromo}
      />
      {/* Ride Confirmation Bottom Sheet */}
      <RideConfirmationBottomSheet
        bottomSheetRef={confirmationBottomSheetRef}
        sourceAddress={requestRideData.source.address}
        destinationAddress={requestRideData.destination.address}
        selectedSegment={
          fareEstimates.find((est) => est.segment_id === selectedSegmentId) ||
          null
        }
        rideTypeName={
          selectedRideCategory === 10
            ? "Daily"
            : selectedRideCategory === 11
              ? "Rental"
              : selectedRideCategory === 12
                ? "Outstation"
                : "Pool"
        }
        paymentType={paymentType}
        selectedPromo={getPromoDisplayName()}
        couponDiscount={couponDiscount}
        isLoading={isRequestingRide}
        onConfirmRide={handleConfirmRide}
        onClose={handleCloseConfirmation}
      />
      {/* Service Unavailable Modal */}
      <ServiceUnavailableModal
        visible={isOutsideServiceArea}
        message={serviceAreaMessage}
      />
    </ThemedView>
  );
};

export default RequestRideScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: ResponsiveSpacing.medium,
  },
  errorText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    textAlign: "center",
  },
  bottomSheetContent: {
    flexGrow: 1,
    // paddingBottom: 200, // Add padding to prevent overlap with sticky payment section
  },
  bottomSheetBackground: {
    backgroundColor: Colors.light.tokens.background.surface,
  },
  bottomSheetIndicator: {
    backgroundColor: Colors.light.tokens.border.subtle,
  },
  stickyButtonContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    backgroundColor: Colors.light.tokens.background.surface,
    borderTopColor: Colors.light.tokens.border.subtle,
    borderTopWidth: 1,
  },
  requestButtonContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  requestButton: {
    backgroundColor: Colors.light.tokens.action.primary,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  requestButtonDisabled: {
    backgroundColor: Colors.light.tokens.disabled.background,
  },
  requestButtonText: {
    color: Colors.light.tokens.action.onPrimary,
    fontSize: 16,
    fontWeight: "600",
  },
  paymentContainer: {
    backgroundColor: Colors.light.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  paymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  paymentMethod: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 10,
  },
  paymentText: {
    fontSize: 16,
    fontWeight: "500",
    color: Colors.light.primary,
    marginLeft: 8,
  },
  promoCode: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 10,
  },
  promoText: {
    fontSize: 16,
    fontWeight: "500",
    color: Colors.light.primary,
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "90%",
    minHeight: "60%",
    paddingBottom: 30,
  },
  modalScrollView: {
    flex: 1,
  },
  modalScrollContent: {
    flexGrow: 1,
    paddingBottom: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: Colors.light.primary,
  },
  closeButton: {
    padding: 4,
  },
  promoList: {
    marginBottom: 20,
  },
  promoItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.light.gray,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  promoItemContent: {
    flex: 1,
  },
  promoItemCode: {
    fontSize: 16,
    fontWeight: "600",
    color: Colors.light.primary,
    marginBottom: 4,
  },
  promoItemDescription: {
    fontSize: 14,
    color: Colors.light.secondary_gray,
  },
  promoItemDiscount: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "800",
    color: Colors.light.tokens.semantic.success.foreground,
  },
  customPromoContainer: {
    marginTop: 10,
    paddingBottom: 20,
  },
  customPromoTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.primary,
    marginBottom: normalizeHeight(12),
  },
  customPromoInputContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  customPromoInput: {
    flex: 1,
    backgroundColor: Colors.light.gray,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    marginRight: 12,
  },
  applyButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  applyButtonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "bold",
  },
  backButtonContainer: {
    position: "absolute",
    left: 20,
    zIndex: 1000,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.white,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
});
