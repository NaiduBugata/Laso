import { useEffect, useCallback, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { RIDE_STATUS_CODES, Logger, fetchRideStatus } from '@/utilities/utilityFunctions';
import { setActiveRide, setShouldNavigateToCompletedScreen } from '@/redux/slice/RideSlice';
import { SocketService } from '@/src/services/socket/SocketService';
import { ActiveRide } from '@/types/ride';
import { RootState } from '@/redux/store';
import { ScreenRouteNames } from '@/routes';
import { useToast } from '@/utilities/Toast';

interface RideStatusPayload {
  status: number;
  data?: ActiveRide;
  rideId?: string;
  message?: string;
}

interface UseRideStatusReturn {
  isListening: boolean;
  requestLiveRideUpdate: (rideId?: string) => void;
}

export const useRideStatus = (onDriverLocationUpdate?: (locationData: any) => void): UseRideStatusReturn => {
  const dispatch = useDispatch();
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const { activeRide } = useSelector((state: RootState) => state.rides);
  
  // Throttling refs
  const lastUpdateRef = useRef<number>(0);
  const throttleTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const THROTTLE_DELAY = 5000; // 5 seconds throttle
  
  // Navigation flag to prevent multiple navigation attempts
  const isNavigatingRef = useRef<boolean>(false);

  // Get the actual ride data with proper type checking
  const currentRide: ActiveRide | null = (() => {
    if (!activeRide) return null;
    if (Array.isArray(activeRide)) {
      return activeRide.length > 0 ? activeRide[0] as ActiveRide : null;
    }
    return activeRide as ActiveRide;
  })();

  // Handle ride status updates - will be used for API responses in the future
  const handleRideStatusUpdate = useCallback((payload: RideStatusPayload | string) => {
    try {
      // Parse payload if it's a string
      const parsedPayload: RideStatusPayload = typeof payload === 'string' 
        ? JSON.parse(payload) 
        : payload;

      Logger.log('🚗 Ride status update received:', {
        status: parsedPayload.status,
        rideId: parsedPayload.rideId || parsedPayload.data?._id,
        hasData: !!parsedPayload.data
      });

      // Handle cancellation statuses (10: CANCELED_BY_USER, 11: CANCELED_BY_DRIVER)
      if (parsedPayload.status === RIDE_STATUS_CODES.CANCELED_BY_USER || 
          parsedPayload.status === RIDE_STATUS_CODES.CANCELED_BY_DRIVER) {
        
        // Prevent multiple navigation attempts
        if (isNavigatingRef.current) {
          Logger.log('🚫 Already navigating, ignoring duplicate cancellation event');
          return;
        }
        
        isNavigatingRef.current = true;
        
        Logger.log('🚫 Ride cancelled:', {
          rideId: parsedPayload.rideId || parsedPayload.data?._id,
          status: parsedPayload.status,
          cancelledBy: parsedPayload.status === RIDE_STATUS_CODES.CANCELED_BY_USER ? 'USER' : 'DRIVER'
        });

        // Update Redux state to cancelled status
        dispatch(setActiveRide({ 
          activeRide: { 
            ...currentRide,
            ...parsedPayload.data,
            status: RIDE_STATUS_CODES.DEFAULT 
          }
        }));

        // Show appropriate cancellation message based on who cancelled
        const cancellationMessage = parsedPayload.status === RIDE_STATUS_CODES.CANCELED_BY_USER 
          ? 'You cancelled the ride' 
          : 'Driver cancelled the ride';
        
        // Show toast notification
        if (showToast) {
          showToast('error', cancellationMessage);
        }

        // Navigate back to RequestRide screen
        setTimeout(() => {
          const isPoolRide = currentRide?.poolGroup !== null && currentRide?.poolGroup !== undefined;
          const requestType = isPoolRide ? 20 : 10;
          
          const requestRideData = {
            source: currentRide?.source || null,
            destination: currentRide?.destination || null,
            rideCategory: requestType,
            status: RIDE_STATUS_CODES.DEFAULT
          };

          Logger.log('🏠 Navigating back to RequestRideScreen after cancellation.');
          
          if (navigation && navigation.reset) {
            navigation.reset({
              index: 1,
              routes: [
                {
                  name: ScreenRouteNames.MAIN_APP
                },
                {
                  name: ScreenRouteNames.REQUEST_RIDE,
                  params: { requestRideData }
                }
              ]
            });
          }
          
          // Reset navigation flag after navigation
          setTimeout(() => {
            isNavigatingRef.current = false;
          }, 2000);
        }, 1500);

        return; // Exit early for cancellation
      }

      // Check if this is a status we care about (ACCEPTED or ONGOING)
      if (parsedPayload.status === RIDE_STATUS_CODES.ACCEPTED || 
          parsedPayload.status === RIDE_STATUS_CODES.ONGOING) {
        
        Logger.log(`🎯 Processing ride status ${parsedPayload.status === RIDE_STATUS_CODES.ACCEPTED ? 'ACCEPTED' : 'ONGOING'}`);
        
        // Update Redux store with the new ride data
        if (parsedPayload.data) {
          // Preserve existing ride data including OTP
          const updatedRide = {
            ...currentRide, // Preserve existing ride data including OTP
            ...parsedPayload.data, // Apply new data from server
            // Explicitly preserve OTP if it exists in current ride but not in new data
            otp: parsedPayload.data.otp || currentRide?.otp,
          };
          
          // Dispatch with the expected payload structure for the slice
          dispatch(setActiveRide({ activeRide: updatedRide }));
          Logger.log('✅ Active ride updated in Redux store with OTP preserved');
        } else if (parsedPayload.rideId && currentRide && currentRide._id === parsedPayload.rideId) {
          // If we only have rideId and it matches current ride, update status
          dispatch(setActiveRide({ 
            activeRide: {
              ...currentRide,
              status: parsedPayload.status
            }
          }));
          Logger.log('✅ Active ride status updated');
        }
      } else {
        Logger.log(`ℹ️ Ignoring ride status ${parsedPayload.status} (not ACCEPTED, ONGOING, or CANCELLATION)`);
      }
    } catch (error) {
      Logger.error('❌ Error handling ride status update:', error);
    }
  }, [dispatch, currentRide, navigation, showToast]);

  // Request live ride update - temporarily disabled, will use API calls
  const requestLiveRideUpdate = useCallback((rideId?: string) => {
    Logger.log('📡 Live ride updates temporarily disabled - using API fallback');
    // TODO: Implement API-based live ride updates
  }, []);

  // Use API polling & Socket room join for live ride status synchronization
  useEffect(() => {
    if (!currentRide?._id) return;

    const socket = SocketService.getInstance();
    if (socket.isConnected()) {
      socket.emit('ride:subscribe', { rideId: currentRide._id });
    }

    const syncRide = async () => {
      try {
        const updated: any = await fetchRideStatus(currentRide._id);
        if (updated?.status === RIDE_STATUS_CODES.COMPLETED) {
          dispatch(setShouldNavigateToCompletedScreen({ shouldNavigate: true }));
        }
      } catch {}
    };

    const pollInterval = setInterval(() => {
      if (currentRide?._id) {
        void syncRide();
      }
    }, 4000);

    return () => {
      clearInterval(pollInterval);
    };
  }, [currentRide?._id, dispatch]);

  return {
    isListening: true, // Return true to maintain compatibility
    requestLiveRideUpdate
  };
}; 