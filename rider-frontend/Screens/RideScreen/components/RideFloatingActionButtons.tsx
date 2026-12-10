import React from 'react';
import { View, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SW } from '@/utilities/fontScaling';
import { RIDE_STATUS_CODES } from '@/utilities/utilityFunctions';
import { useAppTheme } from '@/hooks/useAppTheme';

interface RideFloatingActionButtonsProps {
  bottomSheetAnimatedIndex: Animated.AnimatedAddition<number>;
  snapPoints: string[];
  onCenterToDriver: () => void;
  onFitAllMarkers: () => void;
  onSafetyPress: () => void;
  rideStatus?: number; // Add ride status to adjust behavior
}

export const RideFloatingActionButtons: React.FC<RideFloatingActionButtonsProps> = ({
  bottomSheetAnimatedIndex,
  snapPoints,
  onCenterToDriver,
  onFitAllMarkers,
  onSafetyPress,
  rideStatus,
}) => {
  const { colors } = useAppTheme();
  // Calculate dynamic position based on bottom sheet state and ride status
  const translateY = bottomSheetAnimatedIndex.interpolate({
    inputRange: [0, 1],
    outputRange: rideStatus === RIDE_STATUS_CODES.ONGOING 
      ? [-220, -350] // Less movement for ONGOING (smaller bottom sheet)
      : [-220, -520], // More movement for ACCEPTED (larger bottom sheet)
    extrapolate: 'clamp',
  });

  return (
    <Animated.View 
      style={[
        styles.container,
        { transform: [{ translateY }] }
      ]}
    >
      {/* Center to Driver Button */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.tokens.action.primary },
        ]}
        onPress={onCenterToDriver}
        activeOpacity={0.8}
      >
        <Ionicons 
          name="car-sport" 
          size={SW(18)} 
          color={colors.tokens.action.onPrimary} 
        />
      </TouchableOpacity>

      {/* Fit All Markers Button */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.tokens.action.primary },
        ]}
        onPress={onFitAllMarkers}
        activeOpacity={0.8}
      >
        <Ionicons 
          name="locate" 
          size={SW(18)} 
          color={colors.tokens.action.onPrimary} 
        />
      </TouchableOpacity>

      {/* Safety Button */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.tokens.semantic.warning.background },
        ]}
        onPress={onSafetyPress}
        activeOpacity={0.8}
      >
        <Ionicons 
          name="shield-checkmark" 
          size={SW(18)} 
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