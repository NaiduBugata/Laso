import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

type SourceDestinationProps = {
  sourceAddress: string;
  destinationAddress: string;
};

const SourceDestination: React.FC<SourceDestinationProps> = ({ sourceAddress, destinationAddress }) => {
  return (
    <View style={styles.container}>
      <Text style={styles.sourceDestinationText}>From: {sourceAddress}</Text>
      <Text style={styles.sourceDestinationText}>To: {destinationAddress}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 16,
  },
  sourceDestinationText: {
    fontSize: 14,
    marginBottom: 4,
  },
});

export default React.memo(SourceDestination);
