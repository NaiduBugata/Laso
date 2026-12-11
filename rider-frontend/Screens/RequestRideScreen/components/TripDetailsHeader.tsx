import React from 'react';
import { StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useAppTheme } from '@/hooks/useAppTheme';

interface TripDetailsHeaderProps {
  routeInfo: {
    distance: string;
    duration: string;
  };
  isRouteLoading: boolean;
  requestRideData?: any;
  topInset?: number; // Add top inset prop for safe area
  onEditPickup: () => void;
  onEditDestination: () => void;
}

export const TripDetailsHeader: React.FC<TripDetailsHeaderProps> = ({
  routeInfo,
  isRouteLoading,
  requestRideData,
  topInset = 50,
  onEditPickup,
  onEditDestination,
}) => {
  const { colors } = useAppTheme();
  return (
    <ThemedView style={[styles.container, { top: topInset }]}>
      <ThemedView
        style={[
          styles.glassContainer,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.subtle,
          },
        ]}
      >
        <ThemedView style={styles.content}>
          <ThemedView style={styles.header}>
            <Ionicons name="map-outline" size={20} color={colors.tokens.action.primary} />
            <ThemedText style={styles.headerText} fontWeight="semibold" allowFontScaling={false}>Trip Details</ThemedText>
            {isRouteLoading ? (
              <ActivityIndicator size="small" color={colors.tokens.action.primary} />
            ) : (
              <ThemedView style={styles.details}>
              <ThemedView style={styles.detailItem}>
                <Ionicons name="location-outline" size={16} color={colors.tokens.text.secondary} />
                <ThemedText style={styles.detailText} fontWeight="medium" allowFontScaling={false}>{routeInfo.distance || 'N/A'}</ThemedText>
              </ThemedView>
              <ThemedView style={styles.detailItem}>
                <Ionicons name="time-outline" size={16} color={colors.tokens.text.secondary} />
                <ThemedText style={styles.detailText} fontWeight="medium" allowFontScaling={false}>{routeInfo.duration || 'N/A'}</ThemedText>
              </ThemedView>
              </ThemedView>
            )}
          </ThemedView>

          <ThemedView style={styles.editActions}>
            <TouchableOpacity
              style={[
                styles.editAction,
                {
                  backgroundColor: colors.tokens.background.subtle,
                  borderColor: colors.tokens.border.subtle,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={onEditPickup}
              accessibilityRole="button"
              accessibilityLabel={`Edit pickup location: ${requestRideData?.source?.address || "Address unavailable"}`}
            >
              <Ionicons name="radio-button-on" size={16} color={colors.tokens.map.pickup} />
              <ThemedText
                style={[styles.editActionText, { color: colors.tokens.text.primary }]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {requestRideData?.source?.address || "Edit pickup"}
              </ThemedText>
              <Ionicons name="create-outline" size={16} color={colors.tokens.action.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.editAction,
                {
                  backgroundColor: colors.tokens.background.subtle,
                  borderColor: colors.tokens.border.subtle,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              onPress={onEditDestination}
              accessibilityRole="button"
              accessibilityLabel={`Edit destination location: ${requestRideData?.destination?.address || "Address unavailable"}`}
            >
              <Ionicons name="location" size={16} color={colors.tokens.map.destination} />
              <ThemedText
                style={[styles.editActionText, { color: colors.tokens.text.primary }]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {requestRideData?.destination?.address || "Edit destination"}
              </ThemedText>
              <Ionicons name="create-outline" size={16} color={colors.tokens.action.primary} />
            </TouchableOpacity>
          </ThemedView>
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: normalizeHeight(50),
    left: normalizeWidth(68),
    right: ResponsiveSpacing.medium,
    zIndex: 1000,
  },
  glassContainer: {
    flex: 1,
    borderRadius: normalizeWidth(16),
    borderWidth: 1,
  },
  content: {
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.small,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: ResponsiveSpacing.tiny,
  },
  headerText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginLeft: ResponsiveSpacing.tiny,
  },
  details: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    justifyContent: 'flex-start',
    gap: ResponsiveSpacing.small,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailText: {
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginLeft: ResponsiveSpacing.tiny / 2,
  },
  editActions: {
    flexDirection: 'column',
    gap: ResponsiveSpacing.tiny,
    marginTop: ResponsiveSpacing.tiny,
  },
  editAction: {
    width: '100%',
    minHeight: normalizeHeight(38),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    borderWidth: 1,
    borderRadius: normalizeWidth(10),
    paddingHorizontal: ResponsiveSpacing.small,
    gap: ResponsiveSpacing.tiny,
  },
  editActionText: {
    fontSize: ResponsiveFontSizes.tiny,
    flex: 1,
  },
}); 