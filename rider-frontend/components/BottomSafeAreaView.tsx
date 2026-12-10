import React from 'react';
import { View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface BottomSafeAreaViewProps {
  children?: React.ReactNode;
  style?: ViewStyle;
  additionalPadding?: number;
  minPadding?: number;
}

/**
 * A view component that automatically adds bottom padding based on device safe area.
 * This ensures content doesn't go behind system navigation bars.
 */
export const BottomSafeAreaView: React.FC<BottomSafeAreaViewProps> = ({
  children,
  style,
  additionalPadding = 10,
  minPadding = 20,
}) => {
  const insets = useSafeAreaInsets();
  
  const bottomPadding = Math.max(minPadding, insets.bottom + additionalPadding);
  
  return (
    <View style={[style, { paddingBottom: bottomPadding }]}>
      {children}
    </View>
  );
};

export default BottomSafeAreaView; 