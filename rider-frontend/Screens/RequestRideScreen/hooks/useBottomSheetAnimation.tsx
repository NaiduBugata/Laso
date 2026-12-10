import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';

interface UseBottomSheetAnimationProps {
  snapPoints: string[];
}

interface BottomSheetAnimationHook {
  animatedIndex: Animated.AnimatedAddition<number>;
  handleSheetChange: (index: number) => void;
}

export const useBottomSheetAnimation = ({ 
  snapPoints 
}: UseBottomSheetAnimationProps): BottomSheetAnimationHook => {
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