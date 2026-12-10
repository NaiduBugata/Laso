import { Logger } from '@/utilities/utilityFunctions';
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useNavigation } from "@react-navigation/native";
import React from "react";
import {
  Dimensions,
  Image,
  StyleSheet,
  View,
  TouchableOpacity,
} from "react-native";
import { Surface, Text } from "react-native-paper";
import { RideData } from "../ride-history";
import { getVehicleCategoryAsset } from "@/assets/vehicleCategoryAssets";
import { useAppTheme } from "@/hooks/useAppTheme";

interface HistoryProps {
  rideData: RideData;
}

const screenHeight = Dimensions.get("window").height;

const History: React.FC<HistoryProps> = ({ rideData }) => {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();

  const handleNavigation = () => {
    navigation.navigate(ScreenRouteNames?.RIDE_HISTORY_DETAILS_SCREEN, {
      rideDetails: rideData,
    });
  };

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={handleNavigation}
      delayPressIn={150}
    >
      <Surface
        style={[
          styles.container,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.subtle,
            borderRadius: colors.tokens.radius.card,
          },
        ]}
        elevation={1}
        mode="flat"
      >
        {/* Top Row - Route Image */}
        {rideData?.route_path ? (
          <ThemedView
            style={[styles.imageContainer, { height: screenHeight * 0.17 }]}
          >
            <Image
              source={{
                uri: rideData.route_path,
              }}
              style={styles.image}
              resizeMode="cover"
              onError={(error) =>
                Logger.log("Image failed to load", error.nativeEvent.error)
              }
            />
          </ThemedView>
        ) : null}
        {/* Bottom Row - Address and Fare Details */}
        <ThemedView style={styles.detailsContainer}>
          <ThemedView style={styles.rideHistoryImageContainer}>
            <Image
              source={getVehicleCategoryAsset(
                rideData?.vehicle_details?.segment_name,
                rideData?.vehicle_details?.name,
              )}
              style={styles.rideHistoryImage}
              resizeMode="contain"
            />
          </ThemedView>
          {/* Left Part - Addresses and Ride Details */}
          <ThemedView style={styles.addressContainer}>
            <ThemedView style={styles.inputContainer}>
              <ThemedText
                numberOfLines={2}
                ellipsizeMode="tail"
                style={styles.addressText}
                fontWeight="medium"
              >
                {rideData?.destination?.address}
              </ThemedText>
              <ThemedText style={styles.statusChip} fontWeight="regular">{rideData?.created_on} </ThemedText>
              <ThemedText style={styles.statusChip} fontWeight="regular">{rideData?.status} </ThemedText>
            </ThemedView>
          </ThemedView>
          {/* Right Part - Status and Fare Details */}
          <ThemedView style={styles.fareContainer}>
            <ThemedText style={styles.fareAmount} fontWeight="semibold">
              {rideData?.fare_details?.total_fare}
            </ThemedText>
          </ThemedView>
        </ThemedView>
      </Surface>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.white,
    marginBottom: ResponsiveSpacing.medium,
    borderWidth: 1,
    borderColor: Colors.light.primary,
    borderRadius: 10,
    overflow: "hidden",
  },
  imageContainer: {
    width: "100%",
    backgroundColor: Colors.light.primary,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  detailsContainer: {
    flex: 1,
    flexDirection: "row",
    paddingBottom: ResponsiveSpacing.tiny,
  },
  addressContainer: {
    flex: 3,
    paddingTop: ResponsiveSpacing.tiny,
    backgroundColor: Colors.light.background,
  },
  fareContainer: {
    flex: 1,
    paddingTop: ResponsiveSpacing.tiny,
    backgroundColor: Colors.light.background,
    paddingRight: 10,
    alignItems: "flex-end",
  },
  rideSelectionContainer: {
    flexDirection: "row",
    paddingLeft: ResponsiveSpacing.tiny,
  },
  iconColumn: {
    alignItems: "center",
    justifyContent: "center",
  },
  inputContainer: {
    paddingHorizontal: 10,
    marginBottom: 5,
    marginTop: 5,
  },
  addressText: {
    flex: 1, // This ensures the text takes up available space but respects numberOfLines
    fontSize: ResponsiveFontSizes.regular,
    fontWeight: "bold",
    lineHeight: ResponsiveFontSizes.regular * 1.4,
  },
  fareAmount: {
    textAlign: "center",
    marginTop: 8,
    color: Colors.light.primary,
    fontWeight: "bold",
  },
  statusChip: {
    marginVertical: 5,
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
  },
  rideHistoryImage: {
    width: normalizeWidth(70),
    height: normalizeWidth(80),
    resizeMode: "contain",
  },
  rideHistoryImageContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default History;
