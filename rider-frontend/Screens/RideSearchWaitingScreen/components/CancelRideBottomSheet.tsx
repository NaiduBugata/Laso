import React, { useState } from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../../constants/Colors';
import { ThemedText } from '../../../components/ThemedText';
import { ThemedView } from '../../../components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '../../../utils/scalingUtils';
import { useAppTheme } from '../../../hooks/useAppTheme';

interface CancelRideBottomSheetProps {
  bottomSheetRef: React.RefObject<BottomSheetModal | null>;
  cancellationReasons: Record<string, string>;
  isLoading: boolean;
  onConfirmCancel: (reasonId: string, reasonText: string) => void;
  onClose: () => void;
}

const CancelRideBottomSheet: React.FC<CancelRideBottomSheetProps> = ({
  bottomSheetRef,
  cancellationReasons,
  isLoading,
  onConfirmCancel,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const [selectedReasonId, setSelectedReasonId] = useState<string | null>(null);
  const snapPoints = ['70%'];

  const handleConfirmCancel = () => {
    if (selectedReasonId && cancellationReasons[selectedReasonId]) {
      onConfirmCancel(selectedReasonId, cancellationReasons[selectedReasonId]);
    }
  };

  const handleClose = () => {
    setSelectedReasonId(null);
    onClose();
  };

  // Convert cancellation reasons object to array
  const reasonsArray = Object.entries(cancellationReasons).map(([id, text]) => ({
    id,
    text,
  }));

  return (
    <BottomSheetModal
      ref={bottomSheetRef}
      snapPoints={snapPoints}
      enablePanDownToClose
      onDismiss={handleClose}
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
        { backgroundColor: colors.tokens.border.control },
      ]}
    >
      <BottomSheetView style={styles.container}>
        {/* Header */}
        <ThemedView style={styles.header}>
          <ThemedText style={styles.headerTitle} fontWeight="semibold" allowFontScaling={false}>Cancel Ride</ThemedText>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={colors.tokens.text.primary} />
          </TouchableOpacity>
        </ThemedView>

        {/* Subtitle */}
        <ThemedText style={styles.subtitle} fontWeight="medium" allowFontScaling={false}>
          Please select a reason for cancelling your ride:
        </ThemedText>

        {/* Cancellation Reasons */}
        <ScrollView 
          style={styles.reasonsContainer}
          showsVerticalScrollIndicator={false}
        >
          {reasonsArray.map((reason) => (
            <TouchableOpacity
              key={reason.id}
              style={[
                styles.reasonItem,
                {
                  backgroundColor: selectedReasonId === reason.id
                    ? colors.tokens.selection.background
                    : colors.tokens.background.subtle,
                  borderColor: selectedReasonId === reason.id
                    ? colors.tokens.selection.foreground
                    : colors.tokens.border.subtle,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={() => setSelectedReasonId(reason.id)}
            >
              <ThemedView style={styles.reasonContent}>
                <ThemedText style={[
                  styles.reasonText,
                  selectedReasonId === reason.id && {
                    color: colors.tokens.action.primary,
                  },
                ]} fontWeight={selectedReasonId === reason.id ? "medium" : "regular"} allowFontScaling={false}>
                  {reason.text}
                </ThemedText>
                <ThemedView style={[
                  styles.radioButton,
                  {
                    borderColor: selectedReasonId === reason.id
                      ? colors.tokens.selection.foreground
                      : colors.tokens.border.control,
                  },
                ]}>
                  {selectedReasonId === reason.id && (
                    <ThemedView
                      style={[
                        styles.radioButtonInner,
                        { backgroundColor: colors.tokens.selection.foreground },
                      ]}
                    />
                  )}
                </ThemedView>
              </ThemedView>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Action Buttons */}
        <ThemedView style={[
          styles.buttonContainer,
          { paddingBottom: Math.max(20, insets.bottom + 10) }
        ]}>
          <TouchableOpacity 
            style={[
              styles.confirmButton,
              {
                backgroundColor: !selectedReasonId || isLoading
                  ? colors.tokens.disabled.background
                  : colors.tokens.semantic.error.background,
                borderColor: !selectedReasonId || isLoading
                  ? colors.tokens.border.subtle
                  : colors.tokens.semantic.error.foreground,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            onPress={handleConfirmCancel}
            disabled={!selectedReasonId || isLoading}
          >
            <ThemedText
              style={[
                styles.confirmButtonText,
                {
                  color: !selectedReasonId || isLoading
                    ? colors.tokens.disabled.foreground
                    : colors.tokens.semantic.error.foreground,
                },
              ]}
              fontWeight="semibold"
              allowFontScaling={false}
            >
              {isLoading ? 'Cancelling...' : 'Yes, Cancel'}
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[
              styles.goBackButton,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.control,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            onPress={handleClose}
            disabled={isLoading}
          >
            <ThemedText
              style={[
                styles.goBackButtonText,
                { color: colors.tokens.text.primary },
              ]}
              fontWeight="semibold"
              allowFontScaling={false}
            >
              No, Go Back
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </BottomSheetView>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  bottomSheetBackground: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleIndicator: {
    backgroundColor: Colors.light.gray,
    width: 40,
    height: 4,
  },
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingTop: ResponsiveSpacing.small,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: ResponsiveSpacing.small,
  },
  headerTitle: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  closeButton: {
    padding: ResponsiveSpacing.tiny,
  },
  subtitle: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.tabIconDefault,
    marginBottom: ResponsiveSpacing.medium,
    lineHeight: ResponsiveFontSizes.medium * 1.4,
  },
  reasonsContainer: {
    flex: 1,
    marginBottom: ResponsiveSpacing.medium,
  },
  reasonItem: {
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.text,
  },
  reasonItemSelected: {
    backgroundColor: Colors.light.tokens.selection.background,
    borderColor: Colors.light.tokens.selection.foreground,
  },
  reasonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reasonText: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    lineHeight: ResponsiveFontSizes.medium * 1.4,
    marginRight: ResponsiveSpacing.small,
  },
  reasonTextSelected: {
    color: Colors.light.tokens.selection.foreground,
    // ThemedText will handle fontWeight
  },
  radioButton: {
    width: normalizeWidth(20),
    height: normalizeHeight(20),
    borderRadius: normalizeWidth(10),
    borderWidth: normalizeWidth(2),
    borderColor: Colors.light.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioButtonSelected: {
    borderColor: Colors.light.tokens.selection.foreground,
  },
  radioButtonInner: {
    width: normalizeWidth(10),
    height: normalizeHeight(10),
    borderRadius: normalizeWidth(5),
    backgroundColor: Colors.light.tokens.selection.foreground,
  },
  buttonContainer: {
    gap: ResponsiveSpacing.small,
  },
  confirmButton: {
    backgroundColor: Colors.light.tokens.semantic.error.background,
    borderRadius: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.tokens.semantic.error.foreground,
  },
  confirmButtonDisabled: {
    backgroundColor: Colors.light.tokens.disabled.background,
    opacity: 0.6,
  },
  confirmButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.tokens.semantic.error.foreground,
  },
  goBackButton: {
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: normalizeWidth(1),
    borderColor: Colors.light.secondary_gray,
  },
  goBackButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
});

export default CancelRideBottomSheet;