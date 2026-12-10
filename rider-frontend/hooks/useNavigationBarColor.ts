import { Logger } from '@/utilities/utilityFunctions';
import { Colors } from '@/constants/Colors';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import changeNavigationBarColor from 'react-native-navigation-bar-color';

interface NavigationBarColorOptions {
  color: string;
  lightIcons?: boolean;
  resetOnUnmount?: boolean;
  resetColor?: string;
}

/**
 * Custom hook to change Android navigation bar color
 * @param options Configuration options for navigation bar color
 * @param dependencies Array of dependencies to trigger color changes
 */
export const useNavigationBarColor = (
  options: NavigationBarColorOptions = { 
    color: Colors.light.tokens.background.canvas,
    lightIcons: false,
    resetOnUnmount: true,
    resetColor: 'transparent'
  },
  dependencies: any[] = []
) => {
  useEffect(() => {
    const setNavigationBarColor = async () => {
      if (Platform.OS === 'android') {
        try {
          const response = await changeNavigationBarColor(
            options.color, 
            options.lightIcons ?? false
          );
          // Logger.log('Navigation bar color changed:', response);
        } catch (e) {
          Logger.error('Error changing navigation bar color:', e);
        }
      }
    };
    
    setNavigationBarColor();
    
    return () => {
      // Reset to default color on unmount if specified
      if (Platform.OS === 'android' && options.resetOnUnmount) {
        try {
          changeNavigationBarColor(
            options.resetColor || 'transparent', 
            options.lightIcons ?? false
          );
        } catch (e) {
          Logger.error('Error resetting navigation bar color:', e);
        }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
};
