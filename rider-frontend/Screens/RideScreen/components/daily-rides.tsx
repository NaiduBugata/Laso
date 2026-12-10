import { Logger } from '@/utilities/utilityFunctions';
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import React from "react";
import { Image } from "expo-image";
import { Colors } from "@/constants";
import {
  SkeletonCircle,
  SkeletonRectangle,
} from "@/utilities/skeleton/skeleton";
import { getVehicleCategoryAsset } from "@/assets/vehicleCategoryAssets";
import { useAppTheme } from "@/hooks/useAppTheme";

export default function DailyRides({
  cabTypes,
  selectedCabType,
  setSelectedCabType,
}) {
  const { colors } = useAppTheme();
  // Logger.log("DailyRides component received props:", {
  //   cabTypes: Array.isArray(cabTypes)
  //     ? `Array with ${cabTypes.length} items`
  //     : cabTypes,
  //   selectedCabType: selectedCabType
  //     ? `Selected: ${selectedCabType.taxiname || selectedCabType.segment_id}`
  //     : "null",
  // });

  return (
    <>
      {cabTypes?.length === 0 ? (
        <View>
          {Array(4)
            .fill(0)
            .map((_, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.cabTypeContainer,
                  {
                    backgroundColor: colors.tokens.background.surface,
                    borderColor: colors.tokens.border.subtle,
                  },
                ]}
              >
                <SkeletonCircle
                  width={40}
                  borderRadius={50}
                  style={styles.cabs}
                />
                <View style={styles.cabTypeColumn}>
                  <SkeletonRectangle width={150} height={20} />
                  <View style={styles.row}>
                    <SkeletonRectangle
                      width={80}
                      height={10}
                      style={{ marginTop: 10 }}
                    />
                    <SkeletonRectangle
                      width={8}
                      height={8}
                      borderRadius={50}
                      style={{ marginTop: 10, marginHorizontal: 5 }}
                    />
                    <SkeletonRectangle
                      width={50}
                      height={10}
                      style={{ marginTop: 10 }}
                    />
                  </View>
                </View>
                <View style={styles.column}>
                  <SkeletonRectangle width={50} height={20} />
                  <SkeletonRectangle
                    width={50}
                    height={10}
                    style={{ marginTop: 10 }}
                  />
                </View>
              </TouchableOpacity>
            ))}
        </View>
      ) : (
        <View>
          {cabTypes.map((cab) => (
            <TouchableOpacity
              key={cab?.segment_id}
              onPress={() => setSelectedCabType(cab)}
              style={[
                styles.cabTypeContainer,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.subtle,
                },
                selectedCabType?.segment_id === cab?.segment_id && {
                  backgroundColor: colors.tokens.selection.background,
                  borderColor: colors.tokens.action.primary,
                },
              ]}
            >
              <Image source={getVehicleCategoryAsset(cab.segment_id, cab.taxiname)} style={styles.cabs} />
              <View style={styles.cabTypeColumn}>
                <Text style={[styles.cabType, { color: colors.tokens.text.primary }]}>{cab.taxiname}</Text>
                <View style={styles.row}>
                  <Text style={[styles.eta, { color: colors.tokens.text.secondary }]}>{cab.duration}</Text>
                  <Text style={[styles.dot, { color: colors.tokens.text.secondary }]}>•</Text>
                  <Text style={[styles.cabETA, { color: colors.tokens.text.secondary }]}>{cab.distance}</Text>
                </View>
              </View>
              <View style={styles.column}>
                <Text style={[styles.fare, { color: colors.tokens.action.primary }]}>₹ {cab.estimated_total_fare}</Text>
                <Text style={[styles.discountFare, { color: colors.tokens.text.secondary }]}>
                  ₹ {(cab.estimated_total_fare * 1.1).toFixed(2)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  cabTypeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: Colors.light.gray,
    marginBottom: 10,
    borderRadius: 10,
  },
  selectedCabType: {
    borderWidth: 2,
    borderColor: Colors.light.primary,
    backgroundColor: Colors.light.white,
  },
  cabs: {
    width: 50, // Adjust width as needed
    height: 50, // Adjust height as needed
    resizeMode: "contain", // Ensure the image fits well
  },
  cabType: {
    fontSize: 18,
    fontWeight: "bold",
  },
  cabTypeColumn: {
    flex: 2,
    marginLeft: 10,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row", // Align items in a row
    // alignItems: 'center',  // Center the items vertically
  },
  dot: {
    marginHorizontal: 5, // Add some space around the dot
    fontSize: 18, // Adjust size as needed
  },
  eta: {
    fontSize: 14,
    textAlign: "center", // Center text
  },
  cabETA: {
    fontSize: 14,
    textAlign: "center", // Center text
  },
  fare: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.light.primary,
    textAlign: "center", // Center text
  },
  discountFare: {
    fontSize: 16,
    color: Colors.light.secondary_gray,
    textAlign: "center", // Center text
    textDecorationLine: "line-through", // Add strikethrough to indicate original price
  },
  column: {
    flex: 1,
  },
});
