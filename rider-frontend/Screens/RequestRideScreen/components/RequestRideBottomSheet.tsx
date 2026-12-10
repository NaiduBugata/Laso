import { Colors } from '@/constants/Colors';
import { FareEstimate, RequestRideData, RideType, CouponDiscount } from '@/types/requestRide';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { ThemedView } from '@/components/ThemedView';
import React from 'react';
import { StyleSheet } from 'react-native';
import { FareEstimateSelector } from './FareEstimateSelector';
import { RideTypeSelector } from './RideTypeSelector';

interface RequestRideBottomSheetProps {
  requestRideData: RequestRideData;
  rideTypes: RideType[];
  fareEstimates: FareEstimate[];
  selectedRideCategory: number;
  selectedSegmentId: string | null;
  nearbyDrivers: any[];
  isDriversLoading: boolean;
  driversError: string | null;
  couponDiscount?: CouponDiscount | null;
  onRideTypeSelect: (rideTypeId: number) => void;
  onSegmentSelect: (segmentId: string) => void;
  onRefreshDrivers: () => void;
  onRequestRide: () => void;
}

export const RequestRideBottomSheet: React.FC<RequestRideBottomSheetProps> = ({
  requestRideData,
  rideTypes,
  fareEstimates,
  selectedRideCategory,
  selectedSegmentId,
  nearbyDrivers,
  isDriversLoading,
  driversError,
  couponDiscount,
  onRideTypeSelect,
  onSegmentSelect,
  onRefreshDrivers,
  onRequestRide,
}) => {

  return (
    <ThemedView style={styles.container}>
      {/* Ride Types Selection */}
      <RideTypeSelector
        rideTypes={rideTypes}
        selectedRideCategory={selectedRideCategory}
        onRideTypeSelect={onRideTypeSelect}
      />

      {/* Fare Estimates Selection */}
      <FareEstimateSelector
        fareEstimates={fareEstimates}
        selectedSegmentId={selectedSegmentId}
        onSegmentSelect={onSegmentSelect}
        couponDiscount={couponDiscount}
        isLoading={isDriversLoading}
        error={driversError}
      />
      
      {/* Bottom spacer to ensure scrolling works properly */}
      <ThemedView style={styles.bottomSpacer} />
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  bottomSpacer: {
    height: 100, // Extra space for scrolling past the sticky elements
    width: '100%',
  },
  promoSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
  },
  promoButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.light.gray,
  },
  promoButtonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promoButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    fontWeight: '500',
  },
  promoButtonTextSelected: {
    color: Colors.light.tokens.semantic.success.foreground,
    fontWeight: '600',
  },
}); 