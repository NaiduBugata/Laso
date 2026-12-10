import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import React from "react";
import { Image } from "expo-image";
import { Colors } from "@/constants";
import {
  SkeletonCircle,
  SkeletonRectangle,
} from "@/utilities/skeleton/skeleton";
import { getVehicleCategoryAsset } from "@/assets/vehicleCategoryAssets";

export default function PoolRides({
  cabTypes,
  selectedCabType,
  setSelectedCabType,
}) {
  return (
    <>
      {cabTypes?.length === 0 ? (
        <View>
          {Array(4)
            .fill(0)
            .map((_, index) => (
              <TouchableOpacity key={index} style={styles.cabTypeContainer}>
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
          {cabTypes.map((cab) => {
            return (
              <TouchableOpacity
                key={cab?.segment_id}
                onPress={() => setSelectedCabType(cab)}
                style={[
                  styles.cabTypeContainer,
                  selectedCabType?.segment_id === cab?.segment_id &&
                    styles.selectedCabType,
                ]}
              >
                <Image source={getVehicleCategoryAsset(cab.segment_id, cab.taxiname)} style={styles.cabs} />
                <View style={styles.cabTypeColumn}>
                  <Text style={styles.cabType}>{cab.taxiname}</Text>
                  <View style={styles.row}>
                    <Text style={styles.eta}>{cab.duration}</Text>
                    <Text style={styles.dot}>•</Text>
                    <Text style={styles.cabETA}>{cab.distance}</Text>
                  </View>
                </View>
                <View style={styles.column}>
                  <Text style={styles.fare}>₹ {cab.estimated_total_fare}</Text>
                  <Text style={styles.discountFare}>
                    ₹ {(cab.estimated_total_fare * 1.1).toFixed(2)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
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
