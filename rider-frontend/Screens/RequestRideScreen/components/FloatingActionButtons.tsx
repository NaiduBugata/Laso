import React from 'react';
import { View, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SW } from '@/utilities/fontScaling';
import { Logger } from '@/utilities/utilityFunctions';
import { useAppTheme } from '@/hooks/useAppTheme';

interface FloatingActionButtonsProps {
  bottomSheetAnimatedIndex: Animated.AnimatedAddition<number>;
  snapPoints: string[];
  onCenterToMap: () => void;
  onSafetyPress: () => void;
}

export const FloatingActionButtons: React.FC<FloatingActionButtonsProps> = ({
  bottomSheetAnimatedIndex,
  onCenterToMap,
  onSafetyPress,
}) => {
  const { colors } = useAppTheme();
  // Calculate dynamic position based on bottom sheet state
  const translateY = bottomSheetAnimatedIndex.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [-300, -500, -680], // Move up when bottom sheet opens
    extrapolate: 'clamp',
  });

  const handleGPSPress = () => {
    Logger.log('🎯 FloatingActionButtons: GPS button pressed');
    onCenterToMap();
  };

  const handleSafetyPress = () => {
    Logger.log('🛡️ FloatingActionButtons: Safety button pressed');
    onSafetyPress();
  };

  return (
    <Animated.View 
      style={[
        styles.container,
        { transform: [{ translateY }] }
      ]}
    >
      {/* GPS Center Button */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.tokens.action.primary },
        ]}
        onPress={handleGPSPress}
        activeOpacity={0.8}
        accessibilityLabel="Center map to current location"
        accessibilityHint="Tap to center the map on your pickup location"
        accessibilityRole="button"
      >
        <Ionicons 
          name="locate" 
          size={SW(20)} 
          color={colors.tokens.action.onPrimary} 
        />
      </TouchableOpacity>

      {/* Safety Button */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.tokens.semantic.warning.background },
        ]}
        onPress={handleSafetyPress}
        activeOpacity={0.8}
        accessibilityLabel="Safety center"
        accessibilityHint="Tap to access safety features and emergency contacts"
        accessibilityRole="button"
      >
        <Ionicons 
          name="shield-checkmark" 
          size={SW(20)} 
          color={colors.tokens.semantic.warning.foreground} 
        />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 20,
    bottom: 120, // Base position above bottom sheet
    zIndex: 999,
    alignItems: 'center',
  },
  actionButton: {
    width: SW(40),
    height: SW(40),
    borderRadius: SW(20),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
}); 