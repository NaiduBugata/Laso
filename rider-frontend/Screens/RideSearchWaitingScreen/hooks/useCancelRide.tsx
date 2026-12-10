import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { CommonActions } from '@react-navigation/native';
import { setActiveRide } from '../../../redux/slice/RideSlice';
import { RIDE_STATUS_CODES } from '../../../utilities/utilityFunctions';
import { ENDPOINTS, postReq } from '../../../config';
import { useToast } from '../../../utilities';
import { Logger } from '../../../utilities/utilityFunctions';
import ScreenRouteNames from '../../../routes/ScreenRouteNames';

interface UseCancelRideProps {
  activeRide: any;
  originalRequestRideData?: any;
}

interface UseCancelRideReturn {
  isCancelling: boolean;
  cancelRide: (reasonId: string, reasonText: string) => Promise<boolean>;
}

export const useCancelRide = ({ activeRide, originalRequestRideData }: UseCancelRideProps): UseCancelRideReturn => {
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const { showToast } = useToast();
  const [isCancelling, setIsCancelling] = useState(false);

  const cancelRide = useCallback(async (reasonId: string, reasonText: string) => {
    try {
      setIsCancelling(true);
      console.log("activeRide", activeRide,originalRequestRideData);
      // Get ride ID from the ride data (supporting both old and new structure)
      const rideId = activeRide?.rideId || activeRide?._id;
      const requestType = activeRide?.request_type||'';
      if (!rideId) {
        Logger.error('❌ No ride ID found for cancellation');
        showToast("error", "Cannot cancel ride: No ride ID found");
        return false;
      }
      
      // Prepare payload for API call
      const payload = {
        rideId: rideId,
        type: RIDE_STATUS_CODES.CANCELED_BY_USER,
        cancellation_id: reasonId,
        request_type: requestType, // Default to daily ride type
      };
      
      Logger.log('🚫 Cancelling ride via API:', payload);
      
      // Make the API call to cancel the ride
      const response = await postReq({
        url: ENDPOINTS.CANCEL_RIDE,
        data: payload,
        server: 2
      });
      
      Logger.log('🔄 Ride cancellation API response:', response);
      
      // Check if cancellation was successful
      if (response && response.success) {
        Logger.log('✅ Ride cancelled successfully');
        
        // Clear the active ride from Redux
        dispatch(setActiveRide({ activeRide: [] }));
        
                 Logger.log('🚗 Navigating back to RequestRideScreen after successful cancellation with original data:', originalRequestRideData);
        
                 // Navigate back to RequestRideScreen using original data
         if (originalRequestRideData) {
           navigation.dispatch(
             CommonActions.reset({
               index: 0,
               routes: [
                 {
                   name: ScreenRouteNames.REQUEST_RIDE,
                   params: { requestRideData: originalRequestRideData }
                 }
               ]
             })
           );
         } else {
           // Fallback to home if no original data
           Logger.warn('⚠️ No original request data found, navigating to home');
           navigation.dispatch(
             CommonActions.reset({
               index: 0,
               routes: [{ name: ScreenRouteNames.HOME_SCREEN }]
             })
           );
         }
        
        showToast("success", "Ride cancelled successfully");
        return true;
      } else {
        // Cancellation failed
        Logger.error('❌ Ride cancellation failed:', response?.message || 'Unknown error');
        showToast("error", response?.message || "Failed to cancel ride");
        return false;
      }
    } catch (error) {
      Logger.error("❌ Error canceling ride:", error);
      showToast("error", "Failed to cancel ride");
      return false;
    } finally {
      setIsCancelling(false);
    }
  }, [activeRide, dispatch, navigation, showToast]);

  return {
    isCancelling,
    cancelRide,
  };
}; 