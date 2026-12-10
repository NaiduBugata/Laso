import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { Image } from 'expo-image';
import { IMAGES } from '@/assets/images';
import { ThemedText } from '@/components/ThemedText';
import { Colors } from '@/constants/Colors';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';

const AboutScreen = () => {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Image source={IMAGES.MAIN_LOGO} style={styles.logo} contentFit="contain" />
      <ThemedText style={[styles.text, { color: colors.text }]}>About LASO</ThemedText>
      <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
        {LASO_SIMULATION_MODE
          ? 'LASO includes map-based location search, local ride and parcel booking previews, and on-device profile tools.'
          : 'LaSO connects riders, couriers, and fleet partners across Bhutan and India with real-time ride dispatch, parcel logistics, wallet ledger payments, and regional safety support.'}
      </ThemedText>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    padding: 24,
  },
  logo: {
    width: 280,
    height: 100,
    marginBottom: 16,
  },
  text: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.light.text,
  },
  description: {
    marginTop: 12,
    textAlign: 'center',
    color: Colors.light.secondary_gray,
  },
});

export default AboutScreen;