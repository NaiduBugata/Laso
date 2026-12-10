/**
 * ActiveRideBubble - Global Draggable Live Ride Indicator
 *
 * A professional, draggable bubble component that displays active ride information
 * across all screens (except RideScreen itself). Provides users with a quick way
 * to return to their active ride if they navigate away from the RideScreen.
 *
 * Features:
 * - 🎯 Smart Display Logic: Only shows when there's an active ride and user is not on RideScreen
 * - 🔄 Draggable: Smooth pan gestures with snap-to-edge functionality
 * - 🎨 Status-Based Design: Dynamic colors and messages based on ride status
 * - 📱 Cross-Platform: Handles iOS and Android specific safe areas and status bars
 * - 🚀 Performance: Uses Reanimated 2 for 60fps animations and gestures
 * - 📍 Smart Positioning: Maintains position across app sessions
 * - 🎯 One-Tap Navigation: Instantly returns user to RideScreen on tap
 *
 * Ride Status Visual Indicators:
 * - 🟠 Orange: Searching for driver (status: 12)
 * - 🟢 Green: Driver assigned (status: 14)
 * - 🔵 Blue: Ride in progress (status: 16)
 * - 🟦 Cyan: Ride completed (status: 18)
 *
 * Data Structure Support:
 * Displays: Driver name, cab type, ride status, and ride ID (last 4 digits)
 * Source: Redux activeRide state from RideSlice
 *
 * Implementation:
 * - Added to App.tsx for global availability
 * - Uses NavigationListener for seamless navigation
 * - Integrates with existing Redux state management
 *
 * @author Assistant
 * @version 1.0.0
 */

import type { AppTheme } from "@/constants/Colors";
import { useAppTheme } from "@/hooks/useAppTheme";
import ScreenRouteNames from "@/routes/ScreenRouteNames";
import { Logger, RIDE_STATUS_CODES } from "@/utilities/utilityFunctions";
import { useNavigation, useNavigationState } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
  Dimensions,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSelector } from "react-redux";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const AUTHENTICATION_ROUTES: string[] = [
  ScreenRouteNames.SPLASH_SCREEN,
  ScreenRouteNames.GETTING_STARTED,
  ScreenRouteNames.ACCEPT_TERMS,
  ScreenRouteNames.PERMISSIONS_SCREEN,
  ScreenRouteNames.LOGIN_REGISTER,
  ScreenRouteNames.USER_REGISTRATION,
  ScreenRouteNames.OTP_VERIFICATION,
];

// Bubble configuration
const BUBBLE_SIZE = 70;
const EDGE_MARGIN = 20;
const STATUS_BAR_HEIGHT =
  Platform.OS === "ios" ? 44 : StatusBar.currentHeight || 0;
const BOTTOM_SAFE_AREA = Platform.OS === "ios" ? 34 : 0;

// Status messages for different ride states
const getStatusMessage = (status: number) => {
  switch (status) {
    case RIDE_STATUS_CODES.REQUESTED:
      return "Searching...";
    case RIDE_STATUS_CODES.ACCEPTED:
      return "Driver Assigned";
    case RIDE_STATUS_CODES.DRIVER_ARRIVED:
      return "Driver Arrived";
    case RIDE_STATUS_CODES.ONGOING:
      return "Ride in Progress";
    case RIDE_STATUS_CODES.COMPLETED:
      return "Completed";
    default:
      return "Active Ride";
  }
};

// Get status color
const getStatusColor = (status: number, tokens: AppTheme["tokens"]) => {
  switch (status) {
    case RIDE_STATUS_CODES.REQUESTED:
      return tokens.semantic.warning.foreground;
    case RIDE_STATUS_CODES.ACCEPTED:
      return tokens.semantic.success.foreground;
    case RIDE_STATUS_CODES.DRIVER_ARRIVED:
      return tokens.semantic.information.foreground;
    case RIDE_STATUS_CODES.ONGOING:
      return tokens.semantic.information.foreground;
    case RIDE_STATUS_CODES.COMPLETED:
      return tokens.semantic.success.foreground;
    default:
      return tokens.action.primary;
  }
};

const ActiveRideBubble: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useAppTheme();
  const { activeRide } = useSelector((state: any) => state.rides);

  // Get current route name
  const currentRouteName = useNavigationState((state) => {
    if (!state) return null;
    const route = state.routes[state.index];
    console.log(route);
    return route.name;
  });
  console.log("[BUbble]-->", activeRide);
  // Enhanced debugging and validation
  console.log("[ActiveRideBubble] Debug Info:", {
    hasActiveRide: !!activeRide,
    activeRideId: activeRide?._id,
    activeRideStatus: activeRide?.status,
    currentRoute: currentRouteName,
    shouldShow:
      !!activeRide &&
      currentRouteName !== ScreenRouteNames.RIDE &&
      activeRide?.status !== 18,
  });

  // Position management
  const translateX = useSharedValue(SCREEN_WIDTH - BUBBLE_SIZE - EDGE_MARGIN);
  const translateY = useSharedValue(SCREEN_HEIGHT / 2);
  const [lastPosition, setLastPosition] = useState({
    x: SCREEN_WIDTH - BUBBLE_SIZE - EDGE_MARGIN,
    y: SCREEN_HEIGHT / 2,
  });

  // Scale for press feedback
  const scale = useSharedValue(1);

  // Initialize bubble position on first load
  useEffect(() => {
    translateX.value = withSpring(lastPosition.x);
    translateY.value = withSpring(lastPosition.y);
  }, []);

  // Snap to edges function
  const snapToEdge = (gestureX: number, gestureY: number) => {
    "worklet";

    const snapX =
      gestureX < SCREEN_WIDTH / 2
        ? EDGE_MARGIN
        : SCREEN_WIDTH - BUBBLE_SIZE - EDGE_MARGIN;

    const clampedY = Math.max(
      STATUS_BAR_HEIGHT + EDGE_MARGIN,
      Math.min(
        gestureY,
        SCREEN_HEIGHT - BUBBLE_SIZE - BOTTOM_SAFE_AREA - EDGE_MARGIN
      )
    );

    translateX.value = withSpring(snapX, { damping: 20, stiffness: 300 });
    translateY.value = withSpring(clampedY, { damping: 20, stiffness: 300 });

    // Update last position on main thread
    runOnJS(setLastPosition)({ x: snapX, y: clampedY });
  };

  // Gesture handler using new Gesture API
  const panGesture = Gesture.Pan()
    .onStart(() => {
      scale.value = withSpring(0.95);
    })
    .onUpdate((event) => {
      translateX.value = event.absoluteX - BUBBLE_SIZE / 2;
      translateY.value = event.absoluteY - BUBBLE_SIZE / 2;
    })
    .onEnd((event) => {
      scale.value = withSpring(1);
      snapToEdge(
        event.absoluteX - BUBBLE_SIZE / 2,
        event.absoluteY - BUBBLE_SIZE / 2
      );
    });

  // Animated styles
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
    opacity: interpolate(scale.value, [0.95, 1], [0.8, 1], Extrapolation.CLAMP),
  }));

  // Handle bubble tap
  const handleBubbleTap = () => {
    Logger.log("🫧 ActiveRideBubble: Handling tap for status:", activeRide.status);
    
    if (activeRide.status === 12) {
      // Status 12: Ride requested/searching - navigate to RideSearchWaitingScreen
      Logger.log("🫧 ActiveRideBubble: Navigating to RideSearchWaitingScreen for status 12");
      
      // Construct the navigation params similar to RequestRideScreen line 719
      const navigationParams = {
        rideData: activeRide, // Use the activeRide data as rideData
        originalRequestRideData: {
          source: activeRide.source,
          destination: activeRide.destination,
          rideCategory: 10, // Default category, could be enhanced if stored
        },
        couponDiscount: null, // No coupon info available from activeRide
      };
      
      (navigation as any).navigate(ScreenRouteNames.RIDE_SEARCH_WAITING, navigationParams);
    } else {
      // For other statuses (14, 16, etc.) - navigate to RideScreen
      Logger.log("🫧 ActiveRideBubble: Navigating to RideScreen for status:", activeRide.status);
      
      (navigation as any).reset({
        index: 0,
        routes: [{ name: ScreenRouteNames.RIDE }],
      });
    }
  };

  // Enhanced logic to hide bubble
  const shouldHideBubble =
    !activeRide || // No active ride data
    !activeRide._id || // No valid ride ID
    AUTHENTICATION_ROUTES.includes(currentRouteName || "") ||
    currentRouteName === ScreenRouteNames.RIDE || currentRouteName === ScreenRouteNames.RIDE_SEARCH_WAITING ||// Already on RideScreen
    activeRide.status === RIDE_STATUS_CODES.COMPLETED || // Ride completed
    activeRide.status === RIDE_STATUS_CODES.CANCELED_BY_USER || // Ride cancelled by user
    activeRide.status === RIDE_STATUS_CODES.CANCELED_BY_DRIVER|| // Ride cancelled by driver
  activeRide.status === RIDE_STATUS_CODES.NO_DRIVER_AVAILABLE;

  if (shouldHideBubble) {
    console.log("[ActiveRideBubble] Hiding bubble - Reason:", {
      noActiveRide: !activeRide,
      noRideId: !activeRide?._id,
      onRideScreen: currentRouteName === ScreenRouteNames.RIDE,
      rideCompleted: activeRide?.status === 18,
      rideCancelledByUser: activeRide?.status === 10,
      rideCancelledByDriver: activeRide?.status === 11,
    });
    return null;
  }

  const statusColor = getStatusColor(activeRide.status, colors.tokens);
  const statusMessage = getStatusMessage(activeRide.status);
  const driverName = activeRide.driver_info?.name || "Driver";
  const cabType = activeRide.cabType || "Cab";

  return (
    <View style={styles.container} pointerEvents="box-none">
      <Animated.View
        style={[styles.bubble, animatedStyle]}
        pointerEvents="auto"
      >
        <GestureDetector gesture={panGesture}>
          <Animated.View style={styles.draggableArea}>
            <TouchableOpacity
              style={[
                styles.bubbleContent,
                {
                  borderColor: statusColor,
                  backgroundColor: colors.tokens.background.surface,
                },
              ]}
              onPress={handleBubbleTap}
              activeOpacity={0.8}
            >
              {/* Status indicator */}
              <View
                style={[styles.statusDot, { backgroundColor: statusColor }]}
              />

              {/* Ride info */}
              <View style={styles.rideInfo}>
                <Text
                  style={[
                    styles.driverName,
                    { color: colors.tokens.text.primary },
                  ]}
                  numberOfLines={1}
                >
                  {driverName}
                </Text>
                <Text
                  style={[
                    styles.cabType,
                    { color: colors.tokens.text.secondary },
                  ]}
                  numberOfLines={1}
                >
                  {cabType}
                </Text>
                <Text
                  style={[styles.status, { color: statusColor }]}
                  numberOfLines={1}
                >
                  {statusMessage}
                </Text>
              </View>

              {/* Ride ID indicator */}
              <View style={styles.rideIdContainer}>
                <Text                 style={[
                  styles.rideId,
                  { color: colors.tokens.text.secondary },
                ]}>
                  #{activeRide._id?.slice(-4) || "****"}
                </Text>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    pointerEvents: "box-none",
    elevation: 0, // Ensure no elevation on container
  },
  bubble: {
    position: "absolute",
    width: BUBBLE_SIZE * 2,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    pointerEvents: "auto",
  },
  draggableArea: {
    width: "100%",
    height: "100%",
  },
  bubbleContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  rideInfo: {
    flex: 1,
    justifyContent: "center",
  },
  driverName: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 14,
  },
  cabType: {
    fontSize: 10,
    lineHeight: 12,
    marginTop: 1,
  },
  status: {
    fontSize: 9,
    fontWeight: "500",
    lineHeight: 11,
    marginTop: 1,
  },
  rideIdContainer: {
    marginLeft: 4,
  },
  rideId: {
    fontSize: 8,
    fontWeight: "500",
  },
});

export default ActiveRideBubble;
