/**
 * RideEventHandler - Handles all ride-related socket events
 *
 * This handler processes:
 * - Ride status updates (acceptance, cancellation, completion)
 * - OTP verification responses
 * - Ride completion events for both daily and pool rides
 * - Integration with Redux state and navigation
 */

import {
  EventHandler,
  ProcessedEvent,
} from "../../../types/socket/SocketTypes";
import { Logger } from "../../../../utilities/utilityFunctions";
import { store } from "../../../../redux/store";
import {
  setActiveRide,
  setShouldNavigateToRideScreen,
  setShouldNavigateToCompletedScreen,
  setShouldNavigateToRequestRide,
  setShouldNavigateToMainApp,
} from "../../../../redux/slice/RideSlice";
import { SOCKET_EVENTS } from "../../socket/SocketConfig";
import { RIDE_STATUS_CODES } from "../../../../utilities/utilityFunctions";

// Ride status interfaces based on API documentation
interface RideStatusData {
  success: boolean;
  message: string;
  data?: {
    _id?: string;
    driver_info?: {
      name: string;
      mobile: string;
      avatar: string;
      _id: string;
    };
    source?: {
      coordinates: number[];
      address: string;
      city?: string;
    };
    destination?: {
      coordinates: number[];
      address: string;
      city?: string;
    };
    cabType?: string;
    status?: number;
    payment_type?: string;
    fareEstimate?: {
      estimated_total_fare?: number;
      distance?: string;
      duration?: string;
    };
    otp?: string;
    share_link?: string;
    rideId?: string;
    cancellation_reason?: string;
    vehicle_details?: {
      numberPlate: string;
      vehicleName: string;
      color: string;
      segment_type: string;
    };
  };
  status?: number;
  isForUser?: boolean;
}

interface RideOtpData {
  success: boolean;
  message: string;
  rideId: string;
  share_link?: string;
}

interface CompleteRideData {
  success: boolean;
  message: string;
  data?: {
    actualFare?: {
      estimated_total_fare?: number;
      base_fare?: number;
      distance?: number;
      duration?: number;
      totalFare?: number;
      platformFee?: number;
    };
    poolGroupId?: string;
  };
}

interface GetUserRidesData {
  success: boolean;
  message: string;
  data?: any[]; // Array of ride objects
}

export class RideEventHandler {
  private static instance: RideEventHandler | null = null;

  private constructor() {
    Logger.log("🚗 RideEventHandler initialized");
  }

  public static getInstance(): RideEventHandler {
    if (!RideEventHandler.instance) {
      RideEventHandler.instance = new RideEventHandler();
    }
    return RideEventHandler.instance;
  }

  /**
   * Main event handler that routes to specific handlers
   */
  public handle: EventHandler = async (event: ProcessedEvent<any>) => {
    try {
      Logger.log("🚗 [HANDLER] RideEventHandler processing event:", {
        type: event.type,
        category: event.category,
        rawData: event.data,
        isArray: Array.isArray(event.data),
        timestamp: new Date().toISOString(),
      });

      // 🔧 HANDLE ARRAY DATA STRUCTURE - Extract actual data from array if needed
      let actualData = event.data;
      if (Array.isArray(event.data) && event.data.length > 0 && event.data[0]) {
        actualData = event.data[0]; // Extract first element from array
        Logger.log("🔧 [DATA_FIX] Extracted data from array structure:", {
          originalLength: event.data.length,
          extractedData: actualData,
        });
      }

      // 🔍 SPECIAL DEBUGGING FOR RIDE STATUS EVENTS (INCLUDING CANCELLATION)
      if (
        event.type === SOCKET_EVENTS.RIDE_STATUS ||
        event.type === SOCKET_EVENTS.CANCEL_RIDE
      ) {
        const eventTypeLabel =
          event.type === SOCKET_EVENTS.CANCEL_RIDE
            ? "CANCEL_RIDE"
            : "RIDE_STATUS";
        Logger.log(`🚗 [${eventTypeLabel}] Processing ride event:`, {
          eventType: event.type,
          success: actualData?.success,
          message: actualData?.message,
          rootStatus: actualData?.status,
          nestedStatus: actualData?.data?.status,
          statusPriority: actualData?.status || actualData?.data?.status,
          driverInfo: actualData?.data?.driver_info,
          isRideAcceptance:
            (actualData?.data?.status === 14 || actualData?.status === 14) &&
            actualData?.message?.includes("accepted"),
          isCancellation:
            (actualData?.status === 10 || actualData?.status === 11) &&
            actualData?.message?.includes("cancel"),
          fullData: actualData,
        });
      }

      switch (event.type) {
        case SOCKET_EVENTS.RIDE_STATUS:
        case SOCKET_EVENTS.CANCEL_RIDE:
          // Skip rideStatus processing if this is actually a pool ride completion
          // that should be handled by COMPLETE_POOL_RIDE case instead
          if (
            actualData?.message
              ?.toLowerCase()
              .includes("pool ride completed") ||
            (actualData?.data?.status === 18 &&
              actualData?.message?.toLowerCase().includes("completed"))
          ) {
            Logger.log(
              "🚗 [RIDE_STATUS] Skipping rideStatus processing - this is a pool ride completion that should be handled by COMPLETE_POOL_RIDE case"
            );
            return;
          }
          await this.handleRideStatus(actualData as RideStatusData);
          break;

        case SOCKET_EVENTS.RIDE_OTP:
          await this.handleRideOtp(actualData as RideOtpData);
          break;

        case SOCKET_EVENTS.COMPLETE_RIDE:
          await this.handleCompleteRide(actualData as CompleteRideData);
          break;

        case SOCKET_EVENTS.COMPLETE_POOL_RIDE:
          await this.handleCompletePoolRide(actualData as CompleteRideData);
          break;

        case SOCKET_EVENTS.GET_USER_RIDES:
          await this.handleGetUserRides(actualData as GetUserRidesData);
          break;

        default:
          Logger.warn("🚗 Unhandled ride event type:", event.type);
      }
    } catch (error) {
      Logger.error("❌ Error in RideEventHandler:", {
        event: event.type,
        error,
      });
    }
  };

  /**
   * Handle ride status updates (acceptance, cancellation, etc.)
   */
  private async handleRideStatus(data: RideStatusData): Promise<void> {
    try {
      // Handle the nested structure: data might be ProcessedEvent with nested rideStatus response
      let actualRideStatusData = data;

      // If data has nested structure (ProcessedEvent wrapper), extract the real rideStatus response
      if ((data as any).data && (data as any).data.success !== undefined) {
        actualRideStatusData = (data as any).data;
        Logger.log(
          "🔧 [RIDE_STATUS] Extracted rideStatus data from ProcessedEvent wrapper"
        );
      }

      Logger.log("🚗 [RIDE_STATUS] Processing ride status update:", {
        success: actualRideStatusData.success,
        message: actualRideStatusData.message,
        status:
          actualRideStatusData.data?.status || actualRideStatusData.status,
        hasDriverInfo: !!actualRideStatusData.data?.driver_info,
        driverName: actualRideStatusData.data?.driver_info?.name,
        rideId: actualRideStatusData.data?._id,
        otp: actualRideStatusData.data?.otp,
        isForUser: actualRideStatusData.isForUser,
      });

      if (!actualRideStatusData.success) {
        // Handle failed ride scenarios
        if (actualRideStatusData.message.includes("No drivers accepted")) {
          Logger.log("🚗 No drivers available for ride");

          // Clear active ride and navigate back to request screen
          store.dispatch(setActiveRide({ activeRide: [] }));
          store.dispatch(
            setShouldNavigateToMainApp({ shouldNavigate: true })
          );

          return;
        }
      }

      // Handle successful ride status updates
      if (actualRideStatusData.success && actualRideStatusData.data) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        // Create enhanced ride data
        const enhancedRideData = {
          ...(currentActiveRide || {}),
          _id: actualRideStatusData.data?._id || currentActiveRide?._id,
          driver_info:
            actualRideStatusData.data.driver_info ||
            currentActiveRide?.driver_info,
          source: actualRideStatusData.data.source || currentActiveRide?.source,
          destination:
            actualRideStatusData.data.destination ||
            currentActiveRide?.destination,
          cabType:
            actualRideStatusData.data.cabType || currentActiveRide?.cabType,
          status:
            actualRideStatusData.data.status ||
            actualRideStatusData.status ||
            currentActiveRide?.status,
          payment_type:
            actualRideStatusData.data.payment_type ||
            currentActiveRide?.payment_type,
          fareEstimate:
            actualRideStatusData.data.fareEstimate ||
            currentActiveRide?.fareEstimate,
          otp: actualRideStatusData.data.otp || currentActiveRide?.otp,
          share_link:
            actualRideStatusData.data.share_link ||
            currentActiveRide?.share_link,
          vehicle_details:
            actualRideStatusData.data.vehicle_details ||
            currentActiveRide?.vehicle_details,
          _updatedViaSocket: true,
          _lastSocketUpdate: new Date().toISOString(),
        };

        // Update Redux state
        Logger.log("🚗 [REDUX] Updating Redux with enhanced ride data:", {
          rideId: enhancedRideData._id,
          status: enhancedRideData.status,
          driverName: enhancedRideData.driver_info?.name,
          hasOtp: !!enhancedRideData.otp,
          otp: enhancedRideData.otp,
          timestamp: enhancedRideData._lastSocketUpdate,
        });

        store.dispatch(setActiveRide({ activeRide: enhancedRideData }));

        // Handle navigation based on status - prioritize root level status for cancellations
        const navigationStatus =
          actualRideStatusData.status || actualRideStatusData.data?.status; // Root status takes priority
        Logger.log(
          "🚗 [NAVIGATION] Checking navigation for status:",
          navigationStatus,
          {
            rootStatus: actualRideStatusData.status,
            dataStatus: actualRideStatusData.data?.status,
            message: actualRideStatusData.message,
          }
        );
        await this.handleNavigationForStatus(
          navigationStatus,
          actualRideStatusData
        );

        Logger.log("✅ Ride status updated successfully via socket");
      }
    } catch (error) {
      Logger.error("❌ Error handling ride status:", error);
    }
  }

  /**
   * Handle OTP verification responses
   */
  private async handleRideOtp(data: RideOtpData): Promise<void> {
    try {
      Logger.log("🚗 Processing OTP verification:", data);

      if (data.success) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        if (currentActiveRide && currentActiveRide._id === data.rideId) {
          // Update ride with verified OTP status
          const updatedRide = {
            ...currentActiveRide,
            status: RIDE_STATUS_CODES.ONGOING, // OTP verified = ride started
            share_link: data.share_link || currentActiveRide.share_link,
            _otpVerified: true,
            _otpVerifiedAt: new Date().toISOString(),
            _updatedViaSocket: true,
          };

          store.dispatch(setActiveRide({ activeRide: updatedRide }));

          Logger.log("✅ OTP verification processed successfully");
        }
      }
    } catch (error) {
      Logger.error("❌ Error handling OTP verification:", error);
    }
  }

  /**
   * Handle daily ride completion
   */
  private async handleCompleteRide(data: CompleteRideData): Promise<void> {
    try {
      Logger.log("🚗 Processing ride completion:", data);

      if (data.success) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        if (currentActiveRide) {
          // Destructure actualFare and wrap in fareDetails
          const actualFare = data.data?.actualFare;
          const fareDetails = actualFare
            ? {
                estimated_total_fare: actualFare.estimated_total_fare || 0,
                base_fare: actualFare.base_fare || 0,
                distance: actualFare.distance?.toString() || "0",
                duration: actualFare.duration?.toString() || "0",
                totalFare:
                  actualFare.totalFare || actualFare.estimated_total_fare || 0,
                platformFee: actualFare.platformFee || 0,
                actualDistance: actualFare.distance?.toString() || "0",
                actualDuration: actualFare.duration?.toString() || "0",
              }
            : null;

          // Update ride with completion data
          const completedRide = {
            ...currentActiveRide,
            status: RIDE_STATUS_CODES.COMPLETED,
            fareDetails: fareDetails,
            // Keep original fare as fallback for backward compatibility
            fare: {
              ...(currentActiveRide.fare || {}),
              ...actualFare,
              totalFare:
                actualFare?.totalFare || actualFare?.estimated_total_fare,
            },
            _completedViaSocket: true,
            _completedAt: new Date().toISOString(),
          };

          Logger.log(
            "🚗 Structured fareDetails for ride completion:",
            fareDetails
          );

          store.dispatch(setActiveRide({ activeRide: completedRide }));

          // Navigate to completed screen
          store.dispatch(
            setShouldNavigateToCompletedScreen({ shouldNavigate: true })
          );

          Logger.log("✅ Daily ride completion processed successfully");
        }
      }
    } catch (error) {
      Logger.error("❌ Error handling ride completion:", error);
    }
  }

  /**
   * Handle pool ride completion
   */
  private async handleCompletePoolRide(data: CompleteRideData): Promise<void> {
    try {
      Logger.log("🚗 Processing pool ride completion:", data);

      if (data.success) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        if (currentActiveRide) {
          // Destructure actualFare and wrap in fareDetails (if available for pool rides)
          const actualFare = data.data?.actualFare;
          const fareDetails = actualFare
            ? {
                estimated_total_fare: actualFare.estimated_total_fare || 0,
                base_fare: actualFare.base_fare || 0,
                distance: actualFare.distance?.toString() || "0",
                duration: actualFare.duration?.toString() || "0",
                totalFare:
                  actualFare.totalFare || actualFare.estimated_total_fare || 0,
                platformFee: actualFare.platformFee || 0,
                actualDistance: actualFare.distance?.toString() || "0",
                actualDuration: actualFare.duration?.toString() || "0",
              }
            : null;

          // Update ride with pool completion data
          const completedPoolRide = {
            ...currentActiveRide,
            status: RIDE_STATUS_CODES.COMPLETED,
            poolGroupId: data.data?.poolGroupId,
            fareDetails: fareDetails,
            // Keep original fare as fallback for backward compatibility
            fare: actualFare
              ? {
                  ...(currentActiveRide.fare || {}),
                  ...actualFare,
                  totalFare:
                    actualFare?.totalFare || actualFare?.estimated_total_fare,
                }
              : currentActiveRide.fare,
            _completedViaSocket: true,
            _completedAt: new Date().toISOString(),
            _isPoolRide: true,
          };

          Logger.log(
            "🚗 Structured fareDetails for pool ride completion:",
            fareDetails
          );

          store.dispatch(setActiveRide({ activeRide: completedPoolRide }));

          // Navigate to completed screen
          store.dispatch(
            setShouldNavigateToCompletedScreen({ shouldNavigate: true })
          );

          Logger.log("✅ Pool ride completion processed successfully");
        }
      }
    } catch (error) {
      Logger.error("❌ Error handling pool ride completion:", error);
    }
  }

  /**
   * Handle getUserRides response - STRATEGIC ACTIVE RIDE RECOVERY
   */
  private async handleGetUserRides(data: GetUserRidesData): Promise<void> {
    try {
      // Handle the nested structure: data might be ProcessedEvent with nested getUserRides response
      let actualUserRidesData = data;

      // If data has nested structure (ProcessedEvent wrapper), extract the real getUserRides response
      if ((data as any).data && (data as any).data.success !== undefined) {
        actualUserRidesData = (data as any).data;
        Logger.log(
          "🔧 [USER_RIDES] Extracted getUserRides data from ProcessedEvent wrapper"
        );
      }

      Logger.log("🔍 [USER_RIDES] Processing getUserRides response:", {
        success: actualUserRidesData.success,
        ridesCount: actualUserRidesData.data?.length || 0,
        timestamp: new Date().toISOString(),
      });

      // Handle case when no rides found (success: false, data: [])
      if (
        !actualUserRidesData.success &&
        Array.isArray(actualUserRidesData.data) &&
        actualUserRidesData.data.length === 0
      ) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        Logger.log(
          "🚫 [USER_RIDES] No current rides found on backend, clearing activeRide:",
          {
            message: actualUserRidesData.message,
            hadActiveRide: !!currentActiveRide?._id,
            currentRideId: currentActiveRide?._id || "None",
            currentRideStatus: currentActiveRide?.status || "None",
          }
        );

        // Clear activeRide if we had one
        if (
          currentActiveRide &&
          (currentActiveRide._id || currentActiveRide.status !== -1)
        ) {
          store.dispatch(setActiveRide({ activeRide: [] }));
          Logger.log(
            "✅ [USER_RIDES] ActiveRide cleared due to no backend rides"
          );
        }

        return; // Exit early since no rides to process
      }

      if (
        actualUserRidesData.success &&
        actualUserRidesData.data &&
        Array.isArray(actualUserRidesData.data)
      ) {
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        // Find active rides (not completed/cancelled)
        const activeRides = actualUserRidesData.data.filter(
          (ride) =>
            ride &&
            ride._id &&
            ride.status &&
            ![10, 11, 18].includes(ride.status) // Not cancelled or completed
        );

        Logger.log("🔍 [USER_RIDES] Found active rides:", {
          totalRides: actualUserRidesData.data.length,
          activeRidesCount: activeRides.length,
          activeRideIds: activeRides.map((r) => r._id),
          activeRideStatuses: activeRides.map((r) => r.status),
          currentActiveRideId: currentActiveRide?._id || "None",
          currentActiveRideStatus: currentActiveRide?.status || "None",
        });

        // If we have active rides but no current activeRide in Redux OR RequestRideScreen default status
        if (
          activeRides.length > 0 &&
          (!currentActiveRide ||
            !currentActiveRide._id ||
            currentActiveRide.status === -1)
        ) {
          const latestActiveRide = activeRides[0]; // Use first/latest active ride

          Logger.log(
            "🚗 [USER_RIDES] CRITICAL: Found real active ride, replacing RequestRideScreen default:",
            {
              reason: !currentActiveRide
                ? "no_active_ride"
                : !currentActiveRide._id
                ? "no_ride_id"
                : currentActiveRide.status === -1
                ? "requestride_default_status"
                : "unknown",
              rideId: latestActiveRide._id,
              status: latestActiveRide.status,
              driverName: latestActiveRide.driver_info?.name,
              cabType: latestActiveRide.cabType,
            }
          );

          // Enhance ride data for Redux
          const enhancedRideData = {
            ...latestActiveRide,
            _recoveredViaSocket: true,
            _recoveredAt: new Date().toISOString(),
            _recoveryReason:
              currentActiveRide?.status === -1
                ? "getUserRides_replace_default"
                : "getUserRides_missing_ride",
          };

          // Restore to Redux
          store.dispatch(setActiveRide({ activeRide: enhancedRideData }));

          Logger.log("🚗 [USER_RIDES] Redux updated with real ride data:", {
            previousStatus: currentActiveRide?.status,
            newStatus: latestActiveRide.status,
            rideId: latestActiveRide._id,
            driverName: latestActiveRide.driver_info?.name,
          });

          // Check if we need to navigate based on status
          if (latestActiveRide.status === 14) {
            // Driver accepted - navigate to RideScreen
            Logger.log(
              "🚗 [USER_RIDES] Recovered ride is accepted (status 14) - triggering navigation to RideScreen"
            );
            store.dispatch(
              setShouldNavigateToRideScreen({ shouldNavigate: true })
            );
          }

          Logger.log(
            "✅ [USER_RIDES] Active ride successfully recovered and restored - ActiveRideBubble should now appear"
          );
        }

        // If we have current activeRide but no active rides in response
        else if (
          activeRides.length === 0 &&
          currentActiveRide &&
          currentActiveRide._id
        ) {
          Logger.log(
            "⚠️ [USER_RIDES] No active rides found but Redux has activeRide - possible data inconsistency:",
            {
              reduxRideId: currentActiveRide._id,
              reduxRideStatus: currentActiveRide.status,
            }
          );

          // Don't automatically clear - user might have legitimate active ride
          // Backend data might be delayed or inconsistent
        }

        // If we have matching data
        else if (
          activeRides.length > 0 &&
          currentActiveRide &&
          currentActiveRide._id
        ) {
          const matchingRide = activeRides.find(
            (ride) => ride._id === currentActiveRide._id
          );
          if (matchingRide) {
            Logger.log("matchingRide", matchingRide, currentActiveRide);
            Logger.log(
              "✅ [USER_RIDES] Active ride data consistent between Redux and backend"
            );

            // Update Redux with fresh backend data (including vehicle details)
            const freshRideData = {
              ...currentActiveRide,
              ...matchingRide,
              _updatedFromUserRides: true,
              _lastUserRidesUpdate: new Date().toISOString(),
            };

            store.dispatch(setActiveRide({ activeRide: freshRideData }));
            Logger.log(
              "🔄 [USER_RIDES] Updated activeRide with fresh backend data including vehicle details"
            );
          } else {
            Logger.log(
              "⚠️ [USER_RIDES] Redis activeRide not found in backend active rides - potential data sync issue"
            );
          }
        }
      }
    } catch (error) {
      Logger.error(
        "❌ [USER_RIDES] Error handling getUserRides response:",
        error
      );
    }
  }

  /**
   * Handle navigation based on ride status - MATCHING FCM IMPLEMENTATION
   */
  private async handleNavigationForStatus(
    status: number | undefined,
    data: RideStatusData
  ): Promise<void> {
    if (!status) return;

    try {
      // 🚗 RIDE ACCEPTANCE - EXACT MATCH WITH FCM LOGIC
      const isRideAccepted =
        data.message?.toLowerCase().includes("accepted") || status === 14;
      const isAcceptedStatus = status === 14; // ACCEPTED status code

      if (isRideAccepted && isAcceptedStatus) {
        Logger.log(
          "🚗 [SOCKET] Ride accepted - triggering navigation to RideScreen"
        );
        Logger.log(
          "🚗 [SOCKET] Matching FCM logic: isRideAccepted =",
          isRideAccepted,
          "isAcceptedStatus =",
          isAcceptedStatus
        );

        // Set navigation flag to trigger navigation to RideScreen (EXACT MATCH WITH FCM)
        store.dispatch(setShouldNavigateToRideScreen({ shouldNavigate: true }));

        Logger.log(
          "🚗 [SOCKET] Ride acceptance handled - navigation flag set for RideScreen"
        );
        return;
      }

      // 🚫 RIDE CANCELLATION - ENHANCED LOGIC TO MATCH useRideCancellation UX
      const isRideCancel =
        data.message?.toLowerCase().includes("cancelled") ||
        data.message?.toLowerCase().includes("canceled");
      const isCancelledByUser = status === 10; // CANCELED_BY_USER status code
      const isCancelledByDriver = status === 11; // CANCELED_BY_DRIVER status code

      if (isRideCancel && (isCancelledByUser || isCancelledByDriver)) {
        const cancelledBy = isCancelledByUser ? "user" : "driver";
        const isDrivenCancellation =
          data.message?.toLowerCase().includes("driver") ||
          data.message?.toLowerCase().includes("cancelled by driver") ||
          isCancelledByDriver;

        Logger.log(
          `🚗 [SOCKET] Ride cancelled by ${
            isDrivenCancellation ? "driver" : "user"
          } - implementing same UX as useRideCancellation`
        );

        // Get current active ride data for navigation
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        if (currentActiveRide && data.data) {
          // Determine if this is a pool ride based on poolGroup or request_type
          const isPoolRide =
            (currentActiveRide?.poolGroup !== null &&
              currentActiveRide?.poolGroup !== undefined) ||
            (data.data as any)?.request_type === 20;
          const requestType = isPoolRide ? 20 : 10;

          // Clear the active ride from Redux (EXACT MATCH WITH useRideCancellation)
          store.dispatch(
            setActiveRide({
              activeRide: {
                ...currentActiveRide,
                status: RIDE_STATUS_CODES.DEFAULT,
              },
            })
          );

          // Create requestRideData structure (EXACT MATCH WITH useRideCancellation)
          const requestRideData = {
            source: data.data.source || currentActiveRide?.source || null,
            destination:
              data.data.destination || currentActiveRide?.destination || null,
            rideCategory: requestType,
            status: RIDE_STATUS_CODES.DEFAULT,
          };

          Logger.log("🚗 [SOCKET] Created requestRideData for navigation:", {
            hasSource: !!requestRideData.source,
            hasDestination: !!requestRideData.destination,
            rideCategory: requestRideData.rideCategory,
            isPoolRide,
            cancelledBy: isDrivenCancellation ? "driver" : "user",
          });
          store.dispatch(setActiveRide({ activeRide: [] }));
          // Set navigation flag with data (will be picked up by NavigationListener)
          store.dispatch(
            setShouldNavigateToRequestRide({
              shouldNavigate: true,
              requestRideData: requestRideData,
            })
          );

          // Note: Toast will be shown by NavigationListener or can be added here
          Logger.log(
            "🚗 [SOCKET] Driver cancellation handled - navigation flag set for RequestRideScreen with restored data"
          );
        } else {
          // Fallback: Clear active ride and navigate to MAIN_APP
          store.dispatch(setActiveRide({ activeRide: [] }));
          store.dispatch(setShouldNavigateToMainApp({ shouldNavigate: true }));

          Logger.log(
            "🚗 [SOCKET] Driver cancellation handled - fallback navigation to MAIN_APP"
          );
        }

        return;
      }

      // 🚫 NO DRIVER AVAILABLE - Status 20 handling
      if (status === RIDE_STATUS_CODES.NO_DRIVER_AVAILABLE) {
        Logger.log(
          "🚗 [SOCKET] No driver available (status 20) - clearing activeRide and navigating back"
        );

        // Get current active ride data for navigation
        const currentState = store.getState();
        const currentActiveRide = (currentState as any).rides?.activeRide;

        if (currentActiveRide && data.data) {
          // Determine request type for navigation
          const isPoolRide =
            (currentActiveRide?.poolGroup !== null &&
              currentActiveRide?.poolGroup !== undefined) ||
            (data.data as any)?.request_type === 20;
          const requestType = isPoolRide ? 20 : 10;

          // Prepare original request ride data for navigation back to RequestRideScreen
          const requestRideData = {
            source: data.data.source || currentActiveRide?.source || null,
            destination:
              data.data.destination || currentActiveRide?.destination || null,
            rideCategory: requestType,
            status: RIDE_STATUS_CODES.DEFAULT,
          };

          // Clear the active ride from Redux
          store.dispatch(setActiveRide({ activeRide: [] }));
console.log('000-->',requestRideData)
          // Set navigation flag with preserved data (will be picked up by NavigationListener)
          store.dispatch(
            setShouldNavigateToRequestRide({
              shouldNavigate: true,
              requestRideData: requestRideData,
            })
          );

          Logger.log(
            "🚗 [SOCKET] No driver available handled - navigation flag set for RequestRideScreen with preserved data"
          );
        } else {
          // Fallback: Clear active ride and navigate to MAIN_APP
          store.dispatch(setActiveRide({ activeRide: [] }));
          store.dispatch(setShouldNavigateToMainApp({ shouldNavigate: true }));

          Logger.log(
            "🚗 [SOCKET] No driver available handled - fallback navigation to MAIN_APP"
          );
        }

        return;
      }

      // 🏁 OTHER STATUS HANDLING
      switch (status) {
        case RIDE_STATUS_CODES.COMPLETED:
          // Ride completed - navigate to completed screen
          Logger.log(
            "🚗 [SOCKET] Ride completed - triggering navigation to RideCompletedScreen"
          );
          store.dispatch(
            setShouldNavigateToCompletedScreen({ shouldNavigate: true })
          );
          break;

        default:
          Logger.log("🚗 [SOCKET] No navigation action for status:", status);
      }
    } catch (error) {
      Logger.error("❌ Error handling navigation for status:", {
        status,
        error,
      });
    }
  }

  /**
   * Cleanup and destroy instance
   */
  public static destroy(): void {
    if (RideEventHandler.instance) {
      RideEventHandler.instance = null;
    }
  }
}
