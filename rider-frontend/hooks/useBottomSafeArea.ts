import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface UseBottomSafeAreaOptions {
  additionalPadding?: number;
  minPadding?: number;
}

/**
 * Custom hook to get consistent bottom padding that accounts for device safe areas.
 * This ensures UI elements don't go behind system navigation bars.
 * 
 * @param options Configuration options
 * @param options.additionalPadding Extra padding to add beyond the safe area (default: 10)
 * @param options.minPadding Minimum padding to ensure even on devices without navigation bars (default: 20)
 * @returns The calculated bottom padding value
 */
export const useBottomSafeArea = (options: UseBottomSafeAreaOptions = {}) => {
  const { additionalPadding = 10, minPadding = 30 } = options;
  const insets = useSafeAreaInsets();
  
  return Math.max(minPadding, insets.bottom + additionalPadding);
};

export default useBottomSafeArea; 