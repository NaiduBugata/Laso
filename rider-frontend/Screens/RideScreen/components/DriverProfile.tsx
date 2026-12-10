import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import ScreenRouteNames from '@/routes/ScreenRouteNames';
import { DriverInfo } from '@/types/ride';
import { Logger } from '@/utilities/utilityFunctions';
import { normalizeHeight, ResponsiveFontSizes, ResponsiveSpacing } from '@/utils/scalingUtils';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { Alert, Dimensions, Image, Linking, Modal, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useSelector } from 'react-redux';
import { getReq } from '@/config/apiService';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';

const { height: screenHeight } = Dimensions.get('window');

interface DriverProfileProps {
  driverInfo: DriverInfo;
}

const DriverProfile: React.FC<DriverProfileProps> = ({ driverInfo }) => {
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();
  const ridesState = useSelector((state: any) => state.rides);
  const activeRide = ridesState?.activeRide;
  
  // Bottom sheet state
  const [showDriverDetails, setShowDriverDetails] = useState(false);
  
  // Get unread chat count for the active ride
  const chatState = useSelector((state: any) => state.chat);
  const unreadCount = activeRide?._id ? chatState?.unreadCount[activeRide._id] || 0 : 0;

  // Handle undefined driverInfo
  if (!driverInfo) {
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
        <ThemedText style={styles.loadingText} fontWeight="medium">Loading driver information...</ThemedText>
      </ThemedView>
    );
  }

  const handleCall = async () => {
    if (LASO_SIMULATION_MODE || !activeRide?._id) {
      Alert.alert("Contact unavailable", "Phone contact is unavailable for this driver profile.");
      return;
    }
    try {
      const relay = await getReq({ url: `rides/${activeRide._id}/call-relay` });
      if (relay?.available && relay?.relayNumber) {
        await Linking.openURL(`tel:${relay.relayNumber}`);
        return;
      }
      Alert.alert(
        "Masked Call Relay",
        relay?.message || "Direct voice relay is unavailable. Use in-app chat to contact your driver.",
      );
    } catch (err: any) {
      Alert.alert("Contact unavailable", err?.message || "Unable to reach call relay.");
    }
  };

  const handleChat = () => {
    try {
      if (!activeRide?._id) {
        Logger.error("No active ride ID available for chat");
        return;
      }

      const chatData = {
        rideId: activeRide._id,
        driverInfo: {
          name: activeRide?.driver_info?.name || activeRide?.driver?.name || 'Driver',
          vehicleNumber: activeRide?.driver_info?.vehicleDetails?.vehicleNum || activeRide?.driver?.vehicleDetails?.vehicleNum || 'N/A',
          mobile: activeRide?.driver_info?.mobile || activeRide?.driver?.mobile || driverInfo?.mobile,
        },
      };

      navigation.navigate(ScreenRouteNames.MESSAGE_SCREEN, chatData);
    } catch (error) {
      Logger.error("Error in handleChat:", error);
    }
  };

  const getVehicleDisplayName = () => {
    const vehicleDetails = driverInfo?.vehicleDetails || {};
    const { vehicleColor = '', vehicleCompany = '', vehicleModel = '' } = vehicleDetails;
    return `${vehicleColor} ${vehicleCompany} ${vehicleModel}`.trim() || 'Vehicle info not available';
  };

  const handleDriverInfoPress = () => {
    setShowDriverDetails(true);
  };

  const handleCloseDriverDetails = () => {
    setShowDriverDetails(false);
  };

  return (
    <>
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
        {/* Driver Info - Now Clickable */}
        <TouchableOpacity 
          style={[
            styles.driverInfoContainer,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
          onPress={handleDriverInfoPress}
          activeOpacity={0.7}
        >
          {driverInfo.image || driverInfo.avatar ? (
            <Image
              source={{ uri: driverInfo.image || driverInfo.avatar }}
              style={styles.driverImage}
            />
          ) : (
            <ThemedView style={[styles.driverImage, styles.driverAvatar]}>
              <ThemedText style={styles.driverAvatarText} fontWeight="bold">
                {driverInfo.avatarInitials ||
                  driverInfo.name
                    ?.split(/\s+/)
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("") ||
                  "LD"}
              </ThemedText>
            </ThemedView>
          )}
          <ThemedView style={styles.driverDetails}>
            <ThemedText style={styles.driverName} fontWeight="semibold">{driverInfo.name || 'Driver'}</ThemedText>
            <ThemedText style={styles.vehicleInfo} fontWeight="regular">{getVehicleDisplayName()}</ThemedText>
            <ThemedText style={styles.vehicleNumber} fontWeight="medium">{driverInfo?.vehicleDetails?.vehicleNum || 'N/A'}</ThemedText>
            <ThemedText style={styles.driverDemoDetails} fontWeight="medium">
              ★ {(driverInfo.rating ?? driverInfo.totalRating ?? 0).toFixed(1)}
              {!driverInfo.isFictionalDemo && driverInfo.arrivalEtaMinutes
                ? ` · Arrives in ${driverInfo.arrivalEtaMinutes} min`
                : ""}
            </ThemedText>
          </ThemedView>
          <Ionicons 
            name="chevron-forward" 
            size={20} 
            color={colors.tokens.text.secondary} 
            style={styles.chevronIcon}
          />
        </TouchableOpacity>

      {/* Rectangular Action Buttons */}
      <ThemedView style={styles.actionButtonsContainer}>
        <TouchableOpacity 
          style={[
            styles.actionButton,
            { backgroundColor: colors.tokens.action.primary },
          ]} 
          onPress={handleCall}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="call" size={16} color={colors.tokens.action.onPrimary} />
          <ThemedText style={styles.buttonText} fontWeight="medium">Call</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[
            styles.actionButton,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.action.primary,
              borderWidth: 1,
            },
          ]} 
          onPress={handleChat}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ThemedView style={styles.chatButtonContent}>
            <Ionicons name="chatbubble" size={16} color={colors.tokens.action.primary} />
            <ThemedText
              style={[styles.buttonText, { color: colors.tokens.action.primary }]}
              fontWeight="medium"
            >
              Chat
            </ThemedText>
            {unreadCount > 0 && (
              <ThemedView
                style={[
                  styles.badge,
                  {
                    backgroundColor: colors.tokens.semantic.error.background,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.badgeText,
                    {
                      color: colors.tokens.semantic.error.foreground,
                    },
                  ]}
                  fontWeight="semibold"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </ThemedText>
              </ThemedView>
            )}
          </ThemedView>
        </TouchableOpacity>
      </ThemedView>
      </ThemedView>

      {/* Driver Details Bottom Sheet */}
      <DriverDetailsBottomSheet
        visible={showDriverDetails}
        onClose={handleCloseDriverDetails}
        driverInfo={driverInfo}
      />
    </>
  );
};

// Driver Details Bottom Sheet Component
interface DriverDetailsBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  driverInfo: DriverInfo;
}

const DriverDetailsBottomSheet: React.FC<DriverDetailsBottomSheetProps> = ({ visible, onClose, driverInfo }) => {
  const { colors, mode } = useAppTheme();
  const currentGradient = {
    colors: [mode === "light" ? colors.tokens.brand.navy : colors.tokens.background.subtle],
    headerTextColor: mode === "light" ? "#FFFFFF" : colors.tokens.text.primary,
  };

  const getRelativeTime = (dateString: string | number) => {
    try {
      if (!dateString) return 'N/A';
      
      let date: Date;
      if (typeof dateString === 'number') {
        date = new Date(dateString > 1000000000000 ? dateString : dateString * 1000);
      } else if (typeof dateString === 'string') {
        // Handle format like "22/4/2025, 5:08:17 am"
        const cleanDateString = dateString.replace(/,.*/, ''); // Remove time part
        const [day, month, year] = cleanDateString.split('/');
        date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      } else {
        return 'N/A';
      }
      
      if (isNaN(date.getTime())) {
        return 'N/A';
      }
      
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - date.getTime());
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const diffMonths = Math.floor(diffDays / 30);
      const diffYears = Math.floor(diffDays / 365);
      
      if (diffYears > 0) {
        return `${diffYears} year${diffYears > 1 ? 's' : ''} ago`;
      } else if (diffMonths > 0) {
        return `${diffMonths} month${diffMonths > 1 ? 's' : ''} ago`;
      } else if (diffDays > 0) {
        return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      } else {
        return 'Today';
      }
    } catch {
      return 'N/A';
    }
  };

  const renderStars = (rating: number, emptyStarColor: string = '#FFD700') => {
    const stars: React.ReactElement[] = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 !== 0;
    
    for (let i = 0; i < fullStars; i++) {
      stars.push(
        <Ionicons key={i} name="star" size={16} color="#FFD700" />
      );
    }
    
    if (hasHalfStar) {
      stars.push(
        <Ionicons key="half" name="star-half" size={16} color="#FFD700" />
      );
    }
    
    const emptyStars = 5 - Math.ceil(rating);
    for (let i = 0; i < emptyStars; i++) {
      stars.push(
        <Ionicons key={`empty-${i}`} name="star-outline" size={16} color={emptyStarColor} />
      );
    }
    
    return stars;
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={styles.bottomSheetOverlay} 
        activeOpacity={1} 
        onPress={onClose}
      >
        <TouchableOpacity 
          style={[
            styles.bottomSheetContainer,
            {
              backgroundColor: colors.tokens.background.surface,
              borderTopLeftRadius: colors.tokens.radius.sheet,
              borderTopRightRadius: colors.tokens.radius.sheet,
            },
          ]}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Handle Bar */}
          <ThemedView
            style={[
              styles.handleBar,
              { backgroundColor: colors.tokens.border.subtle },
            ]}
          />
          
          <ScrollView 
            style={styles.bottomSheetContent}
            showsVerticalScrollIndicator={false}
          >
            
            {/* Profile Header */}
            <ThemedView
              style={[
                styles.profileHeader,
                {
                  borderTopLeftRadius: colors.tokens.radius.sheet,
                  borderTopRightRadius: colors.tokens.radius.sheet,
                  backgroundColor: currentGradient.colors[0],
                },
              ]}
            >
              <ThemedView style={[styles.profileImageContainer, { zIndex: 2 }]}>
                {driverInfo.image || driverInfo.avatar ? (
                  <Image
                    source={{ uri: driverInfo.image || driverInfo.avatar }}
                    style={styles.profileImage}
                  />
                ) : (
                  <ThemedView style={styles.profileAvatar}>
                    <ThemedText
                      style={[styles.profileAvatarText, { color: currentGradient.headerTextColor }]}
                      fontWeight="bold"
                    >
                      {driverInfo.avatarInitials ||
                        driverInfo.name
                          ?.split(/\s+/)
                          .map((part) => part[0])
                          .slice(0, 2)
                          .join("") ||
                        "LD"}
                    </ThemedText>
                  </ThemedView>
                )}
                {(driverInfo as any).platform_verified && (
                  <ThemedView style={styles.verifiedBadge}>
                    <MaterialIcons
                      name="verified"
                      size={28}
                      color={colors.tokens.semantic.success.foreground}
                    />
                  </ThemedView>
                )}
              </ThemedView>
              
              <ThemedText style={[styles.profileName, { color: currentGradient.headerTextColor }]} fontWeight="bold">
                {driverInfo.name || 'Driver Name'}
              </ThemedText>
              {!driverInfo.isFictionalDemo && (
                <ThemedText style={[styles.profileSubtext, { color: currentGradient.headerTextColor, opacity: 0.9 }]} fontWeight="regular">
                  {(driverInfo as any).gender || 'N/A'} • {(driverInfo as any).language || 'en'}
                </ThemedText>
              )}
              
              {/* Rating */}
              <ThemedView style={[styles.ratingContainer, { zIndex: 2 }]}>
                <ThemedView style={styles.starsContainer}>
                  {renderStars(
                    driverInfo.rating ?? driverInfo.totalRating ?? 0,
                    `${currentGradient.headerTextColor}40`
                  )}
                </ThemedView>
                <ThemedText style={[styles.ratingText, { color: currentGradient.headerTextColor }]} fontWeight="bold">
                  {(driverInfo.rating ?? driverInfo.totalRating ?? 0).toFixed(1)}
                </ThemedText>
              </ThemedView>
            </ThemedView>
            <ThemedView
              style={[
                styles.infoSection,
                { borderBottomColor: colors.tokens.border.subtle },
              ]}
            >
              <ThemedText style={styles.sectionTitle} fontWeight="semibold">
                {driverInfo.isFictionalDemo
                  ? "Driver Profile"
                  : "Contact Information"}
              </ThemedText>
              <ThemedView style={styles.infoRow}>
                <Ionicons
                  name={driverInfo.isFictionalDemo ? "information-circle-outline" : "call"}
                  size={20}
                  color={colors.tokens.action.primary}
                />
                <ThemedText style={styles.infoText} fontWeight="regular">
                  {driverInfo.isFictionalDemo
                    ? "Contact details are unavailable for this driver profile."
                    : `${driverInfo.countryCode} ${driverInfo.mobile}`}
                </ThemedText>
              </ThemedView>
            </ThemedView>
            
            {/* Vehicle Details */}
            <ThemedView
              style={[
                styles.infoSection,
                { borderBottomColor: colors.tokens.border.subtle },
              ]}
            >
              <ThemedText style={styles.sectionTitle} fontWeight="semibold">Vehicle Information</ThemedText>
              <ThemedView style={styles.infoRow}>
                <Ionicons name="car" size={20} color={colors.tokens.action.primary} />
                <ThemedView style={styles.vehicleInfoContainer}>
                  <ThemedText style={styles.infoText} fontWeight="regular">
                    {driverInfo.vehicleDetails?.vehicleColor} {driverInfo.vehicleDetails?.vehicleCompany} {driverInfo.vehicleDetails?.vehicleModel}
                  </ThemedText>
                  <ThemedText style={styles.vehicleNumber} fontWeight="medium">
                    {driverInfo.vehicleDetails?.vehicleNum}
                  </ThemedText>
                </ThemedView>
              </ThemedView>
            </ThemedView>
            
            {/* Driver Stats */}
            <ThemedView style={styles.statsContainer}>
              <ThemedView style={styles.statItem}>
                <ThemedText style={styles.statNumber} fontWeight="bold">{(driverInfo as any).totalTrips || 0}</ThemedText>
                <ThemedText style={styles.statLabel} fontWeight="regular">Total Trips</ThemedText>
              </ThemedView>
              <ThemedView
                style={[
                  styles.statDivider,
                  { backgroundColor: colors.tokens.border.subtle },
                ]}
              />
              <ThemedView style={styles.statItem}>
                <ThemedText style={styles.statNumber} fontWeight="bold">{(driverInfo.rating ?? driverInfo.totalRating ?? 0).toFixed(1)}</ThemedText>
                <ThemedText style={styles.statLabel} fontWeight="regular">Rating</ThemedText>
              </ThemedView>
              <ThemedView
                style={[
                  styles.statDivider,
                  { backgroundColor: colors.tokens.border.subtle },
                ]}
              />
              <ThemedView style={styles.statItem}>
                <ThemedText style={styles.statNumber} fontWeight="bold">
                  {(driverInfo as any).joinedOn ? getRelativeTime((driverInfo as any).joinedOn) : 'N/A'}
                </ThemedText>
                <ThemedText style={styles.statLabel} fontWeight="regular">Joined</ThemedText>
              </ThemedView>
            </ThemedView>
            
            {/* Close Button */}
            <TouchableOpacity
              style={[
                styles.closeButton,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.control,
                },
              ]}
              onPress={onClose}
            >
              <ThemedText
                style={[styles.closeButtonText, { color: colors.tokens.text.primary }]}
                fontWeight="medium"
              >
                Close
              </ThemedText>
            </TouchableOpacity>
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.light.white,
    borderRadius: 12,
    padding: 14, // Moderate compression
    marginBottom: 14, // Moderate compression
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, // Fixed opacity
    shadowRadius: 4,
    elevation: 3,
  },
  driverInfoContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  driverImage: {
    width: 46, // Moderate size
    height: 46, // Moderate size
    borderRadius: 23,
    marginRight: 12,
    backgroundColor: Colors.light.gray,
  },
  driverAvatar: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.primary,
  },
  driverAvatarText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.medium,
  },
  driverDetails: {
    flex: 1,
  },
  driverName: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '600',
    color: Colors.light.primary,
    marginBottom: ResponsiveSpacing.tiny,
  },
  vehicleInfo: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    marginBottom: ResponsiveSpacing.tiny,
  },
  driverDemoDetails: {
    marginTop: ResponsiveSpacing.tiny,
    color: Colors.light.secondary_gray,
    fontSize: ResponsiveFontSizes.small,
  },

  actionButtonsContainer: {
    flexDirection: 'column', // Back to vertical for rectangular buttons
    justifyContent: 'center',
    marginLeft: 12,
    gap: 6, // Space between buttons
  },
  actionButton: {
    flexDirection: 'row', // Horizontal layout for icon + text
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.tertiary,
    paddingHorizontal: 12, // Rectangular shape
    paddingVertical: 8,
    borderRadius: 8, // Rectangular with rounded corners
    minWidth: 60, // Ensure some length
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1, // Fixed opacity
    shadowRadius: 2,
    elevation: 2,
  },
  buttonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.small,
    fontWeight: '600',
    marginLeft: 4, // Space between icon and text
  },
  loadingText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.secondary_gray,
    textAlign: 'center',
    padding: 18,
  },
  chatButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: Colors.light.tokens.semantic.error.background,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: Colors.light.tokens.semantic.error.foreground,
    fontSize: ResponsiveFontSizes.small,
    fontWeight: 'bold',
  },
  chevronIcon: {
    marginLeft: 8,
  },
  // Bottom Sheet Styles
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheetContainer: {
    backgroundColor: Colors.light.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: screenHeight * 0.85,
    minHeight: screenHeight * 0.5,
    paddingBottom: 20,
  },
  handleBar: {
    width: 40,
    height: 4,
    backgroundColor: Colors.light.secondary_gray,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  bottomSheetContent: {
    flexGrow: 1,
    minHeight: normalizeHeight(400),
  },
  profileHeader: {
    backgroundColor: Colors.light.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  profileImageContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: Colors.light.white,
  },
  profileAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    borderWidth: 3,
    borderColor: Colors.light.white,
  },
  profileAvatarText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.xlarge,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: Colors.light.white,
    borderRadius: 16,
    padding: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  profileName: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: 'bold',
    color: Colors.light.white,
    marginBottom: 4,
  },
  profileSubtext: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.white,
    opacity: 0.9,
    marginBottom: 16,
  },
  ratingContainer: {
    alignItems: 'center',
  },
  starsContainer: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  ratingText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.white,
    opacity: 0.9,
  },
  infoSection: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  sectionTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoText: {
    fontSize: ResponsiveFontSizes.regular,
    color: Colors.light.text,
    marginLeft: 12,
    flex: 1,
  },
  vehicleInfoContainer: {
    marginLeft: 12,
    flex: 1,
  },
  vehicleNumber: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '600',
    color: Colors.light.primary,
    marginTop: 2,
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 20,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: 'bold',
    color: Colors.light.primary,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.light.liteGray,
    marginHorizontal: 16,
  },
  closeButton: {
    backgroundColor: Colors.light.white,
    marginHorizontal: 20,
    marginTop: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  closeButtonText: {
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '600',
  },
});

export default DriverProfile;