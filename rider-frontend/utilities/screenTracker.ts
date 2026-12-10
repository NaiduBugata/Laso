import { NavigationContainerRef, NavigationState } from '@react-navigation/native';
import PerformanceMonitor from './performanceMonitor';
import { Logger } from './utilityFunctions';

// Track the current screen being displayed
let currentScreen = '';
let screenStartTime = 0;

/**
 * Tracks screen view events in the app
 * @param navigationRef - Reference to the navigation container
 */
// Define the root stack param list type
type RootStackParamList = {
  [key: string]: object | undefined;
};

export const trackScreenView = (
  navigationRef: React.RefObject<NavigationContainerRef<RootStackParamList>>,
  routeNameRef: React.MutableRefObject<string | undefined>
) => {
  try {
    // Track screen transitions
    navigationRef.current?.addListener('state', () => {
      const previousRouteName = routeNameRef.current;
      const currentRoute = navigationRef.current?.getCurrentRoute();
      const currentRouteName = currentRoute?.name;

      if (previousRouteName !== currentRouteName && currentRouteName) {
        // Log screen transition
        Logger.log(`Screen changed from ${previousRouteName || 'N/A'} to ${currentRouteName}`);
        
        // Track screen view locally.
        trackScreenPerformance(previousRouteName, currentRouteName);
        
        // Update the route name reference
        routeNameRef.current = currentRouteName;
      }
    });
  } catch (error) {
    Logger.error('Error in trackScreenView:', error);
  }
};

/**
 * Tracks screen performance metrics
 * @param previousScreen - Name of the previous screen
 * @param currentScreen - Name of the current screen
 */
const trackScreenPerformance = async (
  previousScreen: string | undefined,
  currentScreen: string
) => {
  try {
    const now = Date.now();
    
    // End tracking for the previous screen
    if (previousScreen && screenStartTime > 0) {
      const duration = now - screenStartTime;
      await PerformanceMonitor.getInstance().addAttribute(
        `screen_${previousScreen}`,
        'time_spent_ms',
        duration.toString()
      );
      
      // Log screen time spent
      Logger.log(`Time spent on ${previousScreen}: ${duration}ms`);
      
      // End the trace for the previous screen
      await PerformanceMonitor.getInstance().stopTrace(`screen_${previousScreen}`);
    }
    
    // Start tracking for the new screen
    screenStartTime = now;
    currentScreen = currentScreen;
    
    // Start a new trace for the current screen
    await PerformanceMonitor.getInstance().startTrace(`screen_${currentScreen}`);
    await PerformanceMonitor.getInstance().addAttribute(
      `screen_${currentScreen}`,
      'screen_name',
      currentScreen
    );
    
    // Log screen view event
    Logger.log(`Screen view: ${currentScreen}`);
  } catch (error) {
    Logger.error('Error in trackScreenPerformance:', error);
  }
};

/**
 * Handles app state changes for screen tracking
 * @param nextAppState - The next app state
 */
export const handleAppStateChange = async (nextAppState: string) => {
  try {
    if (nextAppState === 'background') {
      // App is going to background, stop tracking current screen
      if (currentScreen && screenStartTime > 0) {
        const duration = Date.now() - screenStartTime;
        await PerformanceMonitor.getInstance().addAttribute(
          `screen_${currentScreen}`,
          'time_spent_ms',
          duration.toString()
        );
        await PerformanceMonitor.getInstance().stopTrace(`screen_${currentScreen}`);
        Logger.log(`App backgrounded, stopped tracking ${currentScreen}`);
      }
    } else if (nextAppState === 'active') {
      // App is coming to foreground, start tracking current screen again
      if (currentScreen) {
        screenStartTime = Date.now();
        await PerformanceMonitor.getInstance().startTrace(`screen_${currentScreen}`);
        Logger.log(`App active, resumed tracking ${currentScreen}`);
      }
    }
  } catch (error) {
    Logger.error('Error in handleAppStateChange:', error);
  }
};

/**
 * Gets the active screen name from navigation state
 * @param state - Navigation state
 * @returns The name of the active screen
 */
export const getActiveRouteName = (state: NavigationState): string => {
  try {
    if (!state) {
      return '';
    }

    const route = state.routes[state.index || 0];

    if (route.state) {
      // Recursively get the active route name in nested navigators
      return getActiveRouteName(route.state as NavigationState);
    }

    return route.name;
  } catch (error) {
    Logger.error('Error getting active route name:', error);
    return '';
  }
};
