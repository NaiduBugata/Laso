import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';

interface UseRideBottomSheetAnimationProps {
  snapPoints: string[];
}

interface RideBottomSheetAnimationHook {
  animatedIndex: Animated.AnimatedAddition<number>;
  handleSheetChange: (index: number) => void;
}

export const useRideBottomSheetAnimation = ({ 
  snapPoints 
}: UseRideBottomSheetAnimationProps): RideBottomSheetAnimationHook => {
  const animatedIndex = useRef(new Animated.Value(1)).current;
  
  const handleSheetChange = useCallback((index: number) => {
    // Animate the index value for smooth transitions
    Animated.timing(animatedIndex, {
      toValue: index,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [animatedIndex]);

  return {
    animatedIndex,
    handleSheetChange,
  };
}; 