import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import { ScreenRouteNames } from '@/routes';
import { IMAGES } from '@/assets/images';
import { Colors } from '@/constants/Colors';

// Keep the splash screen visible while we fetch resources
// ExpoSplashScreen.preventAutoHideAsync().catch(console.warn);

function SplashScreen() {
  // Hooks
  const navigation = useNavigation<any>();
  
  // Others
  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.navigate(ScreenRouteNames.GETTING_STARTED);
    }, 1000);
    return () => clearTimeout(timer);
  }, [navigation]);

  // Screen
  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Image
          source={IMAGES.SPLASH_SCREEN}
          transition={0}
          style={styles.logo}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.white,
    flexDirection: 'column',
  },
  logoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logo: {
    width: 280,
    height: 100,
    resizeMode: 'contain',
  },
});


export default SplashScreen