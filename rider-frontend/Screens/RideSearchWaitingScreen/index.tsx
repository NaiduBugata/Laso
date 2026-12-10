import { Ionicons } from "@expo/vector-icons";
import BottomSheet, {
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, TouchableOpacity } from "react-native";
import RealMapView, { RealMapHandle } from "@/src/components/RealMapView";
import { MapRegion } from "@/src/services/maps/mapTypes";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { setActiveRide } from "@/redux/slice/RideSlice";
import { ScreenRouteNames } from "@/routes";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { getReq } from "@/config/apiService";
import { SocketService } from "@/src/services/socket/SocketService";
import { ThemedText } from "../../components/ThemedText";
import { ThemedView } from "../../components/ThemedView";
import { Colors } from "../../constants/Colors";
import { useNavigationBarColor } from "../../hooks/useNavigationBarColor";
import { useAppTheme } from "../../hooks/useAppTheme";
import { Logger } from "../../utilities/utilityFunctions";
import { useToast } from "@/utilities";
import {
  ResponsiveFontSizes,
  ResponsiveSpacing,
  normalizeHeight,
  normalizeWidth,
} from "../../utils/scalingUtils";
import CancelRideBottomSheet from "./components/CancelRideBottomSheet";
import { useCancelRide } from "./hooks/useCancelRide";

interface RideData {
  rideId: string;
  airport_charges: number;
  source: {
    coordinates: [number, number];
    address: string;
  };
  destination: {
    coordinates: [number, number];
    address: string;
  };
  cabType: string;
  status: number;
  fareEstimate: {
    estimated_total_fare: number;
    estimated_total_distance: string;
    estimated_total_time: string;
  };
  isAirport: boolean;
  createdAt?: number;
  driverAssignmentDeadlineAt?: number;
}

const RideSearchWaitingScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const { colors, mode } = useAppTheme();
  const { showToast } = useToast();
  const mapRef = useRef<RealMapHandle | null>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const cancelBottomSheetRef = useRef<BottomSheetModal>(null);

  // Get ride data from navigation params (new API response structure)
  const rideData: RideData | null = (route.params as any)?.rideData || null;

  // Get original request ride data to preserve state when navigating back
  const originalRequestRideData =
    (route.params as any)?.originalRequestRideData || null;

  // Get coupon discount information from navigation params
  const couponDiscount = (route.params as any)?.couponDiscount || null;

  // Get cancellation reasons from Redux
  const supportReasons =
    useSelector((state: any) => state?.supportReasons?.reasons) || {};
  const cancellationReasons = supportReasons["1"] || {};

  // Progress animation
  const progressAnim = useRef(new Animated.Value(0)).current;
  const [searchTime, setSearchTime] = useState(15);
  const allocationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allocationHandlerRef = useRef<() => void>(() => {});
  const cancellationRequestedRef = useRef(false);
  const allocationStartedRef = useRef(false);
  const hasNavigatedToRideRef = useRef(false);

  // Initialize cancel ride hook - pass ride data and original data
  const { isCancelling, cancelRide } = useCancelRide({
    activeRide: rideData,
    originalRequestRideData: originalRequestRideData,
  });

  const scheduleDriverAllocation = useCallback(() => {
    if (allocationTimerRef.current) {
      clearTimeout(allocationTimerRef.current);
    }
    if (!rideData?.rideId) return;

    const deadline =
      rideData.driverAssignmentDeadlineAt ||
      LocalSimulationService.getDriverAssignmentDeadline(rideData.rideId) ||
      (rideData.createdAt || Date.now()) + 15000;
    allocationTimerRef.current = setTimeout(
      () => allocationHandlerRef.current(),
      Math.max(0, deadline - Date.now())
    );
  }, [rideData]);

  const allocateDriver = useCallback(() => {
    if (
      !rideData?.rideId ||
      cancellationRequestedRef.current ||
      allocationStartedRef.current ||
      hasNavigatedToRideRef.current
    ) {
      return;
    }
    allocationStartedRef.current = true;
    const result = LocalSimulationService.allocateDriver(rideData.rideId);
    if (!result.success || !result.data) {
      allocationStartedRef.current = false;
      if (result.message.includes("window is still in progress")) {
        scheduleDriverAllocation();
      } else if (!result.message.includes("cancelled")) {
        Logger.error("Driver matching failed:", result.message);
        showToast("error", result.message);
      }
      return;
    }

    hasNavigatedToRideRef.current = true;
    dispatch(setActiveRide({ activeRide: result.data }));
    showToast(
      "success",
      `Driver allocated successfully: ${result.data.driver_info.name}`
    );
    navigation.replace(ScreenRouteNames.RIDE);
  }, [dispatch, navigation, rideData, scheduleDriverAllocation, showToast]);

  // Use navigation bar color
  useNavigationBarColor({
    color: colors.background,
    lightIcons: mode === "dark",
    resetOnUnmount: true,
    resetColor: colors.background,
  }, [colors.background, mode]);

  // Generate map markers from new API structure
  const mapMarkers = React.useMemo(() => {
    if (!rideData?.source || !rideData?.destination) return [];

    const sourceCoords = rideData.source?.coordinates;
    const destCoords = rideData.destination?.coordinates;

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
        description: rideData.source.address || "Pickup location",
        type: "source",
      },
      {
        id: "destination",
        coordinate: {
          latitude: destCoords[0],
          longitude: destCoords[1],
        },
        title: "Destination",
        description: rideData.destination.address || "Destination",
        type: "destination",
      },
    ];
  }, [rideData]);

  // Generate polyline coordinates from new API structure
  const routePolyline = React.useMemo(() => {
    if (!rideData?.source || !rideData?.destination) return [];

    const sourceCoords = rideData.source?.coordinates;
    const destCoords = rideData.destination?.coordinates;

    if (!sourceCoords || !destCoords) return [];

    return [
      {
        latitude: sourceCoords[0],
        longitude: sourceCoords[1],
      },
      {
        latitude: destCoords[0],
        longitude: destCoords[1],
      },
    ];
  }, [rideData]);

  // Calculate initial map region
  const initialMapRegion = React.useMemo((): MapRegion => {
    if (!rideData || mapMarkers.length === 0) {
      return {
        latitude: 17.385,
        longitude: 78.4867,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      };
    }

    const latitudes = mapMarkers.map((marker) => marker.coordinate.latitude);
    const longitudes = mapMarkers.map((marker) => marker.coordinate.longitude);

    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const minLng = Math.min(...longitudes);
    const maxLng = Math.max(...longitudes);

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
  }, [rideData, mapMarkers]);

  // Match a driver via simulation ONLY when LASO_SIMULATION_MODE is enabled; otherwise listen/poll backend dispatch
  useEffect(() => {
    if (!rideData?.rideId) return;

    if (!LASO_SIMULATION_MODE) {
      const startedAt = Date.now();
      let active = true;

      const handleMatchedOrUpdated = (updatedRide: any) => {
        if (!active || !updatedRide || hasNavigatedToRideRef.current) return;
        const statusNum = Number(updatedRide.status ?? updatedRide.statusCode);
        const statusName = String(updatedRide.statusName || "");
        if ([14, 15, 16, 17].includes(statusNum) || ["driver_accepted", "driver_arrived", "in_progress"].includes(statusName)) {
          hasNavigatedToRideRef.current = true;
          dispatch(setActiveRide({ activeRide: updatedRide }));
          showToast(
            "success",
            `Driver assigned: ${updatedRide.driver_info?.name || "Driver on the way"}`
          );
          navigation.replace(ScreenRouteNames.RIDE);
          return;
        }
        if ([10, 11, 20].includes(statusNum) || ["NO_DRIVER_AVAILABLE", "CANCELED_BY_USER", "CANCELED_BY_DRIVER", "cancelled_no_driver", "cancelled_consumer", "cancelled_driver"].includes(statusName)) {
          hasNavigatedToRideRef.current = true;
          dispatch(setActiveRide({ activeRide: null }));
          showToast("warn", "No driver was matched for this request. Please try again.");
          navigation.goBack();
        }
      };

      const socket = SocketService.getInstance();
      const subId = socket.on("rideStatus", (payload: any) => {
        const targetId = String(payload?.rideId || payload?._id || payload?.id || "");
        if (targetId && targetId !== String(rideData.rideId)) return;
        void getReq({ url: `ride/${rideData.rideId}` })
          .then((res) => handleMatchedOrUpdated(res?.rideDetails || res?.data || res))
          .catch(() => {});
      });

      const pollTimer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setSearchTime(elapsed);
        progressAnim.setValue(((elapsed % 12) / 12));
        void getReq({ url: `ride/${rideData.rideId}` })
          .then((res) => handleMatchedOrUpdated(res?.rideDetails || res?.data || res))
          .catch(() => {});
      }, 4000);

      return () => {
        active = false;
        clearInterval(pollTimer);
        if (subId) {
          socket.off(subId);
        }
      };
    }

    allocationHandlerRef.current = allocateDriver;
    const startTime = rideData.createdAt || Date.now();
    const deadline =
      rideData.driverAssignmentDeadlineAt ||
      LocalSimulationService.getDriverAssignmentDeadline(rideData.rideId) ||
      startTime + 15000;
    const updateProgress = () => {
      const elapsedMs = Math.max(0, Date.now() - startTime);
      setSearchTime(Math.ceil(Math.max(0, deadline - Date.now()) / 1000));
      progressAnim.setValue(
        Math.min(1, elapsedMs / Math.max(1, deadline - startTime))
      );
    };
    updateProgress();
    const progressTimer = setInterval(updateProgress, 250);
    scheduleDriverAllocation();

    return () => {
      if (allocationTimerRef.current) {
        clearTimeout(allocationTimerRef.current);
      }
      clearInterval(progressTimer);
    };
  }, [allocateDriver, dispatch, navigation, progressAnim, rideData, scheduleDriverAllocation, showToast]);

  // Fit map to show both markers
  useEffect(() => {
    if (mapMarkers.length > 0 && mapRef.current) {
      setTimeout(() => {
        mapRef.current?.fitToCoordinates(
          mapMarkers.map((marker) => marker.coordinate),
          {
            edgePadding: { top: 100, right: 50, bottom: 300, left: 50 },
            animated: true,
          }
        );
      }, 1000);
    }
  }, [mapMarkers]);

  // Early return if no ride data or invalid structure
  if (!rideData) {
    return (
      <ThemedView style={styles.errorContainer}>
        <ThemedText
          style={styles.errorText}
          fontWeight="medium"
          allowFontScaling={false}
        >
          Invalid ride data received
        </ThemedText>
        <TouchableOpacity
          style={[
            styles.backButton,
            {
              backgroundColor: colors.tokens.action.primary,
              borderColor: colors.tokens.action.primary,
            },
          ]}
          onPress={() => navigation.goBack()}
        >
          <ThemedText
            style={styles.backButtonText}
            fontWeight="semibold"
            allowFontScaling={false}
          >
            Go Back
          </ThemedText>
        </TouchableOpacity>
      </ThemedView>
    );
  }

  const handleCancelRequest = () => {
    Logger.log("🚫 Opening cancel ride bottom sheet");
    cancelBottomSheetRef.current?.present();
  };

  const handleConfirmCancel = async (reasonId: string, reasonText: string) => {
    Logger.log("🚫 Confirming ride cancellation:", {
      reasonId,
      reasonText,
      rideId: rideData.rideId,
    });
    cancellationRequestedRef.current = true;
    const wasCancelled = await cancelRide(reasonId, reasonText);
    if (!wasCancelled) {
      cancellationRequestedRef.current = false;
      scheduleDriverAllocation();
    }
    cancelBottomSheetRef.current?.dismiss();
  };

  const handleCloseCancelSheet = () => {
    Logger.log("🚫 Closing cancel ride bottom sheet");
    cancelBottomSheetRef.current?.dismiss();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };
  return (
    <ThemedView style={styles.container}>
      <RealMapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialMapRegion}
        routeCoordinates={routePolyline}
        markers={mapMarkers}
      />

      {/* Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={0}
        snapPoints={["57%"]}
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
          styles.handleIndicator,
          { backgroundColor: colors.tokens.border.control },
        ]}
      >
        <BottomSheetView style={styles.bottomSheetContent}>
          {/* Header */}
          <ThemedView style={styles.header}>
            <ThemedView style={styles.headerContent}>
              <Ionicons name="search" size={24} color={colors.tokens.action.primary} />
              <ThemedText
                style={styles.headerTitle}
                fontWeight="semibold"
                allowFontScaling={false}
              >
                Finding a driver nearby...
              </ThemedText>
            </ThemedView>
            <ThemedText
              style={styles.searchTime}
              fontWeight="medium"
              allowFontScaling={false}
            >
              {formatTime(searchTime)}
            </ThemedText>
          </ThemedView>

          {/* Progress Bar */}
          <ThemedView style={styles.progressContainer}>
            <ThemedView style={styles.progressBar}>
              <Animated.View
                style={[
                  styles.progressFill,
                  { backgroundColor: colors.tokens.action.primary },
                  {
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0%", "100%"],
                    }),
                  },
                ]}
              />
            </ThemedView>
            <ThemedText
              style={styles.progressText}
              fontWeight="medium"
              allowFontScaling={false}
            >
              This usually takes a moment. We’ll notify you once a driver accepts.
            </ThemedText>
          </ThemedView>

          {/* Ride Details Card */}
          <ThemedView style={styles.rideDetailsCard}>
            {/* Cab Type and Ride ID */}
            <ThemedView style={styles.rideInfoRow}>
              <ThemedText
                style={styles.cabTypeText}
                fontWeight="semibold"
                allowFontScaling={false}
              >
                {rideData.cabType || "Ride"}
              </ThemedText>
              <ThemedText
                style={styles.rideIdText}
                fontWeight="medium"
                allowFontScaling={false}
              >
                #{rideData.rideId ? rideData.rideId.slice(-6) : "N/A"}
              </ThemedText>
            </ThemedView>

            {/* Fare Estimate */}
            <ThemedView style={styles.fareEstimateRow}>
              <ThemedView style={styles.fareInfo}>
                {couponDiscount?.isValid &&
                couponDiscount.discountedFare !== undefined ? (
                  <>
                    <ThemedText
                      style={styles.originalFareStrikethrough}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      ₹{rideData.fareEstimate?.estimated_total_fare || 0}
                    </ThemedText>
                    <ThemedText
                      style={styles.discountedFareAmount}
                      fontWeight="bold"
                      allowFontScaling={false}
                    >
                      ₹{couponDiscount.discountedFare.toFixed(0)}
                    </ThemedText>
                  </>
                ) : (
                  <>
                    <ThemedText
                      style={styles.fareAmount}
                      fontWeight="bold"
                      allowFontScaling={false}
                    >
                      ₹{rideData.fareEstimate?.estimated_total_fare || 0}
                    </ThemedText>
                  </>
                )}
                <ThemedText
                  style={styles.fareLabel}
                  fontWeight="medium"
                  allowFontScaling={false}
                >
                  Estimated Fare
                </ThemedText>
              </ThemedView>
              <ThemedView style={styles.tripInfo}>
                {Number(rideData.airport_charges) > 0 && (
                  <ThemedText
                    style={styles.nightRate}
                    fontWeight="medium"
                    allowFontScaling={false}
                  >
                    Airport charges included
                  </ThemedText>
                )}
                <ThemedView style={{ flexDirection: "row" }}>
                  <ThemedText
                    style={styles.tripDetail}
                    fontWeight="medium"
                    allowFontScaling={false}
                  >
                    Drop-off ·{" "}
                    {rideData.fareEstimate?.estimated_total_distance || "N/A"} •
                  </ThemedText>
                  <ThemedText
                    style={styles.tripDetail}
                    fontWeight="medium"
                    allowFontScaling={false}
                  >
                    {rideData.fareEstimate?.estimated_total_time || "N/A"}
                  </ThemedText>
                </ThemedView>
              </ThemedView>
            </ThemedView>
          </ThemedView>

          {/* Trip Info */}
          <ThemedView style={styles.tripInfoCard}>
            <ThemedView style={styles.locationRow}>
              <ThemedView style={styles.locationIcon}>
                <ThemedView style={styles.pickupDot} />
              </ThemedView>
              <ThemedText
                style={styles.locationText}
                fontWeight="medium"
                allowFontScaling={false}
                numberOfLines={2}
              >
                {rideData.source?.address || "Pickup location"}
              </ThemedText>
            </ThemedView>

            <ThemedView style={styles.locationConnector} />

            <ThemedView style={styles.locationRow}>
              <ThemedView style={styles.locationIcon}>
                <ThemedView style={styles.dropDot} />
              </ThemedView>
              <ThemedText
                style={styles.locationText}
                fontWeight="medium"
                allowFontScaling={false}
                numberOfLines={2}
              >
                {rideData.destination?.address || "Destination"}
              </ThemedText>
            </ThemedView>
          </ThemedView>

          {/* Cancel Button */}
          <ThemedView
            style={[
              styles.buttonContainer,
              { paddingBottom: Math.max(30, insets.bottom + 10) },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.cancelButton,
                isCancelling && styles.cancelButtonDisabled,
                {
                  backgroundColor: isCancelling
                    ? colors.tokens.disabled.background
                    : colors.tokens.semantic.error.background,
                  borderColor: isCancelling
                    ? colors.tokens.border.subtle
                    : colors.tokens.semantic.error.foreground,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={handleCancelRequest}
              disabled={isCancelling}
            >
              <ThemedText
                style={[
                  styles.cancelButtonText,
                  {
                    color: isCancelling
                      ? colors.tokens.disabled.foreground
                      : colors.tokens.semantic.error.foreground,
                  },
                ]}
                fontWeight="semibold"
                allowFontScaling={false}
              >
                {isCancelling ? "Cancelling..." : "Cancel Request"}
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </BottomSheetView>
      </BottomSheet>

      {/* Cancel Ride Bottom Sheet */}
      <CancelRideBottomSheet
        bottomSheetRef={cancelBottomSheetRef}
        cancellationReasons={cancellationReasons}
        isLoading={isCancelling}
        onConfirmCancel={handleConfirmCancel}
        onClose={handleCloseCancelSheet}
      />

      {/* Socket Event Monitor for Debugging */}
      {/* <SocketEventMonitor /> */}

      {/* Socket Connection Debugger */}
      {/* <SocketConnectionDebugger /> */}
    </ThemedView>
  );
};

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
    backgroundColor: Colors.light.background,
  },
  errorText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
  },
  bottomSheetBackground: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: ResponsiveSpacing.large,
    borderTopRightRadius: ResponsiveSpacing.large,
  },
  handleIndicator: {
    backgroundColor: Colors.light.gray,
    width: normalizeWidth(40),
    height: normalizeHeight(4),
  },
  bottomSheetContent: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingTop: ResponsiveSpacing.small,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: ResponsiveSpacing.large,
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginLeft: ResponsiveSpacing.tiny,
  },
  searchTime: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tabIconDefault,
    // ThemedText will handle fontWeight
  },
  progressContainer: {
    marginBottom: ResponsiveSpacing.small,
  },
  progressBar: {
    height: ResponsiveSpacing.tiny,
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.tiny / 2,
    overflow: "hidden",
    marginBottom: ResponsiveSpacing.tiny,
  },
  progressFill: {
    height: "100%",
    backgroundColor: Colors.light.primary,
    borderRadius: ResponsiveSpacing.tiny / 2,
  },
  progressText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tabIconDefault,
    textAlign: "center",
  },
  rideDetailsCard: {
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
  },
  rideInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cabTypeText: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.text,
  },
  rideIdText: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.tabIconDefault,
  },
  fareEstimateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fareInfo: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  fareAmount: {
    fontSize: ResponsiveFontSizes.regular,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  nightRate: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    textAlign: "right",
  },
  originalFareStrikethrough: {
    fontSize: ResponsiveFontSizes.regular,
    // ThemedText will handle fontWeight
    color: Colors.light.tabIconDefault,
    textDecorationLine: "line-through",
  },
  discountedFareAmount: {
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
  },
  fareLabel: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.tabIconDefault,
  },
  tripInfo: {
    flexDirection: "column",
    justifyContent: "flex-end",
  },
  tripDetail: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.tabIconDefault,
  },
  tripInfoCard: {
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationIcon: {
    width: ResponsiveSpacing.large,
    alignItems: "center",
    paddingTop: ResponsiveSpacing.tiny / 4,
  },
  pickupDot: {
    width: ResponsiveSpacing.small,
    height: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.small / 2,
    backgroundColor: Colors.light.primary,
  },
  dropDot: {
    width: ResponsiveSpacing.small,
    height: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.tiny / 4,
    backgroundColor: Colors.light.tokens.map.destination,
  },
  locationConnector: {
    width: normalizeWidth(2),
    height: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.gray,
    marginLeft: ResponsiveSpacing.small - ResponsiveSpacing.tiny / 4,
    marginVertical: ResponsiveSpacing.tiny,
  },
  locationText: {
    flex: 1,
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.text,
    marginLeft: ResponsiveSpacing.small,
  },
  buttonContainer: {
    marginTop: "auto",
  },
  cancelButton: {
    borderRadius: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: normalizeWidth(1),
  },
  cancelButtonDisabled: {
    opacity: 0.6,
  },
  cancelButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
  },
  backButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.primary,
  },
  backButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.white,
  },
});

export default RideSearchWaitingScreen;
