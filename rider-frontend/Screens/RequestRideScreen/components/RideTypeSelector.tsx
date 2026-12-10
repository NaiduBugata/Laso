import React from 'react';
import { StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { RideType } from '@/types/requestRide';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useAppTheme } from '@/hooks/useAppTheme';

interface RideTypeSelectorProps {
  rideTypes: RideType[];
  selectedRideCategory: number;
  onRideTypeSelect: (rideTypeId: number) => void;
}

export const RideTypeSelector: React.FC<RideTypeSelectorProps> = ({
  rideTypes,
  selectedRideCategory,
  onRideTypeSelect
}) => {
  const { colors } = useAppTheme();
  const safeRideTypes = Array.isArray(rideTypes)
    ? rideTypes
    : Array.isArray((rideTypes as any)?.data)
      ? (rideTypes as any).data
      : [];
  return (
    <ThemedView style={styles.container}>
      <ThemedText
        style={[styles.title, { color: colors.tokens.text.primary }]}
        fontWeight="semibold"
        allowFontScaling={false}
      >
        Choose Your Ride
      </ThemedText>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {safeRideTypes.map((rideType) => {
          const isSelected = selectedRideCategory === rideType.id;
          return (
            <TouchableOpacity
              key={rideType.id}
              style={[
                styles.rideTypeCard,
                {
                  backgroundColor: isSelected
                    ? colors.tokens.selection.background
                    : colors.tokens.background.surface,
                  borderColor: isSelected
                    ? colors.tokens.selection.foreground
                    : colors.tokens.border.subtle,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={() => onRideTypeSelect(rideType.id)}
              activeOpacity={0.7}
            >
              <ThemedView style={styles.cardContent}>
                <Ionicons
                  name={String(rideType.name).toLowerCase().includes("pool") ? "people-outline" : "checkmark"}
                  size={16}
                  color={isSelected ? colors.tokens.selection.foreground : colors.tokens.text.secondary}
                />
                <ThemedText
                  style={[
                    styles.rideTypeName,
                    isSelected && styles.selectedText,
                    {
                      color: isSelected
                        ? colors.tokens.selection.foreground
                        : colors.tokens.text.primary,
                    },
                  ]}
                  fontWeight="semibold"
                  allowFontScaling={false}
                >
                  {rideType.name}
                </ThemedText>
              </ThemedView>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: ResponsiveSpacing.small,
    alignItems: 'center',
  },
  title: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    textAlign: 'center',
  },
  scrollContainer: {
    paddingHorizontal: ResponsiveSpacing.tiny,
    paddingVertical: ResponsiveSpacing.small,
  },
  rideTypeCard: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ResponsiveSpacing.medium,
    marginRight: ResponsiveSpacing.small,
    borderWidth: 1,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ResponsiveSpacing.tiny,
  },
  rideTypeName: {
    fontSize: ResponsiveFontSizes.regular,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    flex: 1,
  },
  selectedText: {
    color: Colors.light.primary,
    // ThemedText will handle fontWeight
  },
}); 