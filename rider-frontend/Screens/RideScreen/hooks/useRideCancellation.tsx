import { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { CommonActions } from '@react-navigation/native';
import { setActiveRide } from '@/redux/slice/RideSlice';
import { RIDE_STATUS_CODES } from '@/utilities/utilityFunctions';
import { ENDPOINTS, postReq } from '@/config';
import { useToast } from '@/utilities';
import { Logger } from '@/utilities/utilityFunctions';
import ScreenRouteNames from '@/routes/ScreenRouteNames';

interface UseRideCancellationProps {
  activeRide: any;
}

interface UseRideCancellationReturn {
  isCancelling: boolean;
  canCancelRide: boolean;
  cancelRide: (reasonId: string, reasonText: string) => Promise<void>;
}

export const useRideCancellation = ({ activeRide }: UseRideCancellationProps): UseRideCancellationReturn => {
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const { showToast } = useToast();
  const [isCancelling, setIsCancelling] = useState(false);

  // Determine if ride can be cancelled based on status
  const canCancelRide = activeRide?.status === RIDE_STATUS_CODES.ACCEPTED;

  const cancelRide = useCallback(async (reasonId: string, reasonText: string) => {
    try {
      setIsCancelling(true);
      
      // Determine if this is a pool ride based on poolGroup
      const isPoolRide = activeRide?.poolGroup !== null && activeRide?.poolGroup !== undefined;
      const requestType = isPoolRide ? 20 : 10;
      
      // Prepare payload for API call
      const payload = {
        rideId: activeRide?.rideId || activeRide?._id,
        type: RIDE_STATUS_CODES.CANCELED_BY_USER,
        cancellation_id: reasonId,
        request_type: requestType,
      };
      
      Logger.log('🚫 Cancelling ride via API:', {
        ...payload,
        isPoolRide,
        poolGroup: activeRide?.poolGroup
      });
      
      // Make the API call to cancel the ride
      const response = await postReq({
        url: ENDPOINTS.CANCEL_RIDE,
        data: payload,
        server: 2
      });
      
      Logger.log('✅ Ride cancellation API response:', response?.message);
      console.log("activeRide", activeRide);
      // Update Redux state to clear the active ride
      
      // Navigate back to REQUEST_RIDE screen with proper data structure
      const requestRideData = {
        source: activeRide?.source || null,
        destination: activeRide?.destination || null,
        rideCategory: requestType, // Use the determined request type
        status: RIDE_STATUS_CODES.DEFAULT
      };
      dispatch(setActiveRide({ 
        activeRide: requestRideData
      }));
      
      Logger.log('🚗 Navigating back to RequestRideScreen with data:', requestRideData);
      
      // Validate data before navigation
      if (requestRideData.source && requestRideData.destination) {
        // Use replace instead of navigate to avoid stack issues
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [
              {
                name: ScreenRouteNames.REQUEST_RIDE,
                params: { requestRideData }
              }
            ]
          })
        );
      } else {
        Logger.error('❌ Missing ride data after cancellation, navigating to home');
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: ScreenRouteNames.HOME_SCREEN }]
          })
        );
      }
      
      showToast("success", "Ride cancelled successfully");
    } catch (error) {
      Logger.error("Error canceling ride:", error);
      showToast("error", "Failed to cancel ride");
    } finally {
      setIsCancelling(false);
    }
  }, [activeRide, dispatch, navigation, showToast]);

  return {
    isCancelling,
    canCancelRide,
    cancelRide,
  };
}; 