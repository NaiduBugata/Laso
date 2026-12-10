import React, { useState } from "react";
import { View, StyleSheet, ScrollView, TouchableOpacity, Modal, Dimensions, Platform } from "react-native";
import { Image } from "expo-image";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import { Colors } from "@/constants";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useLocalization } from "@/utilities/LocalizationContext";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { Surface, Text } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { useRoute, RouteProp } from "@react-navigation/native";
import { RideData } from "./ride-history";
import { getVehicleCategoryAsset } from "@/assets/vehicleCategoryAssets";
import { useAppTheme } from "@/hooks/useAppTheme";

type RideHistoryDetailsParams = {
  RideHistoryDetails: {
    rideDetails: RideData;
  };
};

const { height: screenHeight } = Dimensions.get("window");

const RideHistoryDetailsScreen = () => {
  const { colors } = useAppTheme();
  const { translations } = useLocalization();
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const route = useRoute<RouteProp<RideHistoryDetailsParams, 'RideHistoryDetails'>>();
  const rideDetails = route.params?.rideDetails;

  // Extract the last 8 characters of ride ID for trip ID
  const tripId = rideDetails?.id ? `#${rideDetails.id.slice(-8)}` : '';

  if (!rideDetails) {
    return (
      <ErrorBoundary>
        <SafeAreaWrapper 
          scrollEnabled={false}
          contentContainerStyle={styles.contentContainer}
        >
          <HeaderWithBack
            title={translations.tripDetails || "Trip Details"}
            titleStyle={styles.stepTitle}
            style={{
              ...styles.headerStyle,
              backgroundColor: colors.tokens.background.surface,
            }}
          />
          <ThemedView style={styles.emptyState}>
              <MaterialIcons
                name="error-outline"
                size={24}
                color={colors.tokens.action.primary}
              />
              <ThemedText style={styles.emptyTitle} fontWeight="medium">
                {translations.noTripDetails || "No Trip Details Available"}
              </ThemedText>
          </ThemedView>
        </SafeAreaWrapper>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        contentContainerStyle={styles.contentContainer}
      >
        <HeaderWithBack
          title={`${translations.tripDetails || "Trip Details"} ${tripId.toUpperCase()}`}
          titleStyle={styles.stepTitle}
          style={{
            ...styles.headerStyle,
            backgroundColor: colors.tokens.background.surface,
          }}
        />
        <ScrollView
          style={[
            styles.scrollView,
            { backgroundColor: colors.tokens.background.canvas },
          ]}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={true}
          bounces={true}
          keyboardShouldPersistTaps="handled"
        >
              {/* Map/Route Image */}
              {/* Optimized Image Component */}
              {rideDetails?.route_path ? (
                <TouchableOpacity 
                  style={[
                    styles.imageContainer,
                    {
                      height: screenHeight * 0.2,
                      backgroundColor: colors.tokens.background.surface,
                      borderRadius: colors.tokens.radius.card,
                    },
                  ]}
                  onPress={() => setImageModalVisible(true)}
                  activeOpacity={0.9}
                >
                  <Image
                    source={{ uri: rideDetails.route_path }}
                    style={styles.image}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={200}
                    recyclingKey={`route-${rideDetails.id}`}
                    priority="normal"
                  />
                </TouchableOpacity>
              ) : null}

              {/* Trip Details */}
              <Surface
                style={[
                  styles.detailsCard,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderRadius: colors.tokens.radius.card,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.sectionTitle,
                    { borderBottomColor: colors.tokens.border.subtle },
                  ]}
                >
                  {translations.tripDetails || "Trip Details"}
                </ThemedText>
                
                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="confirmation-number" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.tripId || "Trip ID"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{tripId.toUpperCase()}</ThemedText>
                </ThemedView>

                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="access-time" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.tripDate || "Trip Date"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.created_on}</ThemedText>
                </ThemedView>

                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="info" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.status || "Status"}</ThemedText>
                  <ThemedView
                    style={[
                      styles.statusBadge,
                      { backgroundColor: getStatusBackground(rideDetails?.status, colors.tokens) },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.statusText,
                        { color: getStatusColor(rideDetails?.status, colors.tokens) },
                      ]}
                      fontWeight="semibold"
                    >
                      {rideDetails?.status}
                    </ThemedText>
                  </ThemedView>
                </ThemedView>

                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="location-on" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.pickup || "Pickup"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.source?.address}</ThemedText>
                </ThemedView>

                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="location-on" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.dropoff || "Drop-off"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.destination?.address}</ThemedText>
                </ThemedView>

                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="payment" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.paymentMode || "Payment Mode"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.payment_mode}</ThemedText>
                </ThemedView>
              </Surface>

              {/* Vehicle Details - Simplified */}
              <Surface
                style={[
                  styles.detailsCard,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderRadius: colors.tokens.radius.card,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.sectionTitle,
                    { borderBottomColor: colors.tokens.border.subtle },
                  ]}
                >
                  {translations.vehicleDetails || "Vehicle Details"}
                </ThemedText>
                <ThemedView style={styles.vehicleContainer}>
                  <Image
                    source={getVehicleCategoryAsset(
                      rideDetails?.vehicle_details?.segment_name,
                      rideDetails?.vehicle_details?.name,
                    )}
                    style={styles.vehicleImage}
                    contentFit="contain"
                  />
                  <ThemedText style={styles.vehicleName}>
                    {rideDetails?.vehicle_details?.segment_name || rideDetails?.vehicle_details?.name}
                  </ThemedText>
                </ThemedView>
              </Surface>

              {/* Fare Details - Enhanced */}
              <Surface
                style={[
                  styles.detailsCard,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderRadius: colors.tokens.radius.card,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.sectionTitle,
                    { borderBottomColor: colors.tokens.border.subtle },
                  ]}
                >
                  {translations.fareDetails || "Fare Details"}
                </ThemedText>
                
                {/* Distance */}
                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="straighten" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.distance || "Distance"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>
                    {rideDetails?.fare_details?.actual_distance_covered || '0'} meters
                  </ThemedText>
                </ThemedView>
                
                {/* Time Taken */}
                <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="timer" size={20} color={colors.tokens.action.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.timeTaken || "Time Taken"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>
                    {rideDetails?.fare_details?.actual_time_taken || '0'} minutes
                  </ThemedText>
                </ThemedView>
                
                {/* Base Fare */}
                {/* <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="account-balance-wallet" size={20} color={Colors.light.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.baseFare || "Base Fare"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.fare_details?.base_fare}</ThemedText>
                </ThemedView> */}
                
                {/* Platform Fee */}
                {/* <ThemedView style={styles.detailsRow}>
                  <MaterialIcons name="receipt" size={20} color={Colors.light.primary} />
                  <ThemedText style={styles.detailsLabel}>{translations.platformFee || "Platform Fee"}</ThemedText>
                  <ThemedText style={styles.detailsValue}>{rideDetails?.fare_details?.platform_fee}</ThemedText>
                </ThemedView>
                 */}
                {/* Total Fare */}
                <ThemedView
                  style={[
                    styles.detailsRow,
                    styles.totalRow,
                    { borderTopColor: colors.tokens.border.subtle },
                  ]}
                >
                  <ThemedText style={styles.totalLabel}>{translations.totalFare || "Total Fare"}</ThemedText>
                  <ThemedText style={styles.totalValue}>{rideDetails?.fare_details?.total_fare}</ThemedText>
                </ThemedView>
              </Surface>
        </ScrollView>

        {/* Route Image Modal */}
          {/* Optimized Modal */}
          <Modal
            visible={imageModalVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setImageModalVisible(false)}
            hardwareAccelerated={true}
          >
            <TouchableOpacity
              style={styles.modalOverlay}
              activeOpacity={1}
              onPress={() => setImageModalVisible(false)}
            >
              <Image
                source={{ uri: rideDetails.route_path }}
                style={styles.modalImage}
                contentFit="contain"
              />
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setImageModalVisible(false)}
              >
                <MaterialIcons name="close" size={24} color="white" />
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

// Helper function to get color based on ride status
const getStatusColor = (
  status: string | undefined,
  tokens: ReturnType<typeof useAppTheme>["colors"]["tokens"],
) => {
  if (!status) return tokens.text.primary;
  
  switch (status.toLowerCase()) {
    case 'completed':
      return tokens.semantic.success.foreground;
    case 'cancelled':
    case 'user cancelled':
      return tokens.semantic.warning.foreground;
    case 'payment failed':
      return tokens.semantic.error.foreground;
    case 'ongoing':
      return tokens.semantic.information.foreground;
    default:
      return tokens.text.primary;
  }
};

const getStatusBackground = (
  status: string | undefined,
  tokens: ReturnType<typeof useAppTheme>["colors"]["tokens"],
) => {
  if (!status) return tokens.background.subtle;

  switch (status.toLowerCase()) {
    case 'completed':
      return tokens.semantic.success.background;
    case 'cancelled':
    case 'user cancelled':
      return tokens.semantic.warning.background;
    case 'payment failed':
      return tokens.semantic.error.background;
    case 'ongoing':
      return tokens.semantic.information.background;
    default:
      return tokens.background.subtle;
  }
};

const styles = StyleSheet.create({
  contentContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    backgroundColor: Colors.light.white,
  },
  stepTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.text,
  },
  headerStyle: {
    backgroundColor: Colors.light.white,
    paddingHorizontal: normalizeWidth(16),
  },
  scrollContent: {
    paddingHorizontal: normalizeWidth(16),
    paddingTop: normalizeHeight(20),
    paddingBottom: normalizeHeight(20),
  },
  imageContainer: {
    width: "100%",
    borderRadius: normalizeWidth(10),
    overflow: "hidden",
    marginBottom: normalizeHeight(20),
    // Using backgroundColor instead of shadows on Android for better performance
    ...(Platform.OS === 'ios' ? {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
    } : {
      elevation: 2,
      backgroundColor: Colors.light.white,
    })
  },
  image: {
    width: "100%",
    height: "100%",
  },
  detailsCard: {
    padding: normalizeWidth(15),
    marginBottom: normalizeHeight(15),
    borderRadius: normalizeWidth(10),
    backgroundColor: Colors.light.white,
    // Using conditional styling for better performance
    ...(Platform.OS === 'ios' ? {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
    } : {
      elevation: 1, // Lower elevation for better performance
    })
  },
  sectionTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "bold",
    color: Colors.light.primary,
    marginBottom: normalizeHeight(15),
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
    paddingBottom: normalizeHeight(5),
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: normalizeHeight(10),
    paddingVertical: normalizeHeight(5),
  },
  detailsLabel: {
    flex: 1,
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    marginLeft: normalizeWidth(10),
  },
  detailsValue: {
    flex: 2,
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
  },
  statusText: {
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.tiny,
    borderRadius: 10,
    alignSelf: "flex-start",
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.light.gray,
    marginTop: normalizeHeight(10),
    paddingTop: normalizeHeight(10),
  },
  totalLabel: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "bold",
    color: Colors.light.primary,
  },
  totalValue: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "bold",
    color: Colors.light.primary,
    textAlign: "right",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalImage: {
    width: "100%",
    height: "80%",
  },
  closeButton: {
    position: 'absolute',
    top: 40,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 20,
    padding: 10,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    marginTop: normalizeHeight(10),
  },
  vehicleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: normalizeHeight(10),
  },
  vehicleImage: {
    width: normalizeWidth(120),
    height: normalizeWidth(80),
    marginBottom: normalizeHeight(10),
  },
  vehicleName: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '600',
    color: Colors.light.text,
  },
});

export default React.memo(RideHistoryDetailsScreen);

