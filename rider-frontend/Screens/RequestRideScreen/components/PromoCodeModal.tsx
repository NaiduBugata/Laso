import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { ENDPOINTS } from '@/config/apiConfig';
import { getReq } from '@/config/apiService';
import { Logger } from '@/utilities/utilityFunctions';
import { useAppTheme } from '@/hooks/useAppTheme';

interface PromoCode {
  id: string;
  name: string;
  title: string | null;
  description: string | null;
}

interface PromoCodeModalProps {
  visible: boolean;
  onClose: () => void;
  onPromoSelect: (promo: { id: string; name: string } | string) => void;
  selectedPromo: { id: string; name: string } | string;
}

const { height: screenHeight } = Dimensions.get('window');

const PromoCodeModal: React.FC<PromoCodeModalProps> = ({
  visible,
  onClose,
  onPromoSelect,
  selectedPromo,
}) => {
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [customPromoCode, setCustomPromoCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();

  // Fetch promo codes from API
  const fetchPromoCodes = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      Logger.log('🎟️ Fetching promo codes from API');
      
      const response = await getReq({
        url: ENDPOINTS.GET_PROMOCODE,
        server: 1, // Using server 1 for Laravel endpoints
      });

      if (response.status && response.data) {
        Logger.log('✅ Promo codes fetched successfully:', response.data);
        setPromoCodes(response.data);
      } else {
        Logger.warn('⚠️ No promo codes found or invalid response:', response);
        setPromoCodes([]);
      }
    } catch (error: any) {
      Logger.error('❌ Error fetching promo codes:', error);
      setError(error?.message || 'Failed to load promo codes');
      setPromoCodes([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch promo codes when modal opens
  useEffect(() => {
    if (visible) {
      fetchPromoCodes();
    }
  }, [visible, fetchPromoCodes]);

  // Handle promo code selection
  const handlePromoSelect = useCallback((promo: { id: string; name: string } | string) => {
    onPromoSelect(promo);
    setCustomPromoCode(''); // Clear custom input
  }, [onPromoSelect]);

  // Handle custom promo code application
  const handleCustomPromoApply = useCallback(() => {
    const trimmedCode = customPromoCode.trim().toUpperCase();
    
    if (!trimmedCode) {
      Alert.alert('Invalid Code', 'Please enter a valid promo code.');
      return;
    }

    // Check if the entered code exists in the fetched promo codes
    const existingPromo = promoCodes.find(
      promo => promo.name.toUpperCase() === trimmedCode
    );

    if (existingPromo) {
      handlePromoSelect({ id: existingPromo.id, name: existingPromo.name });
    } else {
      // Allow custom codes (they might be valid on server)
      Alert.alert(
        'Apply Promo Code',
        `Do you want to apply "${trimmedCode}"? This code will be validated when you book the ride.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Apply', 
            onPress: () => handlePromoSelect(trimmedCode) // Custom codes are strings
          }
        ]
      );
    }
  }, [customPromoCode, promoCodes, handlePromoSelect]);

  // Remove selected promo
  const handleRemovePromo = useCallback(() => {
    onPromoSelect('');
  }, [onPromoSelect]);

  // Helper function to get selected promo name for display
  const getSelectedPromoName = useCallback(() => {
    if (typeof selectedPromo === 'object' && selectedPromo?.name) {
      return selectedPromo.name;
    }
    return typeof selectedPromo === 'string' ? selectedPromo : '';
  }, [selectedPromo]);

  // Helper function to check if a promo is selected
  const isPromoSelected = useCallback((promo: PromoCode) => {
    if (typeof selectedPromo === 'object' && selectedPromo?.id) {
      return selectedPromo.id === promo.id;
    }
    return typeof selectedPromo === 'string' && selectedPromo === promo.name;
  }, [selectedPromo]);

  // Calculate modal height - more compact
  const modalHeight = Math.min(screenHeight * 0.75, 600);
  const contentHeight = modalHeight - 80; // Account for header

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent={Platform.OS === 'android'}
    >
      <ThemedView style={styles.modalOverlay}>
        <ThemedView 
          style={[
            styles.modalContainer,
            {
              height: modalHeight,
              paddingBottom: Math.max(insets.bottom, 8), // Safe area handling
            }
          ]}
        >
          {/* Compact Header */}
          <ThemedView style={styles.header}>
            <ThemedText style={styles.headerTitle} fontWeight="semibold" allowFontScaling={false}>Promo Codes</ThemedText>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeButton,
                { backgroundColor: colors.tokens.background.subtle },
              ]}
            >
              <Ionicons name="close" size={20} color={colors.tokens.text.primary} />
            </TouchableOpacity>
          </ThemedView>

          {/* Scrollable Content */}
          <ScrollView 
            style={[styles.content, { height: contentHeight }]}
            showsVerticalScrollIndicator={false}
            bounces={true}
            keyboardShouldPersistTaps="handled"
          >
            {/* Custom Promo Code Input - Compact */}
            <ThemedView style={styles.customPromoSection}>
              <ThemedText style={styles.sectionTitle} fontWeight="semibold" allowFontScaling={false}>Enter Code</ThemedText>
              <ThemedView style={styles.customPromoContainer}>
                <TextInput
                  style={[
                    styles.promoInput,
                    {
                      backgroundColor: colors.tokens.background.subtle,
                      borderColor: colors.tokens.border.control,
                      color: colors.tokens.text.primary,
                    },
                  ]}
                  placeholder="Enter promo code"
                  placeholderTextColor={colors.tokens.text.secondary}
                  value={customPromoCode}
                  onChangeText={setCustomPromoCode}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  allowFontScaling={false}
                />
                <TouchableOpacity
                  style={[
                    styles.applyButton,
                    !customPromoCode.trim() && styles.applyButtonDisabled,
                    {
                      backgroundColor: customPromoCode.trim()
                        ? colors.tokens.action.primary
                        : colors.tokens.disabled.background,
                    },
                  ]}
                  onPress={handleCustomPromoApply}
                  disabled={!customPromoCode.trim()}
                >
                  <ThemedText style={[
                    styles.applyButtonText,
                    !customPromoCode.trim() && styles.applyButtonTextDisabled,
                    {
                      color: customPromoCode.trim()
                        ? colors.tokens.action.onPrimary
                        : colors.tokens.disabled.foreground,
                    },
                  ]} fontWeight="semibold" allowFontScaling={false}>
                    Apply
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            </ThemedView>

            {/* Currently Selected Promo - Compact */}
            {selectedPromo ? (
              <ThemedView style={styles.selectedPromoSection}>
                <ThemedView
                  style={[
                    styles.selectedPromoCard,
                    {
                      backgroundColor: colors.tokens.semantic.success.background,
                      borderColor: colors.tokens.semantic.success.foreground,
                      borderRadius: colors.tokens.radius.card,
                    },
                  ]}
                >
                  <ThemedView style={styles.selectedPromoLeft}>
                    <Ionicons name="checkmark-circle" size={18} color={colors.tokens.semantic.success.foreground} />
                    <ThemedText
                      style={[
                        styles.selectedPromoText,
                        { color: colors.tokens.semantic.success.foreground },
                      ]}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      {getSelectedPromoName()}
                    </ThemedText>
                  </ThemedView>
                  <TouchableOpacity onPress={handleRemovePromo} style={styles.removeButton}>
                    <ThemedText
                      style={[
                        styles.removePromoText,
                        { color: colors.tokens.semantic.error.foreground },
                      ]}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      Remove
                    </ThemedText>
                  </TouchableOpacity>
                </ThemedView>
              </ThemedView>
            ) : null}

            {/* Available Promo Codes - Enhanced List */}
            <ThemedView style={styles.availablePromoSection}>
              <ThemedText style={styles.sectionTitle} fontWeight="semibold" allowFontScaling={false}>Available Codes</ThemedText>
              
              {isLoading ? (
                <ThemedView style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color={colors.tokens.action.primary} />
                  <ThemedText style={styles.loadingText} fontWeight="medium" allowFontScaling={false}>Loading codes...</ThemedText>
                </ThemedView>
              ) : error ? (
                <ThemedView style={styles.errorContainer}>
                  <Ionicons name="alert-circle-outline" size={24} color={colors.tokens.semantic.error.foreground} />
                  <ThemedText
                    style={[
                      styles.errorText,
                      { color: colors.tokens.semantic.error.foreground },
                    ]}
                    fontWeight="medium"
                    allowFontScaling={false}
                  >
                    {error}
                  </ThemedText>
                  <TouchableOpacity
                    onPress={fetchPromoCodes}
                    style={[
                      styles.retryButton,
                      { backgroundColor: colors.tokens.action.primary },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.retryButtonText,
                        { color: colors.tokens.action.onPrimary },
                      ]}
                      fontWeight="medium"
                      allowFontScaling={false}
                    >
                      Retry
                    </ThemedText>
                  </TouchableOpacity>
                </ThemedView>
              ) : promoCodes.length > 0 ? (
                promoCodes.map((promo, index) => (
                  <TouchableOpacity
                    key={promo.id}
                    style={[
                      styles.promoCard,
                      isPromoSelected(promo) && styles.promoCardSelected,
                      index === promoCodes.length - 1 && styles.lastPromoCard,
                      {
                        backgroundColor: isPromoSelected(promo)
                          ? colors.tokens.semantic.success.background
                          : colors.tokens.background.surface,
                        borderColor: isPromoSelected(promo)
                          ? colors.tokens.semantic.success.foreground
                          : colors.tokens.border.subtle,
                      },
                    ]}
                    onPress={() => handlePromoSelect({ id: promo.id, name: promo.name })}
                    activeOpacity={0.7}
                  >
                    <ThemedView style={styles.promoCardContent}>
                      <ThemedView style={styles.promoCardLeft}>
                        <ThemedView
                          style={[
                            styles.promoIcon,
                            { backgroundColor: colors.tokens.selection.background },
                          ]}
                        >
                          <Ionicons 
                            name={isPromoSelected(promo) ? "checkmark" : "pricetag"} 
                            size={16} 
                            color={isPromoSelected(promo)
                              ? colors.tokens.semantic.success.foreground
                              : colors.tokens.action.primary}
                          />
                        </ThemedView>
                        <ThemedView style={styles.promoDetails}>
                          <ThemedText style={styles.promoCode} fontWeight="semibold" allowFontScaling={false}>{promo.name}</ThemedText>
                          {(promo.title || promo.description) && (
                            <ThemedText style={styles.promoDescription} fontWeight="medium" allowFontScaling={false}>
                              {promo.title || promo.description}
                            </ThemedText>
                          )}
                        </ThemedView>
                      </ThemedView>
                      {isPromoSelected(promo) ? (
                        <ThemedView
                          style={[
                            styles.appliedBadge,
                            {
                              backgroundColor: colors.tokens.semantic.success.background,
                              borderColor: colors.tokens.semantic.success.foreground,
                            },
                          ]}
                        >
                          <ThemedText
                            style={[
                              styles.appliedText,
                              { color: colors.tokens.semantic.success.foreground },
                            ]}
                            fontWeight="semibold"
                            allowFontScaling={false}
                          >
                            Applied
                          </ThemedText>
                        </ThemedView>
                      ) : (
                        <ThemedText style={styles.applyText} fontWeight="medium" allowFontScaling={false}>Apply</ThemedText>
                      )}
                    </ThemedView>
                  </TouchableOpacity>
                ))
              ) : (
                <ThemedView style={styles.noPromoContainer}>
                  <Ionicons name="pricetag-outline" size={32} color={colors.tokens.text.secondary} />
                  <ThemedText style={styles.noPromoText} fontWeight="medium" allowFontScaling={false}>No promo codes available</ThemedText>
                  <ThemedText style={styles.noPromoSubtext} fontWeight="regular" allowFontScaling={false}>Check back later for new offers</ThemedText>
                </ThemedView>
              )}
            </ThemedView>
          </ScrollView>
        </ThemedView>
      </ThemedView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: normalizeWidth(24),
    borderTopRightRadius: normalizeWidth(24),
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.medium,
    borderBottomWidth: normalizeWidth(1),
    borderBottomColor: Colors.light.gray,
  },
  headerTitle: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  closeButton: {
    padding: ResponsiveSpacing.tiny / 2,
    borderRadius: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.gray,
  },
  content: {
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  customPromoSection: {
    paddingTop: ResponsiveSpacing.medium,
    paddingBottom: ResponsiveSpacing.small,
  },
  sectionTitle: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginBottom: ResponsiveSpacing.tiny,
  },
  customPromoContainer: {
    flexDirection: 'row',
    gap: ResponsiveSpacing.tiny,
  },
  promoInput: {
    flex: 1,
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.gray,
    borderRadius: normalizeWidth(8),
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.small,
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    backgroundColor: Colors.light.background,
  },
  applyButton: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.small,
    borderRadius: normalizeWidth(8),
    justifyContent: 'center',
  },
  applyButtonDisabled: {
    backgroundColor: Colors.light.gray,
  },
  applyButtonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontWeight
  },
  applyButtonTextDisabled: {
    color: Colors.light.secondary_gray,
  },
  selectedPromoSection: {
    paddingBottom: ResponsiveSpacing.small,
  },
  selectedPromoCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.light.tokens.semantic.success.background,
    borderRadius: normalizeWidth(8),
    padding: ResponsiveSpacing.small,
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.tokens.semantic.success.foreground,
  },
  selectedPromoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ResponsiveSpacing.tiny,
  },
  selectedPromoText: {
    fontSize: ResponsiveFontSizes.regular,
    // ThemedText will handle fontWeight
    color: Colors.light.tokens.semantic.success.foreground,
  },
  removeButton: {
    padding: ResponsiveSpacing.tiny / 2,
  },
  removePromoText: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.tokens.semantic.error.foreground,
    // ThemedText will handle fontWeight
  },
  availablePromoSection: {
    paddingBottom: ResponsiveSpacing.large,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ResponsiveSpacing.tiny,
    paddingVertical: ResponsiveSpacing.xlarge,
  },
  loadingText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
  },
  errorContainer: {
    alignItems: 'center',
    paddingVertical: ResponsiveSpacing.large,
    gap: ResponsiveSpacing.tiny,
  },
  errorText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.tokens.semantic.error.foreground,
    textAlign: 'center',
    maxWidth: '80%',
  },
  retryButton: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.tiny,
    borderRadius: ResponsiveSpacing.tiny,
    marginTop: ResponsiveSpacing.tiny / 2,
  },
  retryButtonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.tiny,
    // ThemedText will handle fontWeight
  },
  promoCard: {
    marginBottom: ResponsiveSpacing.tiny,
    borderRadius: normalizeWidth(8),
    backgroundColor: Colors.light.background,
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.gray,
  },
  promoCardSelected: {
    borderColor: Colors.light.tokens.semantic.success.foreground,
    backgroundColor: Colors.light.tokens.semantic.success.background,
  },
  lastPromoCard: {
    marginBottom: ResponsiveSpacing.medium,
  },
  promoCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: ResponsiveSpacing.small,
  },
  promoCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: ResponsiveSpacing.small,
  },
  promoIcon: {
    width: normalizeWidth(32),
    height: normalizeHeight(32),
    borderRadius: normalizeWidth(16),
    backgroundColor: Colors.light.primary + '08',
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoDetails: {
    flex: 1,
  },
  promoCode: {
    fontSize: ResponsiveFontSizes.regular,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginBottom: ResponsiveSpacing.tiny / 4,
  },
  promoDescription: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    lineHeight: Math.round(ResponsiveFontSizes.tiny * 1.3),
  },
  appliedBadge: {
    backgroundColor: Colors.light.tokens.semantic.success.background,
    paddingHorizontal: ResponsiveSpacing.tiny,
    paddingVertical: ResponsiveSpacing.tiny / 2,
    borderRadius: ResponsiveSpacing.small,
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.tokens.semantic.success.foreground,
  },
  appliedText: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.tokens.semantic.success.foreground,
    // ThemedText will handle fontWeight
  },
  applyText: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.primary,
    // ThemedText will handle fontWeight
  },
  noPromoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: ResponsiveSpacing.xlarge,
    gap: ResponsiveSpacing.tiny,
  },
  noPromoText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    // ThemedText will handle fontWeight
    textAlign: 'center',
  },
  noPromoSubtext: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.secondary_gray,
    textAlign: 'center',
  },
});

export default PromoCodeModal; 