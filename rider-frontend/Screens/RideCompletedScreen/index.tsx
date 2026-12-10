import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Button from "@/components/Button";
import { Colors } from "@/constants";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import {
  setDestinationLocationSelectionType,
  setDropLocation,
  setPickupLocation,
  setSourceLocationSelectionType,
} from "@/redux/slice/locationSlice";
import { setActiveRide } from "@/redux/slice/RideSlice";
import { ScreenRouteNames } from "@/routes";
import { SF, SH, SW } from "@/utilities/fontScaling";
import { Logger } from '@/utilities/utilityFunctions';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity
} from "react-native";
import { useDispatch } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IMAGES } from "../../assets/images";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { postReq } from "@/config/apiService";
import { formatZoneMoney } from "@/utils/money";
import { useAppTheme } from "@/hooks/useAppTheme";

const RideCompletedScreen = () => {
  // Constants
  const {
    params: { rideInfo },
  } = useRoute<any>();
  const paymentImage = IMAGES.CASH;
  
  // State
  const [rating, setRating] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Hooks
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  
  // Prevent back navigation (handle hardware back button and gestures)
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        Logger.log("Back navigation attempted from RideCompletedScreen, redirecting to Home");
        // Navigate to the main app and reset to the home tab
        navigation.reset({
          index: 0,
          routes: [{
            name: ScreenRouteNames.MAIN_APP,
          }],
        });
        return true; // Prevent default back action
      };

      // Add back button listener
      const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);

      // Clean up the listener when component unmounts
      return () => backHandler.remove();
    }, [navigation])
  );
  
  // Logger.log("rideInfo", rideInfo);
  // Function handlers
  const submitReview = async () => {
    if (!rating) return true;
    try {
      setIsSubmitting(true);
      const rideId = String(rideInfo?.id || rideInfo?._id || "");
      if (LASO_SIMULATION_MODE) {
        LocalSimulationService.saveRideReview(rideId, rating);
      } else if (rideId) {
        await postReq({
          url: "consumer/review-ride",
          data: { rideId, rating },
        });
      }
      return true;
    } catch (error) {
      Logger.error("Error submitting review:", error);
      Alert.alert("Rating not saved", error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const handleButtonPress = async () => {
    const reviewSubmitted = await submitReview();
    
    if (reviewSubmitted) {
      dispatch(setSourceLocationSelectionType({ type: null }));
      dispatch(setPickupLocation({ pickupLocation: null }));
      dispatch(setDropLocation({ dropLocation: null }));
      dispatch(setDestinationLocationSelectionType({ type: null }));
      dispatch(setActiveRide({ activeRide: null }));
      
      // Navigate to the main app and reset to the home tab
      navigation.reset({
        index: 0,
        routes: [{
          name: ScreenRouteNames.MAIN_APP,
        }],
      });
    }
  };

  const handleMakePayment = () => {
    if (LASO_SIMULATION_MODE) {
      Alert.alert(
        "Demo payment",
        "This local app records the completed ride but does not process a real payment.",
        [{ text: "Continue", onPress: () => void handleButtonPress() }],
      );
      return;
    }
    void handleButtonPress();
  };
  
  const handleRating = (selectedRating: number) => {
    setRating(selectedRating);
  };

  // Screen
  return (
    <SafeAreaWrapper
      scrollEnabled={false}
      keyboardShouldPersistTaps="handled"
      style={{ ...styles.safeArea, backgroundColor: colors.tokens.background.canvas }}
    >
    
      {/* Scrollable Content */}
      <ScrollView
        style={[styles.scrollView, { backgroundColor: colors.tokens.background.canvas }]}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(ResponsiveSpacing.xlarge, insets.bottom + ResponsiveSpacing.small) }]}
        showsVerticalScrollIndicator={false}
        bounces={true}
        scrollEnabled={true}
      >
        <ThemedView
          style={[
            styles.container,
            { backgroundColor: colors.tokens.background.canvas },
          ]}
        >
        {/* Prominent Fare Display */}
        <ThemedView
          style={[
            styles.fareHighlightContainer,
            { backgroundColor: colors.tokens.brand.navy },
          ]}
        >
          <ThemedText style={[styles.fareLabel, { color: "#FFFFFF" }]} fontWeight="medium">Total fare</ThemedText>
          <ThemedText style={[styles.fareAmount, { color: "#FFFFFF" }]} fontWeight="bold">
            {formatZoneMoney(
              Number(rideInfo?.fare?.totalFare ?? rideInfo?.fare?.total ?? rideInfo?.fareEstimate?.estimated_total_fare ?? 0),
              rideInfo?.currencyCode || "BTN",
            )}
          </ThemedText>
        </ThemedView>

        <ThemedView style={styles.arrivalHeading}>
          <ThemedText
            style={[styles.arrivalTitle, { color: colors.tokens.text.primary }]}
            fontWeight="semibold"
          >
            You&apos;ve arrived.
          </ThemedText>
          <ThemedText style={{ color: colors.tokens.text.secondary }}>
            Thanks for riding with LaSO.
          </ThemedText>
        </ThemedView>
        
        <ThemedView
          style={[
            styles.addressContainer,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
        >
          <ThemedView style={styles.iconColumn}>
            <ThemedView style={styles.circleContainer}>
              <ThemedView style={[styles.circle, styles.topCircle]}>
                <ThemedView style={styles.innerTopCircle} />
              </ThemedView>
              <ThemedView style={styles.line} />
              <ThemedView style={[styles.circle, styles.bottomCircle]}>
                <ThemedView style={styles.innerCircle} />
              </ThemedView>
            </ThemedView>
          </ThemedView>
          <ThemedView style={styles.addressInfoContainer}>
            <ThemedText style={styles.addressInfo} fontWeight="regular">{rideInfo?.source?.address}</ThemedText>
            <ThemedText style={styles.addressInfo} fontWeight="regular">
              {rideInfo?.destination?.address}
            </ThemedText>
          </ThemedView>
        </ThemedView>
        <ThemedView
          style={[
            styles.sectionContainer,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
        >
          <ThemedView style={styles.ratingContainer}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity key={star} onPress={() => handleRating(star)}>
                <Ionicons
                  name={rating && rating >= star ? "star" : "star-outline"}
                  size={30}
                  color={
                    rating && rating >= star
                      ? "#FFD700"
                      : colors.tokens.action.primary
                  }
                  style={styles.starIcon}
                />
              </TouchableOpacity>
            ))}
          </ThemedView>
          <ThemedText
            style={[styles.ratingText, { color: colors.tokens.text.secondary }]}
            fontWeight="medium"
          >
            {rating ? `You rated this ride ${rating} ${rating === 1 ? 'star' : 'stars'}` : "Please rate your ride"}
          </ThemedText>
        </ThemedView>
        <ThemedView
          style={[
            styles.sectionContainer,
            {
              backgroundColor: colors.tokens.background.surface,
              borderColor: colors.tokens.border.subtle,
            },
          ]}
        >
          <ThemedText
            style={[styles.sectionTitle, { color: colors.tokens.text.primary }]}
            fontWeight="semibold"
          >
            Ride Details
          </ThemedText>
          <ThemedView
            style={[
              styles.detailCard,
              {
                backgroundColor: colors.tokens.background.subtle,
                borderColor: colors.tokens.border.subtle,
              },
            ]}
          >
            <ThemedView style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: colors.tokens.text.secondary }]} fontWeight="medium">Ride ID:</ThemedText>
              <ThemedText style={[styles.detailValue, { color: colors.tokens.text.primary }]} fontWeight="regular">#{(rideInfo?.id || rideInfo?._id || 'N/A').slice(0, 8)}</ThemedText>
            </ThemedView>
                          <ThemedView style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: colors.tokens.text.secondary }]} fontWeight="medium">Distance:</ThemedText>
                <ThemedText style={[styles.detailValue, { color: colors.tokens.text.primary }]} fontWeight="regular">
                  {(() => {
                    const actualDistance = rideInfo?.fare?.actualDistance;
                    return actualDistance !== undefined && actualDistance !== null
                      ? actualDistance
                      : `Approx. ${rideInfo?.fareEstimate?.estimated_total_distance || 'N/A'}`;
                  })()}
                </ThemedText>
              </ThemedView>
            <ThemedView style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: colors.tokens.text.secondary }]} fontWeight="medium">Duration:</ThemedText>
              <ThemedText style={[styles.detailValue, { color: colors.tokens.text.primary }]} fontWeight="regular">
                {rideInfo?.fare?.actualDuration ?? `Approx. ${rideInfo?.fareEstimate?.estimated_total_time || 'N/A'}`}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: colors.tokens.text.secondary }]} fontWeight="medium">Total fare:</ThemedText>
              <ThemedText style={[styles.detailValue, { color: colors.tokens.text.primary }]} fontWeight="regular">
                {formatZoneMoney(
                  Number(rideInfo?.fare?.totalFare ?? rideInfo?.fare?.total ?? rideInfo?.fareEstimate?.estimated_total_fare ?? 0),
                  rideInfo?.currencyCode || "BTN",
                )}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>
        
        {/* Payment summary moved to top of screen */}
        <Button
          onPress={handleMakePayment}
          disabled={isSubmitting}
          loading={isSubmitting}
          style={[
            styles.buttonContainer,
            { backgroundColor: colors.tokens.action.primary },
          ]}
        >
          Make payment
        </Button>
        </ThemedView>
      </ScrollView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  container: {
    backgroundColor: Colors.light.white,
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
    gap: ResponsiveSpacing.large,
  },
  Header: {
    backgroundColor: Colors.light.white,
    paddingTop: ResponsiveSpacing.small,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
    paddingVertical: ResponsiveSpacing.large,
  },
  // backButton: {
  //   borderWidth: 1,
  //   borderColor: Colors.light.primary,
  //   borderRadius: 10,
  //   padding: 5,
  //   backgroundColor: Colors.light.white,
  //   position: 'absolute',
  //   top: 35,
  //   left: 10,
  // },
  addressContainer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: ResponsiveSpacing.medium,
    borderRadius: normalizeWidth(16),
    borderWidth: 1,
    paddingVertical: ResponsiveSpacing.medium,
  },
  iconColumn: {
    alignItems: "center",
    justifyContent: "center",
  },
  circleContainer: {
    alignItems: "center",
  },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.light.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  topCircle: {
    backgroundColor: Colors.light.lightBlack,
    height: 26,
    width: 18,
    borderRadius: 30,
    padding: 5,
    justifyContent: "flex-end",
  },
  innerTopCircle: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.light.white,
  },
  line: {
    width: 2,
    height: 8,
    backgroundColor: Colors.light.primary,
  },
  bottomCircle: {
    backgroundColor: Colors.light.white,
    height: 26,
    width: 18,
    borderRadius: 30,
    borderColor: Colors.light.gray,
    padding: 5,
    justifyContent: "flex-start",
  },
  innerCircle: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.light.lightBlack,
  },
  addressInfoContainer: {
    flex: 1,
    gap: 14,
    justifyContent: "center",
    paddingRight: ResponsiveSpacing.small,
  },
  addressInfo: {
    fontWeight: "400",
    fontSize: ResponsiveFontSizes.regular,
    flexWrap: "wrap",
    flexShrink: 1,
  },
  fareContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  fareName: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "400",
  },
  fare: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "400",
  },
  sectionContainer: {
    backgroundColor: Colors.light.white,
    borderRadius: normalizeWidth(10),
    padding: ResponsiveSpacing.small,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
  },
  arrivalHeading: {
    marginTop: -ResponsiveSpacing.small,
  },
  arrivalTitle: {
    fontSize: ResponsiveFontSizes.large,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: '600',
    color: Colors.light.text,
  },
  detailCard: {
    backgroundColor: Colors.light.background,
    borderRadius: normalizeWidth(8),
    padding: ResponsiveSpacing.medium,
    borderWidth: 1,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: ResponsiveSpacing.small,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  detailLabel: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.secondary_gray,
  },
  detailValue: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: '500',
    color: Colors.light.text,
  },
  totalLabel: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: '600',
    color: Colors.light.text,
  },
  totalValue: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: '700',
    color: Colors.light.primary,
  },
  ratingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: ResponsiveSpacing.small,
  },
  starIcon: {
    marginHorizontal: ResponsiveSpacing.small,
  },
  ratingText: {
    fontSize: ResponsiveFontSizes.medium,
    textAlign: 'center',
    color: Colors.light.secondary_gray,
    marginTop: ResponsiveSpacing.small,
  },
  buttonContainer: {
    backgroundColor: Colors.light.primary,
    padding: ResponsiveSpacing.medium,
    borderRadius: normalizeWidth(15),
    marginVertical: ResponsiveSpacing.medium,
    alignItems: "center",
  },
  buttonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "bold",
  },
  // Fare highlight styles
  fareHighlightContainer: {
    backgroundColor: Colors.light.primary,
    borderRadius: normalizeWidth(15),
    padding: ResponsiveSpacing.large,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  fareLabel: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.large,
    fontWeight: '600',
    marginBottom: ResponsiveSpacing.tiny,
  },
  fareAmount: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.xxlarge,
    fontWeight: 'bold',
    marginVertical: ResponsiveSpacing.tiny,
  },
});

export default RideCompletedScreen;
