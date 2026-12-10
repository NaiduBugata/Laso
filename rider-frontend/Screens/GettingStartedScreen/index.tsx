import { IMAGES } from '@/assets/images';
import Button from '@/components/Button';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { ScreenRouteNames } from '@/routes';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useLocalization } from '@/utilities/LocalizationContext';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Dimensions, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/hooks/useAppTheme';
import { setOnboardingStep } from '@/redux/slice/onboardingSlice';
import { useDispatch } from 'react-redux';


const { width: screenWidth } = Dimensions.get('window');

// Types
type Slide = {
  title: string;
  description: string;
  image: any;
};




const GettingStartedScreen: React.FC = () => {
  const {translations} = useLocalization();
  const { colors } = useAppTheme();
  // Data
  const slides: Slide[] = [
    {
      title: translations.welcome,
      description: translations.experience,
      image: IMAGES.DAILY_RIDE,
    },
    {
      title: translations.satarkSarthi,
      description: translations.vigilantDrivers,
      image: IMAGES.GETTING_STARTED_2,
    },
  ];

  // Hooks
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const [currentSlide, setCurrentSlide] = useState(0);
//   const {
//     initializeLocationServices
//   } = useLocation();
//   useEffect(() => {
//     initializeLocationServices();
// }, [])
  // Function handlers
  const handleNext = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    } else {
      dispatch(setOnboardingStep("terms"));
      navigation.navigate(ScreenRouteNames.ACCEPT_TERMS);
    }
  };

  const handleGettingStarted = () => {
    dispatch(setOnboardingStep("terms"));
    navigation.navigate(ScreenRouteNames.ACCEPT_TERMS);
  };

  const handleSkip = () => {
    dispatch(setOnboardingStep("terms"));
    navigation.navigate(ScreenRouteNames.ACCEPT_TERMS);
  };

  // Screen
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <TouchableOpacity
          style={[
            styles.skipButton,
            { backgroundColor: colors.tokens.action.primary },
            { borderRadius: colors.tokens.radius.control },
          ]}
          onPress={handleSkip}
        >
          <ThemedText
            style={[
              styles.skipButtonText,
              { color: colors.tokens.action.onPrimary },
            ]}
          >
            {translations.skip}
          </ThemedText>
        </TouchableOpacity>
        <Image
          source={IMAGES.MAIN_LOGO}
          style={styles.brandLogo}
          contentFit="contain"
        />

      <ThemedView style={styles.contentContainer}>
        <Image source={slides[currentSlide].image} style={styles.image} />
        <ThemedText 
          style={styles.title} 
          type="title" 
          fontWeight="semibold"
        >
          {slides[currentSlide].title}
        </ThemedText>
        <ThemedText 
          style={styles.description} 
          type="default" 
        >
          {slides[currentSlide].description}
        </ThemedText>
      </ThemedView>

      <ThemedView style={styles.sliderNavigation}>
        {slides.map((_, index) => (
          <ThemedView
            key={index}
            style={[
              styles.paginationDot,
              index === currentSlide && styles.activeDot,
              {
                backgroundColor: index === currentSlide
                  ? colors.tokens.action.primary
                  : colors.tokens.background.surface,
                borderColor: colors.tokens.border.control,
              },
            ]}
          />
        ))}
      </ThemedView>
      {currentSlide === slides.length - 1 ? (
        <ThemedView style={styles.getStartContainer}>
        <Button mode='contained' onPress={handleGettingStarted}>
          {translations.getStarted}
        </Button>
        </ThemedView>
      ) : (
        <ThemedView style={styles.buttonContainer}>
          <TouchableOpacity
            style={[
              styles.arrowButton,
              { backgroundColor: colors.tokens.action.primary },
            ]}
            onPress={handleNext}
          >
            <Ionicons name="arrow-forward" size={24} color={colors.tokens.action.onPrimary} />
          </TouchableOpacity>
        </ThemedView>
      )}
      </ThemedView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  skipButton: {
    position: 'absolute',
    top: ResponsiveSpacing.large, // Safe area aware positioning
    right: ResponsiveSpacing.large,
    backgroundColor: Colors.light.primary,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingVertical: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.small,
    zIndex: 1000, // Ensure button is above other elements
    elevation: 5, // Android shadow/elevation
    shadowColor: '#000', // iOS shadow
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  brandLogo: {
    position: "absolute",
    top: ResponsiveSpacing.large,
    left: ResponsiveSpacing.large,
    width: normalizeWidth(120),
    height: normalizeHeight(46),
    zIndex: 1000,
  },
  skipButtonText: {
    color: Colors.light.white,
    fontSize: ResponsiveFontSizes.small,
    fontWeight: '600', // Make text more visible
  },
  contentContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: ResponsiveSpacing.large,
    height: '75%',
  },
  title: {
    fontSize: ResponsiveFontSizes.title,
    fontWeight: 'bold',
    marginBottom: ResponsiveSpacing.small,
    textAlign: 'center',
  },
  description: {
    fontSize: ResponsiveFontSizes.medium,
    textAlign: 'center',
    marginBottom: ResponsiveSpacing.large,
  },
  image: {
    width: normalizeWidth(screenWidth - 40),
    height: normalizeHeight(screenWidth - 40),
    resizeMode: 'contain',
    marginBottom: ResponsiveSpacing.large,
    marginTop: ResponsiveSpacing.huge + ResponsiveSpacing.xlarge, // ~80px responsive
  },
  sliderNavigation: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: ResponsiveSpacing.large,
  },
  paginationDot: {
    width: ResponsiveSpacing.small,
    height: ResponsiveSpacing.small,
    borderRadius: ResponsiveSpacing.tiny,
    borderWidth: 1,
    borderColor: Colors.light.secondary_gray,
    backgroundColor: Colors.light.white,
    marginHorizontal: ResponsiveSpacing.tiny,
  },
  activeDot: {
    width: normalizeWidth(50),
    backgroundColor: Colors.light.gray,
  },
  getStartContainer: {
    paddingHorizontal: ResponsiveSpacing.large,
    paddingTop: ResponsiveSpacing.huge + ResponsiveSpacing.xxlarge, // ~70px responsive
    marginBottom: ResponsiveSpacing.xxlarge,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    paddingHorizontal: ResponsiveSpacing.large,
    paddingTop: ResponsiveSpacing.huge + ResponsiveSpacing.xxlarge, // ~70px responsive
    marginBottom: ResponsiveSpacing.xxlarge,
  },

  arrowButton: {
    backgroundColor: Colors.light.primary,
    padding: ResponsiveSpacing.medium,
    borderRadius: normalizeWidth(50),
    alignItems: 'center',
    justifyContent: 'center',
  },
});


export default GettingStartedScreen;