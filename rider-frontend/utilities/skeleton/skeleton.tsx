import React from 'react';
import { View, Animated, StyleSheet, ViewStyle } from 'react-native';

// Define strict types for shapes
type SkeletonShape = 'circle' | 'rectangle' | 'square' | 'pentagon';

// Define color constants
const COLORS = {
  BASE: '#E0E0E0',    // Gray 300
  SHIMMER: '#F5F5F5', // Gray 100
} as const;

// Interface for component props
interface SkeletonLoaderProps {
  type: SkeletonShape;
  width?: number;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

// Type guard for shape validation
const isValidShape = (shape: string): shape is SkeletonShape => {
  return ['circle', 'rectangle', 'square', 'pentagon'].includes(shape);
};

// Specific props for each shape type
interface CircleProps extends Omit<SkeletonLoaderProps, 'type' | 'height'> {
  width: number;
}

interface RectangleProps extends Omit<SkeletonLoaderProps, 'type'> {
  width: number;
  height: number;
}

interface SquareProps extends Omit<SkeletonLoaderProps, 'type' | 'height'> {
  width: number;
}

interface PentagonProps extends Omit<SkeletonLoaderProps, 'type'> {
  width: number;
  height: number;
}

const ANIMATION_DURATION = 1500;

const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  type,
  width = 100,
  height = 100,
  borderRadius = 0,
  style,
}) => {
  // Validate shape type at runtime
  if (!isValidShape(type)) {
    throw new Error(`Invalid skeleton type: ${type}`);
  }

  const animatedValue = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: ANIMATION_DURATION,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: ANIMATION_DURATION,
          useNativeDriver: true,
        }),
      ])
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [animatedValue]);

  const translateX = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });

  const getDimensions = (): ViewStyle => {
    const baseStyle: ViewStyle = {
      width,
      height,
      backgroundColor: COLORS.BASE,
      overflow: 'hidden',
    };

    switch (type) {
      case 'circle':
        return {
          ...baseStyle,
          borderRadius: width / 2,
          height: width,
        };
      case 'square':
        return {
          ...baseStyle,
          height: width,
          borderRadius,
        };
      case 'pentagon':
        return {
          ...baseStyle,
          borderRadius: borderRadius || 15,
          transform: [{ rotate: '54deg' }],
        };
      case 'rectangle':
        return {
          ...baseStyle,
          borderRadius,
        };
    }
  };

  return (
    <View style={[getDimensions(), style]}>
      <Animated.View
        style={[
          styles.shimmer,
          {
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  shimmer: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.SHIMMER,
    opacity: 0.5,
  },
});

// Type-safe pre-built components
export const SkeletonCircle: React.FC<CircleProps> = (props) => (
  <SkeletonLoader type="circle" {...props} />
);

export const SkeletonRectangle: React.FC<RectangleProps> = (props) => (
  <SkeletonLoader type="rectangle" {...props} />
);

export const SkeletonSquare: React.FC<SquareProps> = (props) => (
  <SkeletonLoader type="square" {...props} />
);

export const SkeletonPentagon: React.FC<PentagonProps> = (props) => (
  <SkeletonLoader type="pentagon" {...props} />
);

export default SkeletonLoader;