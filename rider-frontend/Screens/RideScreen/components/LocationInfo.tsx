import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useAppTheme } from '@/hooks/useAppTheme';

interface LocationInfoProps {
  pickup: {
    address: string;
    coordinates?: [number, number];
  };
  destination: {
    address: string;
    coordinates?: [number, number];
  };
  onEditDestination?: () => void;
}

const LocationInfo: React.FC<LocationInfoProps> = ({
  pickup,
  destination,
  onEditDestination,
}) => {
  const { colors } = useAppTheme();
  const truncateAddress = (address: string, maxLength: number = 40) => {
    if (address.length <= maxLength) return address;
    return address.substring(0, maxLength) + '...';
  };

  return (
    <ThemedView
      style={[
        styles.container,
        {
          backgroundColor: colors.tokens.background.surface,
          borderColor: colors.tokens.border.subtle,
          borderRadius: colors.tokens.radius.card,
        },
      ]}
    >
      <ThemedView style={styles.locationsContainer}>
        {/* Pickup Location */}
        <ThemedView style={styles.locationRow}>
          <ThemedView style={styles.locationIconContainer}>
            <ThemedView
              style={[
                styles.locationDot,
                styles.pickupDot,
                {
                  backgroundColor: colors.tokens.map.pickup,
                  borderColor: colors.tokens.background.surface,
                },
              ]}
            />
          </ThemedView>
          <ThemedView style={styles.locationTextContainer}>
            <ThemedText style={styles.locationLabel} fontWeight="medium">Pickup</ThemedText>
            <ThemedText style={styles.locationAddress} fontWeight="regular" numberOfLines={2}>
              {pickup.address || 'Loading pickup location...'}
            </ThemedText>
          </ThemedView>
        </ThemedView>

        {/* Destination Location */}
        <ThemedView style={styles.locationRow}>
          <ThemedView style={styles.locationIconContainer}>
            <ThemedView
              style={[
                styles.locationDot,
                styles.destinationDot,
                {
                  backgroundColor: colors.tokens.map.destination,
                  borderColor: colors.tokens.background.surface,
                },
              ]}
            />
          </ThemedView>
          <ThemedView style={styles.locationTextContainer}>
            <ThemedText style={styles.locationLabel} fontWeight="medium">Drop-off</ThemedText>
            <ThemedText style={styles.locationAddress} fontWeight="regular" numberOfLines={2}>
              {destination.address || 'Loading destination...'}
            </ThemedText>
          </ThemedView>
          {onEditDestination && (
            <TouchableOpacity 
              style={[
                styles.editButton,
                { backgroundColor: colors.tokens.background.subtle },
              ]}
              onPress={onEditDestination}
              activeOpacity={0.7}
            >
              <Ionicons 
                name="pencil" 
                size={16} 
                color={colors.tokens.action.primary} 
              />
            </TouchableOpacity>
          )}
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.light.white,
    borderRadius: 12,
    padding: 16, // Moderate compression
    marginBottom: 14, // Moderate compression
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, // Fixed opacity
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
  },
  tripInfoHeader: {
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
  },
  tripInfoText: {
    fontSize: ResponsiveFontSizes.small,
    fontWeight: '600',
    color: Colors.light.tertiary,
  },
  locationsContainer: {
    paddingHorizontal: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationIconContainer: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 6,
  },
  locationDot: {
    width: 12, // Moderate size
    height: 12, // Moderate size
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.light.white,
  },
  pickupDot: {
    backgroundColor: Colors.light.tokens.map.pickup,
  },
  destinationDot: {
    backgroundColor: Colors.light.tokens.map.destination,
  },
  locationTextContainer: {
    flex: 1,
    marginLeft: 12,
    paddingVertical: 2,
  },
  locationLabel: {
    fontSize: ResponsiveFontSizes.regular,
    fontWeight: '500',
    color: Colors.light.secondary_gray,
    marginBottom: 2,
  },
  locationAddress: {
    fontSize: ResponsiveFontSizes.regular, // Moderate size
    color: Colors.light.text,
    lineHeight: 18, // Better readability
  },
  editButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: Colors.light.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});

export default LocationInfo; 