import React from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../../constants/Colors';
import { ThemedText } from '../../../components/ThemedText';
import { ThemedView } from '../../../components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '../../../utils/scalingUtils';
import { FareEstimate, CouponDiscount } from '../../../types/requestRide';
import { getVehicleCategoryAsset } from '@/assets/vehicleCategoryAssets';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatZoneMoney } from '@/utils/money';

interface RideConfirmationBottomSheetProps {
  bottomSheetRef: React.RefObject<BottomSheetModal | null>;
  sourceAddress: string;
  destinationAddress: string;
  selectedSegment: FareEstimate | null;
  rideTypeName: string;
  paymentType: "cash" | "card" | "wallet";
  selectedPromo: string | null;
  couponDiscount?: CouponDiscount | null;
  isLoading: boolean;
  onConfirmRide: () => void;
  onClose: () => void;
}

const RideConfirmationBottomSheet: React.FC<RideConfirmationBottomSheetProps> = ({
  bottomSheetRef,
  sourceAddress,
  destinationAddress,
  selectedSegment,
  rideTypeName,
  paymentType,
  selectedPromo,
  couponDiscount,
  isLoading,
  onConfirmRide,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  // Calculate snap points dynamically based on safe area
  const snapPoints = React.useMemo(() => {
    const baseHeight = 75;
    const safeAreaAdjustment = insets.bottom > 0 ? 5 : 0; // Add extra height if there's a bottom safe area
    return [`${baseHeight + safeAreaAdjustment}%`];
  }, [insets.bottom]);
  return (
    <BottomSheetModal
      ref={bottomSheetRef}
      snapPoints={snapPoints}
      enablePanDownToClose
      onDismiss={onClose}
      backgroundStyle={[
        styles.bottomSheetBackground,
        {
          backgroundColor: colors.tokens.background.surface,
          borderTopLeftRadius: colors.tokens.radius.sheet,
          borderTopRightRadius: colors.tokens.radius.sheet,
        },
      ]}
      handleIndicatorStyle={[
        styles.handleIndicator,
        { backgroundColor: colors.tokens.border.subtle },
      ]}
    >
      <BottomSheetView
        style={[
          styles.container,
          {
            paddingBottom: insets.bottom,
            backgroundColor: colors.tokens.background.surface,
          },
        ]}
      >
        {/* Header */}
        <ThemedView style={styles.header}>
          <ThemedText style={styles.headerTitle} fontWeight="semibold" allowFontScaling={false}>Confirm Your Ride</ThemedText>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={colors.tokens.text.primary} />
          </TouchableOpacity>
        </ThemedView>

        {/* Location Details */}
        <ThemedView style={styles.locationContainer}>
          <ThemedView style={styles.locationRow}>
            <ThemedView style={styles.locationIcon}>
              <ThemedView
                style={[
                  styles.pickupDot,
                  { backgroundColor: colors.tokens.map.pickup },
                ]}
              />
            </ThemedView>
            <ThemedView style={styles.locationText}>
              <ThemedText
                style={[
                  styles.locationLabel,
                  { color: colors.tokens.text.secondary },
                ]}
                fontWeight="medium"
                allowFontScaling={false}
              >
                Pickup
              </ThemedText>
              <ThemedText style={styles.locationAddress} fontWeight="regular" allowFontScaling={false} numberOfLines={2}>
                {sourceAddress}
              </ThemedText>
            </ThemedView>
          </ThemedView>

          <ThemedView style={styles.locationConnector} />

          <ThemedView style={styles.locationRow}>
            <ThemedView style={styles.locationIcon}>
              <ThemedView
                style={[
                  styles.dropDot,
                  { backgroundColor: colors.tokens.map.destination },
                ]}
              />
            </ThemedView>
            <ThemedView style={styles.locationText}>
              <ThemedText
                style={[
                  styles.locationLabel,
                  { color: colors.tokens.text.secondary },
                ]}
                fontWeight="medium"
                allowFontScaling={false}
              >
                Drop
              </ThemedText>
              <ThemedText style={styles.locationAddress} fontWeight="regular" allowFontScaling={false} numberOfLines={2}>
                {destinationAddress}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>

        {/* Segment Details Card */}
        {selectedSegment && (
          <ThemedView
            style={[
              styles.segmentContainer,
              { backgroundColor: colors.tokens.background.subtle },
            ]}
          >
            {/* Vehicle Image at Top */}
            <ThemedView style={styles.segmentImageContainer}>
              <Image
                source={getVehicleCategoryAsset(selectedSegment.segment_id, selectedSegment.name)}
                style={[
                  styles.segmentImage,
                  { backgroundColor: colors.tokens.background.subtle },
                ]}
                resizeMode="contain"
              />
            </ThemedView>
            
            {/* Details Below Image */}
            <ThemedView style={styles.segmentDetailsContainer}>
              <ThemedView style={styles.segmentInfo}>
                <ThemedText
                  style={[
                    styles.segmentName,
                    { color: colors.tokens.text.primary },
                  ]}
                  fontWeight="semibold"
                  allowFontScaling={false}
                >
                  {selectedSegment.name}
                </ThemedText>
                <ThemedText
                  style={[
                    styles.rideType,
                    { color: colors.tokens.text.secondary },
                  ]}
                  fontWeight="medium"
                  allowFontScaling={false}
                >
                  {rideTypeName}
                </ThemedText>
                <ThemedView style={styles.segmentDetails}>
                  <ThemedText
                    style={[
                      styles.segmentDetailText,
                      { color: colors.tokens.text.secondary },
                    ]}
                    fontWeight="regular"
                    allowFontScaling={false}
                  >
                    {selectedSegment.distance} • {selectedSegment.duration}
                  </ThemedText>
                </ThemedView>
              </ThemedView>
              <ThemedView style={styles.fareContainer}>
                {couponDiscount?.isValid && couponDiscount.discountedFare !== undefined ? (
                  <>
                    <ThemedText
                      style={[
                        styles.originalFareStrikethrough,
                        { color: colors.tokens.text.secondary },
                      ]}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      {formatZoneMoney(selectedSegment.estimated_total_fare, (selectedSegment as any).currencyCode || "BTN")}
                    </ThemedText>
                    <ThemedText
                      style={[
                        styles.discountedFareAmount,
                        {
                          color: colors.tokens.semantic.success.foreground,
                        },
                      ]}
                      fontWeight="bold"
                      allowFontScaling={false}
                    >
                      {formatZoneMoney(Number(couponDiscount.discountedFare.toFixed(0)), (selectedSegment as any).currencyCode || "BTN")}
                    </ThemedText>
                  </>
                ) : (
                  <ThemedText
                    style={[
                      styles.fareAmount,
                      { color: colors.tokens.text.primary },
                    ]}
                    fontWeight="bold"
                    allowFontScaling={false}
                  >
                    {formatZoneMoney(selectedSegment.estimated_total_fare, (selectedSegment as any).currencyCode || "BTN")}
                  </ThemedText>
                )}
                <ThemedText
                  style={[
                    styles.fareLabel,
                    { color: colors.tokens.text.secondary },
                  ]}
                  fontWeight="medium"
                  allowFontScaling={false}
                >
                  Total Fare
                </ThemedText>
                {selectedSegment.airport_charges>0 && (
                  <ThemedText
                    style={[
                      styles.nightRate,
                      { color: colors.tokens.text.secondary },
                    ]}
                    fontWeight="medium"
                    allowFontScaling={false}
                  >
                    Airport charges included
                  </ThemedText>
                )
                }
              </ThemedView>
            </ThemedView>
          </ThemedView>
        )}

        {/* Payment Method Card */}
        <ThemedView style={styles.paymentContainer}>
          <ThemedView style={styles.paymentRow}>
            <TouchableOpacity style={styles.paymentMethod}>
              <Ionicons
                name={paymentType === "cash" ? "cash-outline" : paymentType === "card" ? "card-outline" : "wallet-outline"}
                size={20}
                color={colors.tokens.action.primary}
              />
              <ThemedText
                style={[
                  styles.paymentText,
                  { color: colors.tokens.text.primary },
                ]}
                fontWeight="medium"
                allowFontScaling={false}
              >
                {paymentType === "cash" ? "Cash" : paymentType === "card" ? "Card" : "Wallet"}
              </ThemedText>
            </TouchableOpacity>
            
            <ThemedView style={styles.promoCode}>
              <Ionicons 
                name="pricetag-outline" 
                size={20} 
                color={selectedPromo ? colors.tokens.action.primary : colors.tokens.text.secondary}
              />
              <ThemedText style={[
                styles.promoText,
                { color: selectedPromo ? colors.tokens.action.primary : colors.tokens.text.secondary }
              ]} fontWeight="medium" allowFontScaling={false}>
                {selectedPromo || 'No Promo Applied'}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>

        {/* Book Ride Button */}
        <ThemedView style={[
          styles.buttonContainer,
          { paddingBottom: Math.max(30, insets.bottom + 20) }
        ]}>
          <TouchableOpacity
            style={[
              styles.bookRideButton,
              isLoading && styles.bookRideButtonDisabled,
              {
                backgroundColor: isLoading
                  ? colors.tokens.disabled.background
                  : colors.tokens.action.primary,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            onPress={onConfirmRide}
            disabled={isLoading}
          >
            {isLoading ? (
              <ThemedView style={styles.loadingContainer}>
                <ActivityIndicator size="small" color={colors.tokens.disabled.foreground} />
                <ThemedText
                  style={[
                    styles.bookRideButtonText,
                    { color: colors.tokens.disabled.foreground },
                  ]}
                  fontWeight="semibold"
                  allowFontScaling={false}
                >
                  Booking Ride...
                </ThemedText>
              </ThemedView>
            ) : (
              <ThemedText
                style={[
                  styles.bookRideButtonText,
                  { color: colors.tokens.action.onPrimary },
                ]}
                fontWeight="semibold"
                allowFontScaling={false}
              >
                Book Ride
              </ThemedText>
            )}
          </TouchableOpacity>
        </ThemedView>
      </BottomSheetView>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  bottomSheetBackground: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: ResponsiveSpacing.large,
    borderTopRightRadius: ResponsiveSpacing.large,
  },
  handleIndicator: {
    backgroundColor: Colors.light.gray,
    width: normalizeWidth(40),
    height: normalizeHeight(4),
  },
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingTop: ResponsiveSpacing.small,
    paddingBottom: 0, // Bottom padding will be handled dynamically
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: ResponsiveSpacing.large,
  },
  headerTitle: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  closeButton: {
    padding: ResponsiveSpacing.tiny,
  },
  locationContainer: {
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.large,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationIcon: {
    width: ResponsiveSpacing.large,
    alignItems: 'center',
    paddingTop: ResponsiveSpacing.tiny / 4,
  },
  pickupDot: {
    width: ResponsiveSpacing.small,
    height: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.small / 2,
    backgroundColor: Colors.light.primary,
  },
  dropDot: {
    width: ResponsiveSpacing.small,
    height: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.tiny / 4,
    backgroundColor: Colors.light.tokens.map.destination,
  },
  locationConnector: {
    width: normalizeWidth(2),
    height: ResponsiveSpacing.large,
    backgroundColor: Colors.light.gray,
    marginLeft: ResponsiveSpacing.small - ResponsiveSpacing.tiny / 4,
    marginVertical: ResponsiveSpacing.tiny,
  },
  locationText: {
    flex: 1,
    marginLeft: ResponsiveSpacing.small,
  },
  locationLabel: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.secondary_gray,
    marginBottom: ResponsiveSpacing.tiny / 4,
    // ThemedText will handle fontWeight
    textTransform: 'uppercase',
  },
  locationAddress: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.text,
    lineHeight: Math.round(ResponsiveFontSizes.small * 1.4),
  },
  segmentContainer: {
    backgroundColor: Colors.light.gray,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.small,
    marginBottom: ResponsiveSpacing.large,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.tokens.border.subtle,
  },
  segmentImageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ResponsiveSpacing.medium,
  },
  segmentImage: {
    width: normalizeWidth(56),
    height: normalizeHeight(56),
    borderRadius: normalizeWidth(12),
  },
  segmentDetailsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentInfo: {
    flex: 1,
  },
  segmentName: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginBottom: ResponsiveSpacing.tiny / 4,
  },
  rideType: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    marginBottom: ResponsiveSpacing.tiny / 2,
  },
  segmentDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentDetailText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
  },
  fareContainer: {
    alignItems: 'flex-end',
  },
  fareAmount: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  originalFareStrikethrough: {
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontWeight
    color: Colors.light.tertiary,
    textDecorationLine: 'line-through',
    marginBottom: ResponsiveSpacing.tiny / 4,
  },
  discountedFareAmount: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.tokens.semantic.success.foreground,
  },
  fareLabel: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    marginTop: ResponsiveSpacing.tiny / 4,
  },
  nightRate: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
  },
  buttonContainer: {
    marginTop: 'auto',
    paddingHorizontal: 0,
    width: '100%',
  },
  bookRideButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookRideButtonDisabled: {
    opacity: 0.7,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bookRideButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.white,
    marginLeft: ResponsiveSpacing.tiny,
  },
  paymentContainer: {
    backgroundColor: Colors.light.white,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.large,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: normalizeHeight(2) },
    shadowOpacity: 0.1,
    shadowRadius: ResponsiveSpacing.tiny,
    elevation: 4,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  paymentMethod: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: ResponsiveSpacing.small,
  },
  paymentText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginLeft: ResponsiveSpacing.tiny,
  },
  promoCode: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: ResponsiveSpacing.small,
  },
  promoText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.secondary_gray,
    marginLeft: ResponsiveSpacing.tiny,
  },
});

export default RideConfirmationBottomSheet; 