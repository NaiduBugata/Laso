import React, { useRef, useEffect, useState, ReactNode } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableOpacity,
  Modal,
  BackHandler,
  GestureResponderEvent,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { 
  PanGestureHandler, 
  State as GestureState, 
  PanGestureHandlerStateChangeEvent,
  PanGestureHandlerGestureEvent
} from 'react-native-gesture-handler';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type SnapPoint = string | number;

interface BottomSheetProps {
  isVisible?: boolean;
  onClose: () => void;
  snapPoints?: SnapPoint[];
  initialSnap?: number;
  children: ReactNode;
  title?: string;
  showHandle?: boolean;
  enableBackdropClose?: boolean;
  backgroundColor?: string;
  handleColor?: string;
  backdropColor?: string;
  borderRadius?: number;
  animationDuration?: number;
}

const ThemedBottomSheet: React.FC<BottomSheetProps> = ({
  isVisible = false,
  onClose,
  snapPoints = ['30%', '60%', '90%'],
  initialSnap = 0,
  children,
  title,
  showHandle = true,
  enableBackdropClose = true,
  backgroundColor,
  handleColor,
  backdropColor = 'rgba(0,0,0,0.5)',
  borderRadius,
  animationDuration = 300,
}) => {
  const { colors } = useAppTheme();
  const resolvedBackgroundColor =
    backgroundColor ?? colors.tokens.background.surface;
  const resolvedHandleColor = handleColor ?? colors.tokens.border.subtle;
  const resolvedBorderRadius = borderRadius ?? colors.tokens.radius.sheet;
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const lastGesture = useRef(SCREEN_HEIGHT);
  // Ensure initial snap is within bounds
  const safeInitialSnap = Math.min(Math.max(0, initialSnap), snapPoints.length - 1);
  const [currentSnapIndex, setCurrentSnapIndex] = useState(safeInitialSnap);



  useEffect(() => {
    if (isVisible) {
      showBottomSheet();
    } else {
      hideBottomSheet();
    }
  }, [isVisible]);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isVisible) {
        onClose();
        return true;
      }
      return false;
    });

    return () => backHandler.remove();
  }, [isVisible, onClose]);

  const showBottomSheet = () => {
    const targetPosition = snapPointsPixels[initialSnap];
    lastGesture.current = targetPosition;

    Animated.timing(translateY, {
      toValue: targetPosition,
      duration: animationDuration,
      useNativeDriver: true,
    }).start();
  };

  const hideBottomSheet = () => {
    Animated.timing(translateY, {
      toValue: SCREEN_HEIGHT,
      duration: animationDuration,
      useNativeDriver: true,
    }).start();
  };

  const snapToPoint = (index: number) => {
    const targetPosition = snapPointsPixels[index];

    Animated.spring(translateY, {
      toValue: targetPosition,
      useNativeDriver: true,
      tension: 100,
      friction: 8,
    }).start();

    lastGesture.current = targetPosition;
    setCurrentSnapIndex(index);
  };

  const findNearestSnapPoint = (position: number) => {
    let nearestIndex = 0;
    let minDistance = Math.abs(position - snapPointsPixels[0]);

    snapPointsPixels.forEach((point, index) => {
      const distance = Math.abs(position - point);
      if (distance < minDistance) {
        minDistance = distance;
        nearestIndex = index;
      }
    });

    return nearestIndex;
  };

  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: translateY } }],
    {
      useNativeDriver: true,
      listener: (event: any) => {
        const { translationY } = event.nativeEvent;
        const newPosition = lastGesture.current + translationY;

        // Constrain movement within bounds
        const minPosition = snapPointsPixels[snapPointsPixels.length - 1];
        const maxPosition = SCREEN_HEIGHT;

        if (newPosition >= minPosition && newPosition <= maxPosition) {
          translateY.setValue(newPosition);
        }
      },
    }
  );

  const onHandlerStateChange = (event: PanGestureHandlerStateChangeEvent) => {
    if (event.nativeEvent.state !== GestureState.ACTIVE) return;
    if (event.nativeEvent.oldState === GestureState.ACTIVE) {
      // Type assertion to access gesture properties
      const nativeEvent = event.nativeEvent as any;
      const translationY = nativeEvent.translationY || 0;
      const velocityY = nativeEvent.velocityY || 0;
      const currentPosition = lastGesture.current + translationY;

      // If swiped down fast, close the bottom sheet
      if (velocityY > 1000 && currentPosition > snapPointsPixels[0] * 1.2) {
        onClose();
        return;
      }

      // If swiped up/down fast, move to next/previous snap point
      if (Math.abs(velocityY) > 500) {
        let targetIndex = currentSnapIndex;

        if (velocityY > 0 && currentSnapIndex > 0) {
          // Swiping down
          targetIndex = currentSnapIndex - 1;
        } else if (velocityY < 0 && currentSnapIndex < snapPointsPixels.length - 1) {
          // Swiping up
          targetIndex = currentSnapIndex + 1;
        }

        snapToPoint(targetIndex);
      } else {
        // Slow movement - snap to nearest point
        const nearestIndex = findNearestSnapPoint(currentPosition);
        snapToPoint(nearestIndex);
      }
    }
  };

  const handleBackdropPress = (e: GestureResponderEvent) => {
    e.stopPropagation();
    if (enableBackdropClose) {
      onClose();
    }
  };

  // Ensure snap points are valid
  const validSnapPoints = React.useMemo(() => 
    snapPoints.length > 0 ? snapPoints : ['50%'],
    [snapPoints]
  );
  
  // Ensure snap points are properly calculated on prop changes
  const snapPointsPixels = React.useMemo(() => 
    validSnapPoints.map((point) => {
      if (typeof point === 'string' && point.includes('%')) {
        const percentage = parseInt(point, 10) / 100;
        return SCREEN_HEIGHT * (1 - percentage);
      }
      return SCREEN_HEIGHT - Number(point);
    }),
    [validSnapPoints]
  );

  if (!isVisible) {
    return null;
  }

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        {/* Backdrop */}
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: backdropColor }]}
          activeOpacity={1}
          onPress={handleBackdropPress}
          testID="bottom-sheet-backdrop"
        />

        {/* Bottom Sheet */}
        <PanGestureHandler
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
        >
          <Animated.View
            style={[
              styles.bottomSheet,
              {
                backgroundColor: resolvedBackgroundColor,
                borderTopLeftRadius: resolvedBorderRadius,
                borderTopRightRadius: resolvedBorderRadius,
                transform: [{ translateY }],
              },
            ]}
          >
            {/* Handle */}
            {showHandle && (
              <View style={styles.handleContainer}>
                <View style={[styles.handle, { backgroundColor: resolvedHandleColor }]} />
              </View>
            )}

            {/* Title */}
            {title && (
              <View
                style={[
                  styles.titleContainer,
                  { borderBottomColor: colors.tokens.border.subtle },
                ]}
              >
                <Text style={[styles.title, { color: colors.tokens.text.primary }]}>{title}</Text>
              </View>
            )}

            {/* Content */}
            <View style={styles.content}>{children}</View>
          </Animated.View>
        </PanGestureHandler>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  handle: {
    width: 40,
    height: 5,
    backgroundColor: '#cccccc',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 10,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  titleContainer: {
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  content: {
    flex: 1,
    paddingBottom: 20,
  },
  closeButton: {
    padding: 8,
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
  },
});

// Export the component with proper TypeScript types
export default ThemedBottomSheet;

// Hook for easier usage
export const useBottomSheet = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [snapIndex, setSnapIndex] = useState(0);

  const show = (initialSnap = 0) => {
    setSnapIndex(initialSnap);
    setIsVisible(true);
  };

  const hide = () => {
    setIsVisible(false);
  };

  const toggle = () => {
    setIsVisible(!isVisible);
  };

  return {
    isVisible,
    show,
    hide,
    toggle,
    snapIndex,
    setSnapIndex,
  };
};