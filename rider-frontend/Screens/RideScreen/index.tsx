import React, { useCallback, useMemo, useRef, useEffect } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import RealMapView from '@/src/components/RealMapView';
import { MapRegion } from '@/src/services/maps/mapTypes';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useSelector, useDispatch } from 'react-redux';
import BottomSheet, { BottomSheetScrollView, BottomSheetModal } from '@gorhom/bottom-sheet';
import { Colors } from '@/constants/Colors';
import { ActiveRide, MapMarker } from '@/types/ride';
import { Logger, RIDE_STATUS_CODES } from '@/utilities/utilityFunctions';
import { useNavigationBarColor } from '@/hooks/useNavigationBarColor';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenRouteNames from '@/routes/ScreenRouteNames';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

// Import custom components
import { DriverArrivingHeader } from './components/DriverArrivingHeader';
import { RideFloatingActionButtons } from './components/RideFloatingActionButtons';
import DriverProfile from './components/DriverProfile';
import LocationInfo from './components/LocationInfo';
import PaymentAndPricing from './components/PaymentAndPricing';
import OtpDisplay from './components/OtpDisplay';
import CancelRideBottomSheet from '../RideSearchWaitingScreen/components/CancelRideBottomSheet';

// Import custom hooks
import { useRideStatus } from './hooks/useRideStatus';
import { useDriverLocation } from './hooks/useDriverLocation';
import { useDriverLocationManager } from './hooks/useDriverLocationManager';
import { useEnhancedRoutes } from './hooks/useEnhancedRoutes';
import { useRideMapCamera } from './hooks/useRideMapCamera';
import { useRideBottomSheetAnimation } from './hooks/useRideBottomSheetAnimation';
import { useRideCancellation } from './hooks/useRideCancellation';
import { setActiveRide, setShouldNavigateToCompletedScreen, setVehicleSegments } from '@/redux/slice/RideSlice';
import { getReqWithCache } from '@/config/apiCacheWrapper';
import { ENDPOINTS } from '@/config';
import { RootState } from '@/redux/store';
import { clearPendingUpdate } from '@/redux/slice/driverLocationSlice';
import { LocalSimulationService } from '@/src/services/simulation/LocalSimulationService';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';
import { useAppTheme } from '@/hooks/useAppTheme';

const RideScreen = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { colors, mode } = useAppTheme();
  const dispatch = useDispatch();
  const { activeRide, vehicleSegments } = useSelector((state: RootState) => state.rides);
  const { pendingUpdate: driverLocationUpdate } = useSelector((state: RootState) => state.driverLocation);
  
  // Get cancellation reasons from Redux
  const supportReasons = useSelector((state: any) => state?.supportReasons?.reasons) || {};
  const cancellationReasons = supportReasons["1"] || {};
  
  // Bottom sheet refs
  const bottomSheetRef = useRef<BottomSheet>(null);
  const cancelBottomSheetRef = useRef<BottomSheetModal>(null);
  const completionRequestedRef = useRef(false);
  
  // Use navigation bar color
  useNavigationBarColor({
    color: colors.background,
    lightIcons: mode === 'dark',
    resetOnUnmount: true,
    resetColor: colors.background
  }, [colors.background, mode]);

  // Get current ride data with proper type checking
  const currentRide: ActiveRide | null = useMemo(() => {
    if (!activeRide) return null;
    if (Array.isArray(activeRide)) {
      return activeRide.length > 0 ? activeRide[0] as ActiveRide : null;
    }
    return activeRide as ActiveRide;
  }, [activeRide]);
  const assignedAt = (currentRide as (ActiveRide & { assignedAt?: number }) | null)?.assignedAt;

  useEffect(() => {
    if (!LASO_SIMULATION_MODE) return;
    if (
      !currentRide?._id ||
      !assignedAt ||
      [10, 11, 18].includes(currentRide.status) ||
      completionRequestedRef.current
    ) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    const completeWhenReady = () => {
      let result: ReturnType<typeof LocalSimulationService.completeRide>;
      try {
        result = LocalSimulationService.completeRide(currentRide._id);
      } catch (error) {
        Logger.error("Automatic local ride completion failed:", error);
        return;
      }
      if (!result.success || !result.data) {
        if (result.message === "The ride is still in progress.") {
          timer = setTimeout(completeWhenReady, Math.max(100, assignedAt + 10000 - Date.now()));
          return;
        }
        Logger.error("Automatic local ride completion failed:", result.message);
        return;
      }

      completionRequestedRef.current = true;
      dispatch(setActiveRide({ activeRide: result.data }));
      dispatch(setShouldNavigateToCompletedScreen({ shouldNavigate: true }));
    };

    timer = setTimeout(completeWhenReady, Math.max(0, assignedAt + 10000 - Date.now()));
    return () => clearTimeout(timer);
  }, [currentRide?._id, assignedAt, currentRide?.status, dispatch]);
  // Initialize driver location tracking (legacy)
  const { driverLocation: legacyDriverLocation, updateDriverLocation } = useDriverLocation(currentRide?._id);
  
  // Initialize enhanced driver location manager
  const { 
    driverLocation: managedDriverLocation, 
    driverMetadata, 
    updateDriverData, 
    hasValidLocation,
    isLocationStale 
  } = useDriverLocationManager(currentRide?._id);
  
  // Use managed driver location if available, fallback to legacy
  const driverLocation = hasValidLocation ? {
    latitude: managedDriverLocation!.latitude,
    longitude: managedDriverLocation!.longitude,
    segmentId: driverMetadata!.segmentId,
    driverId: driverMetadata!.driverId,
    rideId: driverMetadata!.rideId,
    lastUpdated: managedDriverLocation!.lastUpdated
  } : legacyDriverLocation;
  
  // Initialize ride status listening with stable callbacks to prevent re-renders
  const handleDriverLocationUpdate = useCallback((payload) => {
    updateDriverLocation(payload); // Legacy callback
    updateDriverData(payload); // New enhanced callback
  }, [updateDriverLocation, updateDriverData]);
  
  const { isListening } = useRideStatus(handleDriverLocationUpdate);
  
  // Bridge socket-updated driver location from Redux to existing useDriverLocationManager
  useEffect(() => {
    if (driverLocationUpdate && currentRide?._id === driverLocationUpdate.rideId) {
      Logger.log('🚗 [SOCKET_BRIDGE] Processing driver location update from socket:', {
        rideId: driverLocationUpdate.rideId,
        driverId: driverLocationUpdate.driverId,
        segmentId: driverLocationUpdate.segmentId
      });

      // Format the data to match useDriverLocationManager expectations
      const formattedPayload = {
        payload: {
          success: true,
          data: {
            rideId: driverLocationUpdate.rideId,
            location: driverLocationUpdate.location, // [lat, lng]
            driverId: driverLocationUpdate.driverId,
            segmentId: driverLocationUpdate.segmentId
          }
        }
      };

      // Call the existing updateDriverData function
      updateDriverData(formattedPayload);
      
      // Clear the pending update to prevent reprocessing
      // dispatch(clearPendingUpdate());
      
      Logger.log('✅ [SOCKET_BRIDGE] Driver location update processed through existing system');
    }
  }, [driverLocationUpdate, currentRide?._id, updateDriverData, dispatch]);
  
  // Initialize enhanced route calculation
  const { routePolyline, routeInfo, routeIsRoadRoute, isRouteLoading, refreshRoute } = useEnhancedRoutes({
    sourceLocation: currentRide?.source?.coordinates && Array.isArray(currentRide.source.coordinates) && currentRide.source.coordinates.length >= 2 ? {
      latitude: currentRide.source.coordinates[0],
      longitude: currentRide.source.coordinates[1]
    } : null,
    destinationLocation: currentRide?.destination?.coordinates && Array.isArray(currentRide.destination.coordinates) && currentRide.destination.coordinates.length >= 2 ? {
      latitude: currentRide.destination.coordinates[0],
      longitude: currentRide.destination.coordinates[1]
    } : null,
    driverLocation: driverLocation ? {
      latitude: driverLocation.latitude,
      longitude: driverLocation.longitude
    } : null,
    rideStatus: currentRide?.status || 0
  });

  // Generate map markers from active ride - optimized to prevent re-renders
  const mapMarkers = useMemo((): MapMarker[] => {
    if (!currentRide || !currentRide.source || !currentRide.destination) return [];
    
    const sourceCoords = currentRide.source.coordinates;
    const destCoords = currentRide.destination.coordinates;
    
    if (!sourceCoords || !Array.isArray(sourceCoords) || sourceCoords.length < 2 ||
        !destCoords || !Array.isArray(destCoords) || destCoords.length < 2) {
      return [];
    }
    
    return [
      {
        id: 'source',
        coordinate: {
          latitude: sourceCoords[0],
          longitude: sourceCoords[1],
        },
        title: 'Pickup Location',
        description: currentRide.source.address || 'Pickup location',
        type: 'source',
      },
      {
        id: 'destination',
        coordinate: {
          latitude: destCoords[0],
          longitude: destCoords[1],
        },
        title: 'Destination',
        description: currentRide.destination.address || 'Destination',
        type: 'destination',
      },
    ];
  }, [
    currentRide?._id, // Only re-create when ride ID changes
    currentRide?.source?.coordinates?.[0], // Only when source coordinates change
    currentRide?.source?.coordinates?.[1],
    currentRide?.destination?.coordinates?.[0], // Only when destination coordinates change
    currentRide?.destination?.coordinates?.[1],
    currentRide?.source?.address, // Only when addresses change
    currentRide?.destination?.address
  ]);

  // Initialize map camera controls
  const { 
    mapRef, 
    animateToDriverLocation, 
    animateToFitAllMarkers,
    animateToSourceWithZoom,
    animateToDestinationWithZoom 
  } = useRideMapCamera({
    mapMarkers,
    driverLocation,
    rideStatus: currentRide?.status || 0
  });

  // Initialize bottom sheet animation with dynamic snap points based on ride status
  const snapPoints = useMemo(() => {
    if (!currentRide) return ['35%', '73%'];
    
    // Adjust snap points based on ride status
    if (currentRide.status === RIDE_STATUS_CODES.ACCEPTED) {
      // ACCEPTED: Show OTP + all components, needs more space
      return ['35%', '73%'];
    } else if (currentRide.status === RIDE_STATUS_CODES.ONGOING) {
      // ONGOING: No OTP, less space needed
      return ['35%', '54%'];
    } else {
      // Default fallback
      return ['35%', '73%'];
    }
  }, [currentRide?.status]);
  
  const { animatedIndex, handleSheetChange } = useRideBottomSheetAnimation({ snapPoints });

  // Initialize ride cancellation
  const { isCancelling, canCancelRide, cancelRide } = useRideCancellation({ activeRide: currentRide });

  // Handle edit destination navigation
  const handleEditDestination = useCallback(() => {
    if (!currentRide) return;
    
    Logger.log('📍 Navigating to change destination screen');
    (navigation as any).navigate('ChangeDestinationScreen', {
      currentRide,
      onDestinationChange: (payload: {
        address: string;
        coordinates: [number, number];
        updatedRideData?: any;
      }) => {
        const nextRide = {
          ...currentRide,
          ...(payload.updatedRideData || {}),
          destination: {
            ...(currentRide.destination || {}),
            address: payload.address,
            coordinates: payload.coordinates,
          },
        };
        dispatch(setActiveRide({ activeRide: nextRide }));
      },
    });
  }, [currentRide, dispatch, navigation]);

  // Load vehicle segments if not available - optimized to prevent re-renders
  useEffect(() => {
    const loadVehicleSegments = async () => {
      if (!vehicleSegments || !(vehicleSegments as any[])?.length) {        try {
          Logger.log('🚗 Loading vehicle segments for RideScreen');
          const option = {
            url: ENDPOINTS.GET_VEHICLE_SEGMENTS,
            data: {},
            server: 1,
          };
          const response = await getReqWithCache(option);
          if (response?.data) {
            dispatch(setVehicleSegments({ vehicleSegments: response.data }));
            Logger.log('✅ Vehicle segments loaded:', response.data.length);
          }
        } catch (error) {
          Logger.error('❌ Error loading vehicle segments:', error);
        }
      }
    };

    loadVehicleSegments();
  }, [vehicleSegments, dispatch]); // Use vehicleSegments directly instead of length

  // Calculate initial map region
  const initialMapRegion = useMemo((): MapRegion => {
    if (!currentRide || mapMarkers.length === 0) {
      return {
    latitude: 17.385,
    longitude: 78.4867,
    latitudeDelta: 0.0922,
    longitudeDelta: 0.0421,
  };
    }

    const coordinates = [...mapMarkers.map(m => m.coordinate)];
    if (driverLocation) {
      coordinates.push(driverLocation);
    }

    const latitudes = coordinates.map(c => c.latitude);
    const longitudes = coordinates.map(c => c.longitude);
    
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
      latitudeDelta: Math.max(deltaLat, 0.01),
      longitudeDelta: Math.max(deltaLng, 0.01),
    };
  }, [currentRide, mapMarkers, driverLocation]);

  // Bottom sheet change handler with camera control
  const handleSheetChanges = useCallback((index: number) => {
    Logger.log('Bottom sheet changed to index:', index);
    handleSheetChange(index);
    
    // Dynamic map camera based on bottom sheet state and ride status
    setTimeout(() => {
      if (index === 0) {
        // When collapsed, fit all markers
        animateToFitAllMarkers();
      } else if (index === 1) {
        // When partially open, focus based on ride status
        if (currentRide?.status === RIDE_STATUS_CODES.ACCEPTED) {
          animateToSourceWithZoom();
        } else if (currentRide?.status === RIDE_STATUS_CODES.ONGOING) {
          animateToDestinationWithZoom();
        } else {
          animateToFitAllMarkers();
        }
      } else {
        // When fully open, focus on driver if available
        if (driverLocation) {
          animateToDriverLocation();
        } else {
          animateToFitAllMarkers();
        }
      }
    }, 300);
  }, [handleSheetChange, animateToFitAllMarkers, animateToSourceWithZoom, animateToDestinationWithZoom, animateToDriverLocation, currentRide?.status, driverLocation]);

  // Handle safety button press
  const handleSafetyPress = useCallback(() => {
    Logger.log('🛡️ Navigating to safety center');
    (navigation as any).navigate(ScreenRouteNames.SAFETY_CENTER_SCREEN);
  }, [navigation]);

  // Handle back button press  
  const handleBackPress = useCallback(() => {
    Logger.log("⬅️ Back button pressed - navigating to MAIN_APP");
    (navigation as any).navigate(ScreenRouteNames.MAIN_APP);
  }, [navigation]);

  // Handle cancel request
  const handleCancelRequest = useCallback(() => {
    if (!canCancelRide) return;
    Logger.log('🚫 Opening cancel ride bottom sheet');
    cancelBottomSheetRef.current?.present();
  }, [canCancelRide]);

  // Handle confirm cancel
  const handleConfirmCancel = useCallback(async (reasonId: string, reasonText: string) => {
    Logger.log('🚫 Confirming ride cancellation:', { reasonId, reasonText });
    await cancelRide(reasonId, reasonText);
    cancelBottomSheetRef.current?.dismiss();
  }, [cancelRide]);

  // Handle close cancel sheet
  const handleCloseCancelSheet = useCallback(() => {
    Logger.log('🚫 Closing cancel ride bottom sheet');
    cancelBottomSheetRef.current?.dismiss();
  }, []);

  // Extract promo code from activeRide if available
  const promoCodeText = useMemo(() => {
    if (!currentRide) return null;
    
    // Check the typed field first, then fallback to possible alternative field names
    const promo = currentRide.promoCode || 
                  (currentRide as any).promo_code || 
                  (currentRide as any).couponCode || 
                  (currentRide as any).coupon_code ||
                  (currentRide as any).appliedPromo ||
                  (currentRide as any).applied_promo;
    
    return promo || null;
  }, [currentRide]);

  useEffect(() => {
    if (driverLocation && driverMetadata) {
      const isStale = isLocationStale();
      Logger.log("Driver location status updated.", { isStale });
    }
  }, [driverLocation, driverMetadata, isLocationStale]);


  // Debug OTP value and convert to string if needed
  const otpValue = useMemo(() => {
    if (!currentRide) return undefined;
    
    const otp = currentRide.otp;
    // Convert OTP to string if it's a number
    if (typeof otp === 'number') {
      return String(otp);
    }
    
    return otp;
  }, [currentRide?.otp, currentRide?._id]);

  if (!currentRide) {
    return (
      <ThemedView style={styles.errorContainer}>
        <ThemedText style={styles.errorText} fontWeight="medium" allowFontScaling={false}>No active ride found</ThemedText>
        <TouchableOpacity 
          style={[
            styles.requestButton,
            { backgroundColor: colors.tokens.action.primary },
          ]}
          onPress={() => (navigation as any).navigate(ScreenRouteNames.REQUEST_RIDE)}
        >
          <ThemedText style={styles.requestButtonText} fontWeight="semibold" allowFontScaling={false}>Request a Ride</ThemedText>
        </TouchableOpacity>
      </ThemedView>
    );
  }

  return (
   <ThemedView style={styles.container}>
      {/* Back Button - Top Left */}
      <ThemedView style={[styles.backButtonContainer, { top: Math.max(insets.top + 10, 50) }]}>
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
            size={normalizeWidth(24)} 
            color={colors.tokens.text.primary} 
          />
        </TouchableOpacity>
      </ThemedView>

      {/* Driver Arriving Header - positioned above map */}
      <DriverArrivingHeader
        rideStatus={currentRide.status}
        routeInfo={routeInfo}
        isLoading={isRouteLoading}
        topInset={Math.max(insets.top + 10, 50)}
      />

        <RealMapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialMapRegion}
        routeIsRoadRoute={routeIsRoadRoute}
        routeCoordinates={routePolyline}
        markers={[
          ...mapMarkers,
          ...(driverLocation
            ? [{
                id: currentRide.driver_info?._id || "active-driver",
                coordinate: {
                  latitude: driverLocation.latitude,
                  longitude: driverLocation.longitude,
                },
                type: "driver" as const,
              }]
            : []),
        ]}
      />

      {/* Connection Status Indicator - Only show if socket is actually disconnected for more than 3 seconds */}

      {/* Floating Action Buttons */}
      <RideFloatingActionButtons
        bottomSheetAnimatedIndex={animatedIndex}
        snapPoints={snapPoints}
        onCenterToDriver={animateToDriverLocation}
        onFitAllMarkers={animateToFitAllMarkers}
        onSafetyPress={handleSafetyPress}
        rideStatus={currentRide.status}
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
          styles.handleIndicator,
          { backgroundColor: colors.tokens.border.subtle },
        ]}
      >
        <BottomSheetScrollView 
          style={[
            styles.bottomSheetContent,
            { paddingBottom: Math.max(30, insets.bottom + 10) }
          ]}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* OTP Section - Hide for ONGOING status */}
          {currentRide.status !== RIDE_STATUS_CODES.ONGOING && (
            <OtpDisplay otp={otpValue} />
          )}
          
          {/* Driver Profile Section */}
          <DriverProfile driverInfo={currentRide.driver_info} />
          
          {/* Location Information Section */}
          <LocationInfo 
            pickup={{
              address: currentRide.source?.address || '',
              coordinates: currentRide.source?.coordinates
            }}
            destination={{
              address: currentRide.destination?.address || '',
              coordinates: currentRide.destination?.coordinates
            }}
            onEditDestination={handleEditDestination}
          />

          {/* Payment and Pricing Section */}
          <PaymentAndPricing 
            paymentMethod={currentRide.payment_type || 'Cash'}
            totalAmount={parseFloat(String(currentRide.fareEstimate?.estimated_total_fare || '0'))}
            currency={(currentRide as any).currencyCode === 'INR' ? '₹' : (currentRide as any).currencyCode === 'BTN' || !(currentRide as any).currencyCode ? 'Nu.' : (currentRide as any).currencyCode}
            onCancel={handleCancelRequest}
            promoCode={promoCodeText}
            showCancelButton={currentRide.status !== RIDE_STATUS_CODES.ONGOING}
          />
        </BottomSheetScrollView>
      </BottomSheet>

      {/* Cancel Ride Bottom Sheet */}
      <CancelRideBottomSheet
        bottomSheetRef={cancelBottomSheetRef}
        cancellationReasons={cancellationReasons}
        isLoading={isCancelling}
        onConfirmCancel={handleConfirmCancel}
        onClose={handleCloseCancelSheet}
      />
  </ThemedView>
);
};

export default RideScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  connectionStatus: {
    position: 'absolute',
    top: normalizeHeight(200), // Below the header
    left: ResponsiveSpacing.medium,
    right: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.tokens.semantic.warning.background,
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.tiny,
    borderRadius: normalizeWidth(8),
    alignItems: 'center',
    zIndex: 999,
  },
  connectionStatusText: {
    color: Colors.light.tokens.semantic.warning.foreground,
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
  },
  bottomSheetContent: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingBottom: ResponsiveSpacing.medium,
  },
  bottomSheetBackground: {
    backgroundColor: Colors.light.white,
  },
  handleIndicator: {
    backgroundColor: Colors.light.secondary_gray,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  errorText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.secondary_gray,
    marginBottom: ResponsiveSpacing.small,
    textAlign: 'center',
  },
  requestButton: {
    backgroundColor: Colors.light.tokens.action.primary,
    paddingVertical: ResponsiveSpacing.small,
    paddingHorizontal: ResponsiveSpacing.medium,
    borderRadius: normalizeWidth(12),
  },
  requestButtonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
  },
  backButtonContainer: {
    position: 'absolute',
    left: ResponsiveSpacing.medium,
    zIndex: 1000,
  },
  backButton: {
    width: normalizeWidth(44),
    height: normalizeHeight(44),
    borderRadius: normalizeWidth(22),
    backgroundColor: Colors.light.white,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: normalizeHeight(4) },
    shadowOpacity: 0.25,
    shadowRadius: normalizeWidth(8),
    elevation: 8,
  },
});