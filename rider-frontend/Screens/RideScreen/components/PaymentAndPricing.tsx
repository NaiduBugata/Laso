import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useAppTheme } from '@/hooks/useAppTheme';

interface PaymentAndPricingProps {
  paymentMethod: string;
  totalAmount: number;
  currency: string;
  onCancel: () => void;
  promoCode?: string | null; // Optional promo code from activeRide
  showCancelButton?: boolean; // Optional flag to show/hide cancel button
}

const PaymentAndPricing: React.FC<PaymentAndPricingProps> = ({
  paymentMethod,
  totalAmount,
  currency,
  onCancel,
  promoCode,
  showCancelButton = true
}) => {
  const { colors } = useAppTheme();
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
      {/* First Row - Payment Method and Total */}
      <ThemedView style={styles.topRow}>
        <ThemedView style={styles.paymentMethodContainer}>
          <Ionicons 
            name={paymentMethod === 'Cash' ? 'cash' : 'card'} 
            size={20} 
            color={colors.tokens.action.primary} 
          />
          <ThemedText style={styles.paymentMethod} fontWeight="medium">{paymentMethod}</ThemedText>
        </ThemedView>
        <ThemedText style={styles.totalAmount} fontWeight="bold">
          {currency} {totalAmount.toFixed(2)}
        </ThemedText>
      </ThemedView>

      {/* Second Row - Promo Code (if exists) and Cancel Button (if allowed) */}
      <ThemedView style={[styles.bottomRow, !showCancelButton && styles.bottomRowSingle]}>
        {promoCode ? (
          // Show existing promo code (read-only)
          <ThemedView
            style={[
              styles.promoAppliedContainer,
              !showCancelButton && styles.promoFullWidth,
              {
                backgroundColor: colors.tokens.semantic.success.background,
                borderColor: colors.tokens.semantic.success.foreground,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
          >
            <Ionicons name="pricetag" size={16} color={colors.tokens.semantic.success.foreground} />
            <ThemedText
              style={[
                styles.promoAppliedText,
                { color: colors.tokens.semantic.success.foreground },
              ]}
              fontWeight="semibold"
            >
              {promoCode}
            </ThemedText>
            <Ionicons name="checkmark-circle" size={16} color={colors.tokens.semantic.success.foreground} />
          </ThemedView>
        ) : (
          // Show "No Promo Applied" (read-only)
          <ThemedView style={[styles.noPromoContainer, !showCancelButton && styles.promoFullWidth]}>
            <Ionicons name="pricetag-outline" size={16} color={colors.tokens.text.secondary} />
            <ThemedText style={styles.noPromoText} fontWeight="regular">No promo applied</ThemedText>
          </ThemedView>
        )}
        
        {showCancelButton && (
          <TouchableOpacity 
            style={[
              styles.cancelButton,
              {
                backgroundColor: colors.tokens.semantic.error.background,
                borderRadius: colors.tokens.radius.control,
              },
            ]} 
            onPress={onCancel}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ThemedText
              style={[
                styles.cancelButtonText,
                { color: colors.tokens.semantic.error.foreground },
              ]}
              fontWeight="semibold"
            >
              Cancel Ride
            </ThemedText>
          </TouchableOpacity>
        )}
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
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  paymentMethodContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  paymentMethod: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '500',
    color: Colors.light.text,
    marginLeft: 8,
  },
  totalAmount: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: '700',
    color: Colors.light.text,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  bottomRowSingle: {
    justifyContent: 'center',
  },
  promoAppliedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.light.tokens.semantic.success.foreground,
  },
  promoAppliedText: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.tokens.semantic.success.foreground,
    fontWeight: '600',
    marginLeft: 6,
    marginRight: 6,
    flex: 1,
  },
  noPromoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.light.gray,
  },
  noPromoText: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.secondary_gray,
    marginLeft: 6,
    flex: 1,
  },
  promoFullWidth: {
    marginRight: 0, // Remove right margin when no cancel button
  },
  cancelButton: {
    backgroundColor: Colors.light.tokens.semantic.error.background,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1, // Fixed opacity
    shadowRadius: 2,
    elevation: 2,
  },
  cancelButtonText: {
    color: Colors.light.tokens.semantic.error.foreground,
    fontSize: ResponsiveFontSizes.regular,
    fontWeight: '600',
  },
});

export default PaymentAndPricing; 