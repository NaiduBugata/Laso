import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface CustomPinProps {
  color: string;
}

const CustomPin: React.FC<CustomPinProps> = ({ color }) => {
  return (
    <View style={styles.container}>
      <Ionicons name="location-sharp" size={30} color={color} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  }
});

export default CustomPin;
