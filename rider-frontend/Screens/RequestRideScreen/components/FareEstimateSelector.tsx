import React from 'react';
import { ActivityIndicator, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { Colors } from '@/constants/Colors';
import { FareEstimate, CouponDiscount } from '@/types/requestRide';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { getVehicleCategoryAsset } from '@/assets/vehicleCategoryAssets';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatZoneMoney } from '@/utils/money';
import { Ionicons } from '@expo/vector-icons';

interface FareEstimateSelectorProps {
  fareEstimates: FareEstimate[];
  selectedSegmentId: string | null;
  onSegmentSelect: (segmentId: string) => void;
  couponDiscount?: CouponDiscount | null;
  isLoading?: boolean;
  error?: string | null;
}

export const FareEstimateSelector: React.FC<FareEstimateSelectorProps> = ({
  fareEstimates,
  selectedSegmentId,
  onSegmentSelect,
  couponDiscount,
  isLoading = false,
  error,
}) => {
  const { colors } = useAppTheme();
  if (fareEstimates.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <ThemedView style={styles.emptyContainer}>
          {isLoading ? (
            <ActivityIndicator color={colors.tokens.action.primary} />
          ) : (
            <ThemedText
              style={[styles.emptyText, { color: colors.tokens.text.secondary }]}
              fontWeight="medium"
              allowFontScaling={false}
            >
              {error || "No local vehicles support this ride category."}
            </ThemedText>
          )}
        </ThemedView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {fareEstimates.map((estimate, index) => {
          const shouldHighlight = selectedSegmentId
            ? selectedSegmentId === estimate.segment_id
            : index === 0;
          
          // Check if this estimate has a coupon discount applied
          const hasDiscount = couponDiscount && couponDiscount.isValid && 
            couponDiscount.originalFare === estimate.estimated_total_fare && 
            shouldHighlight;
          
          const displayFare = hasDiscount ? couponDiscount.discountedFare : estimate.estimated_total_fare;
          const originalFare = estimate.estimated_total_fare;
          
          return (
            <TouchableOpacity
              key={estimate.segment_id}
              style={[
                styles.estimateCard,
                {
                  backgroundColor: shouldHighlight
                    ? colors.tokens.selection.background
                    : colors.tokens.background.surface,
                  borderColor: shouldHighlight
                    ? colors.tokens.selection.foreground
                    : colors.tokens.border.subtle,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={() => onSegmentSelect(estimate.segment_id)}
              activeOpacity={0.7}
            >
              {/* Column 1: Vehicle Image */}
              <ThemedView style={styles.imageColumn}>
                <Image 
                  source={getVehicleCategoryAsset(estimate.segment_id, estimate.name)}
                  style={styles.vehicleImage}
                  resizeMode="contain"
                />
              </ThemedView>
              
              {/* Column 2: Vehicle Details */}
              <ThemedView style={styles.detailsColumn}>
                <ThemedText 
                  style={[
                    styles.vehicleName,
                    shouldHighlight && styles.selectedText,
                    {
                      color: shouldHighlight
                        ? colors.tokens.selection.foreground
                        : colors.tokens.text.primary,
                    },
                  ]}
                  fontWeight="semibold" 
                  allowFontScaling={false}
                >
                  {estimate.taxiname}
                </ThemedText>
                <ThemedText 
                  style={styles.distanceAndDuration} 
                  fontWeight="medium" 
                  allowFontScaling={false}
                >
                  Drop-off · {estimate.distance} • {estimate.duration}
                </ThemedText>
                {shouldHighlight && (
                  <ThemedView style={styles.selectedLabel}>
                    <Ionicons name="checkmark" size={12} color={colors.tokens.selection.foreground} />
                    <ThemedText
                      style={[styles.selectedLabelText, { color: colors.tokens.selection.foreground }]}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      Selected
                    </ThemedText>
                  </ThemedView>
                )}
                {estimate.airport_charges>0 && (
                  <ThemedText style={styles.nightRate} fontWeight="medium" allowFontScaling={false}>Airport charges included</ThemedText>
                )}
              </ThemedView>
              
              {/* Column 3: Fare */}
              <ThemedView style={styles.fareColumn}>
                {hasDiscount ? (
                  <ThemedView style={styles.discountedFareContainer}>
                    <ThemedText 
                      style={[
                        styles.originalFare,
                        shouldHighlight && styles.selectedText,
                        { color: colors.tokens.text.secondary },
                      ]}
                      fontWeight="medium" 
                      allowFontScaling={false}
                    >
                      {formatZoneMoney(originalFare, (estimate as any).currencyCode || "BTN")}
                    </ThemedText>
                    <ThemedText 
                      style={[
                        styles.discountedFare,
                        shouldHighlight && styles.selectedText,
                        {
                          color: colors.tokens.semantic.success.foreground,
                        },
                      ]}
                      fontWeight="bold" 
                      allowFontScaling={false}
                    >
                      {formatZoneMoney(displayFare, (estimate as any).currencyCode || "BTN")}
                    </ThemedText>
                  </ThemedView>
                ) : (
                  <ThemedText 
                    style={[
                      styles.fareAmount,
                      shouldHighlight && styles.selectedText,
                      {
                        color: shouldHighlight
                          ? colors.tokens.selection.foreground
                          : colors.tokens.text.primary,
                      },
                    ]}
                    fontWeight="bold" 
                    allowFontScaling={false}
                  >
                    {formatZoneMoney(displayFare, (estimate as any).currencyCode || "BTN")}
                  </ThemedText>
                )}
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
    marginBottom: ResponsiveSpacing.medium,
  },
  scrollContainer: {
    paddingHorizontal: 0,
    paddingBottom: ResponsiveSpacing.large,
  },
  estimateCard: {
    backgroundColor: Colors.light.white,
    borderRadius: normalizeWidth(12),
    padding: ResponsiveSpacing.small,
    paddingHorizontal: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    borderWidth: 1,
    marginHorizontal: ResponsiveSpacing.small,
  },
  imageColumn: {
    width: normalizeWidth(46),
    alignItems: 'center',
  },
  vehicleImage: {
    width: normalizeWidth(38),
    height: normalizeWidth(38),
  },
  detailsColumn: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.small,
  },
  vehicleName: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    marginBottom: Math.round(ResponsiveSpacing.tiny / 2),
  },
  selectedLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  selectedLabelText: {
    fontSize: ResponsiveFontSizes.tiny,
    marginLeft: 2,
  },
  distanceAndDuration: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    // marginTop: Math.round(ResponsiveSpacing.tiny / 2),
  },
  fareColumn: {
    alignItems: 'flex-end',
    minWidth: normalizeWidth(80),
  },
  fareAmount: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
  },
  discountedFareContainer: {
    alignItems: 'flex-end',
  },
  originalFare: {
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontWeight
    color: Colors.light.secondary_gray,
    textDecorationLine: 'line-through',
    marginBottom: Math.round(ResponsiveSpacing.tiny / 4),
  },
  discountedFare: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
  },
  nightRate: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    // marginTop: Math.round(ResponsiveSpacing.tiny / 4),
    // ThemedText will handle fontWeight
  },
  selectedText: {
    color: Colors.light.primary,
  },

  emptyContainer: {
    backgroundColor: Colors.light.white,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
    marginHorizontal: ResponsiveSpacing.medium,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    textAlign: 'center',
  },
}); 