import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { setShouldNavigateToRequestRide, setShouldNavigateToRideScreen, setShouldNavigateToCompletedScreen, setShouldNavigateToMainApp, clearRequestRideData } from '@/redux/slice/RideSlice';
import { store } from '@/redux/store';
import ScreenRouteNames from '@/routes/ScreenRouteNames';
import { Logger } from '@/utilities/utilityFunctions';
import { CommonActions } from '@react-navigation/native';
import { useToast } from '@/utilities/Toast';

/**
 * NavigationListener component that monitors Redux navigation flags
 * and handles navigation triggered by FCM notifications or other non-component contexts.
 * 
 * Usage: Add this component to your App.tsx or RootNavigator
 * <NavigationListener />
 */
export const NavigationListener = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  
  // Listen for navigation flags in Redux
  const { shouldNavigateToRequestRide, requestRideData, shouldNavigateToRideScreen, shouldNavigateToCompletedScreen, shouldNavigateToMainApp } = useSelector((state: any) => state.rides);

  useEffect(() => {
    if (shouldNavigateToRequestRide) {
      Logger.log('🧭 NavigationListener: Navigating to RequestRideScreen due to ride cancellation');
      
      // Show appropriate toast message
      if (requestRideData) {
        // This is likely from driver cancellation (has restored data)
        showToast('error', 'Driver cancelled the ride');
        Logger.log('🧭 NavigationListener: Driver cancellation detected - showing toast');
      }
      
      if (requestRideData) {
        // Use same navigation pattern as useRideCancellation with requestRideData
        Logger.log('🧭 NavigationListener: Using CommonActions.reset with requestRideData:', requestRideData);
        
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
        
        // Clear the requestRideData to prevent stale data
        dispatch(clearRequestRideData());
        
        Logger.log('🧭 NavigationListener: Navigation with requestRideData completed');
      } else {
        // Fallback to simple navigation
        Logger.log('🧭 NavigationListener: No requestRideData, using simple navigation');
        (navigation as any).navigate(ScreenRouteNames.REQUEST_RIDE);
      }
      
      // Reset the navigation flag
      dispatch(setShouldNavigateToRequestRide({ shouldNavigate: false }));
      
      Logger.log('🧭 NavigationListener: Navigation completed and flags reset');
    }
  }, [shouldNavigateToRequestRide, requestRideData, navigation, dispatch]);

  // Handle navigation to RideScreen when ride is accepted
  useEffect(() => {
    if (shouldNavigateToRideScreen) {
      Logger.log('🧭 NavigationListener: Navigating to RideScreen due to ride acceptance');
      
      // Navigate to RideScreen (replace to remove current screen from stack)
      (navigation as any).reset({
        index: 0,
        routes: [{ name: ScreenRouteNames.RIDE }],
      });
      
      // Reset the navigation flag
      dispatch(setShouldNavigateToRideScreen({ shouldNavigate: false }));
      
      Logger.log('🧭 NavigationListener: Navigation to RideScreen completed and flag reset');
    }
  }, [shouldNavigateToRideScreen, navigation, dispatch]);

  // Handle navigation to RideCompletedScreen when ride is completed
  useEffect(() => {
    if (shouldNavigateToCompletedScreen) {
      Logger.log('🧭 NavigationListener: Navigating to RideCompletedScreen due to ride completion');
      
      // Get active ride data from Redux to pass as rideInfo parameter
      const state = store.getState();
      const activeRide = (state as any).rides?.activeRide;
      
      if (!activeRide || !activeRide._id) {
        Logger.error('🚨 NavigationListener: No active ride data found for RideCompletedScreen');
        dispatch(setShouldNavigateToCompletedScreen({ shouldNavigate: false }));
        return;
      }
      
      // Transform activeRide data to match RideCompletedScreen's expected rideInfo structure
      const rideInfo = {
        id: activeRide._id || '',
        _id: activeRide._id || '',
        source: {
          address: activeRide.source?.address || 'Unknown pickup location'
        },
        destination: {
          address: activeRide.destination?.address || 'Unknown destination'
        },
        fare: {
          totalFare: activeRide.fareDetails?.totalFare || activeRide.fare?.totalFare || 0,
          actualDistance: activeRide.fareDetails?.actualDistance || activeRide.fare?.actualDistance || 'N/A',
          actualDuration: activeRide.fareDetails?.actualDuration || activeRide.fare?.actualDuration || 'N/A'
        },
        poolGroup: activeRide.poolGroup || null,
        driver_info: activeRide.driver_info || {},
        cabType: activeRide.cabType || 'Unknown',
        status: activeRide.status || 18,
        payment_type: activeRide.payment_type || 'cash'
      };
      
      Logger.log('🧭 NavigationListener: Transformed ride data for RideCompletedScreen:', rideInfo);
      
      // Navigate to RideCompletedScreen with proper rideInfo parameter
      (navigation as any).reset({
        index: 0,
        routes: [{ 
          name: ScreenRouteNames.RIDE_COMPLETED_SCREEN,
          params: { rideInfo }
        }],
      });
      
      // Reset the navigation flag
      dispatch(setShouldNavigateToCompletedScreen({ shouldNavigate: false }));
      
      Logger.log('🧭 NavigationListener: Navigation to RideCompletedScreen completed and flag reset');
    }
  }, [shouldNavigateToCompletedScreen, navigation, dispatch]);

  // Handle navigation to MAIN_APP
  useEffect(() => {
    if (shouldNavigateToMainApp) {
      Logger.log('🧭 NavigationListener: Navigating to MAIN_APP');
      
      // Navigate to MAIN_APP and reset navigation stack
      (navigation as any).reset({
        index: 0,
        routes: [{ name: ScreenRouteNames.MAIN_APP }],
      });
      
      // Reset the navigation flag
      dispatch(setShouldNavigateToMainApp({ shouldNavigate: false }));
      
      Logger.log('🧭 NavigationListener: Navigation to MAIN_APP completed and flag reset');
    }
  }, [shouldNavigateToMainApp, navigation, dispatch]);

  // This component doesn't render anything
  return null;
};

export default NavigationListener; 