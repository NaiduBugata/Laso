import React, { useMemo } from 'react';
import { StyleSheet, Platform } from 'react-native';
import { Colors } from '@/constants/Colors';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { RIDE_STATUS_CODES } from '@/utilities/utilityFunctions';
import { useAppTheme } from '@/hooks/useAppTheme';

interface DriverArrivingHeaderProps {
  rideStatus: number;
  routeInfo: {
    distance?: string;
    duration?: string;
    eta?: string;
  };
  isLoading?: boolean;
  topInset?: number; // Add top inset prop for safe area
}

export const DriverArrivingHeader: React.FC<DriverArrivingHeaderProps> = ({
  rideStatus,
  routeInfo,
  isLoading = false,
  topInset = 50 // Default fallback
}) => {
  const { colors } = useAppTheme();
  // Format ETA to AM/PM format
  const formattedETA = useMemo(() => {
    if (!routeInfo.eta) return null;
    
    try {
      // Assuming ETA comes in format like "10:30" or "2023-12-25T10:30:00Z"
      const etaDate = new Date(routeInfo.eta);
      if (isNaN(etaDate.getTime())) {
        // If it's just time like "10:30", create a date for today
        const [hours, minutes] = routeInfo.eta.split(':');
        const today = new Date();
        today.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        etaDate.setTime(today.getTime());
      }
      
      return etaDate.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      return routeInfo.eta; // Fallback to original format
    }
  }, [routeInfo.eta]);

  // Determine header content based on ride status
  const headerContent = useMemo(() => {
    if (rideStatus === RIDE_STATUS_CODES.ACCEPTED) {
      return {
        title: 'Your driver is on the way.',
        subtitle: 'On the way to pick you up',
        statusColor: colors.tokens.semantic.information.foreground,
      };
    } else if (rideStatus === RIDE_STATUS_CODES.ONGOING) {
      return {
        title: 'En Route',
        subtitle: 'Heading to destination',
        statusColor: colors.tokens.semantic.success.foreground,
      };
    } else {
      return {
        title: 'Ride Status',
        subtitle: 'Updating...',
        statusColor: colors.tokens.text.secondary,
      };
    }
  }, [rideStatus, colors]);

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
          {/* Compact Status Section */}
          <ThemedView style={styles.statusSection}>
            <ThemedView style={[
              styles.statusIndicator, 
              { 
                backgroundColor: headerContent.statusColor,
                borderColor: colors.tokens.border.subtle,
              }
            ]} />
            <ThemedView style={styles.statusTextContainer}>
              <ThemedText style={styles.statusTitle} fontWeight="semibold" allowFontScaling={false}>{headerContent.title}</ThemedText>
              <ThemedText style={styles.statusSubtitle} fontWeight="regular" allowFontScaling={false}>{headerContent.subtitle}</ThemedText>
            </ThemedView>
          </ThemedView>

          {/* Compact Route Info Pills */}
          {(routeInfo.distance || routeInfo.duration || formattedETA || isLoading) && (
            <ThemedView style={styles.routeInfoSection}>
              {routeInfo.distance && (
                <ThemedView
                  style={[
                    styles.infoPill,
                    {
                      backgroundColor: colors.tokens.background.subtle,
                      borderColor: colors.tokens.border.subtle,
                    },
                  ]}
                >
                  <ThemedText style={styles.infoValue} fontWeight="semibold" allowFontScaling={false}>{routeInfo.distance}</ThemedText>
                  <ThemedText style={styles.infoLabel} fontWeight="regular" allowFontScaling={false}>Distance</ThemedText>
                </ThemedView>
              )}
              
              {routeInfo.duration && (
                <ThemedView
                  style={[
                    styles.infoPill,
                    {
                      backgroundColor: colors.tokens.background.subtle,
                      borderColor: colors.tokens.border.subtle,
                    },
                  ]}
                >
                  <ThemedText style={styles.infoValue} fontWeight="semibold" allowFontScaling={false}>{routeInfo.duration}</ThemedText>
                  <ThemedText style={styles.infoLabel} fontWeight="regular" allowFontScaling={false}>Duration</ThemedText>
                </ThemedView>
              )}
              
              {formattedETA && (
                <ThemedView
                  style={[
                    styles.infoPill,
                    {
                      backgroundColor: colors.tokens.background.subtle,
                      borderColor: colors.tokens.border.subtle,
                    },
                  ]}
                >
                  <ThemedText style={styles.infoValue} fontWeight="semibold" allowFontScaling={false}>{formattedETA}</ThemedText>
                  <ThemedText style={styles.infoLabel} fontWeight="regular" allowFontScaling={false}>ETA</ThemedText>
                </ThemedView>
              )}

              {isLoading && !routeInfo.distance && !routeInfo.duration && !formattedETA && (
                <ThemedView
                  style={[
                    styles.infoPill,
                    {
                      backgroundColor: colors.tokens.background.subtle,
                      borderColor: colors.tokens.border.subtle,
                    },
                  ]}
                >
                  <ThemedText style={[styles.infoValue, { color: Colors.light.secondary_gray }]} fontWeight="regular" allowFontScaling={false}>Calculating...</ThemedText>
                  <ThemedText style={styles.infoLabel} fontWeight="regular" allowFontScaling={false}>Status</ThemedText>
                </ThemedView>
              )}
            </ThemedView>
          )}
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50, // Reduced from 60 for more compact feel
    left: 80, // Leave space for back button (44px width + 20px margin + some padding)
    right: 16,
    zIndex: 1000,
  },
  glassContainer: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
      },
    }),
  },
  content: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statusSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        // Move shadow outside by using separate shadow properties
        shadowOpacity: 0.6,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 0 },
      },
    }),
  },
  statusTextContainer: {
    flex: 1,
  },
  statusTitle: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    marginBottom: normalizeHeight(1),
  },
  statusSubtitle: {
    fontSize: ResponsiveFontSizes.small, // Reduced from 14
    color: Colors.light.secondary_gray,
    // ThemedText will handle fontWeight
  },
  routeInfoSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoPill: {
    flex: 1,
    alignItems: 'center',
    borderRadius: normalizeWidth(10),
    paddingVertical: ResponsiveSpacing.tiny,
    paddingHorizontal: ResponsiveSpacing.tiny,
    borderWidth: normalizeWidth(0.5),
    marginHorizontal: ResponsiveSpacing.tiny,
    // Liquid glass effect - shadows outside
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0, 0, 0, 0.1)',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 1,
        shadowRadius: 4,
      },
    }),
  },
  infoValue: {
    fontSize: ResponsiveFontSizes.medium, // Reduced from 16
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    marginBottom: normalizeHeight(2),
  },
  infoLabel: {
    fontSize: ResponsiveFontSizes.small, // Reduced from 12
    color: Colors.light.secondary_gray,
    textTransform: 'uppercase',
    // ThemedText will handle fontWeight
    letterSpacing: normalizeWidth(0.5), // iOS 26 style letter spacing
  },
}); 