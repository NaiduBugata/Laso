import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

type RideInfoHeaderProps = {
  rideStatus: string;
  fare: string;
  paymentType: string;
};

const RideInfoHeader: React.FC<RideInfoHeaderProps> = ({ rideStatus, fare, paymentType }) => {
  return (
    <View style={styles.headerContainer}>
      <Text style={styles.headerInfo}>Ride Status: {rideStatus}</Text>
      <Text style={styles.fare}>Fare: ₹{fare}</Text>
      <Text style={styles.paymentType}>Payment Type: {paymentType}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    paddingBottom: 16,
  },
  headerInfo: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 8,
  },
  fare: {
    fontSize: 16,
    marginBottom: 8,
  },
  paymentType: {
    fontSize: 16,
    marginBottom: 16,
  },
});

export default React.memo(RideInfoHeader);
