import React from "react";
import { Alert, Linking, StyleSheet, Dimensions } from "react-native";
import { Image } from "expo-image";
import { IMAGES } from "@/assets/images";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import Button from "@/components/Button";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useNavigation } from "@react-navigation/native";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useLocalization } from "@/utilities/LocalizationContext";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { setOnboardingStep } from "@/redux/slice/onboardingSlice";
import { useDispatch, useSelector } from "react-redux";

const { width: screenWidth } = Dimensions.get("window");

const AcceptTermsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const { translations } = useLocalization();
  const socialMedia = useSelector((state: any) => state?.appConfig?.social_media);

  const handleAcceptTerms = () => {
    dispatch(setOnboardingStep("permissions"));
    navigation.navigate(ScreenRouteNames.PERMISSIONS_SCREEN);
  };

  const openPolicyDocument = async (
    key: "terms_condition" | "privacy_policy" | "data_safety",
    label: string,
  ) => {
    const rawUrl = socialMedia?.[key];
    if (typeof rawUrl === "string" && /^https?:\/\//i.test(rawUrl)) {
      try {
        await Linking.openURL(rawUrl);
        return;
      } catch {}
    }
    Alert.alert(
      label || "LASO",
      "This legal policy URL is not yet configured in the bootstrap service. Contact support@laso.bt for a copy.",
    );
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        contentContainerStyle={styles.contentContainer}
        backgroundColor={Colors.light.background}
      >
        <ThemedView style={styles.container}>
          <ThemedView style={styles.ImageView}>
            <ThemedView style={styles.termsImageView}>
              <Image source={IMAGES.TERMS_IMAGE} style={styles.termsImage} />
            </ThemedView>
            <ThemedView style={styles.ellipse}>
              <Image source={IMAGES.ELLIPSE} style={styles.ellipseImage} />
            </ThemedView>
          </ThemedView>
          <ThemedView style={styles.bottomView}>
            <ThemedText 
              style={styles.title} 
              type="title" 
              fontWeight="semibold"
            >
              {translations.findYourWay}
            </ThemedText>
            <Button onPress={handleAcceptTerms}>{translations.acceptTerms}</Button>
            <ThemedText 
              style={styles.description}
            >
              {translations.descriptionPrefix}
              <ThemedText
                style={styles.link}
                onPress={() =>
                  openPolicyDocument("terms_condition", translations.termsAndConditions)
                }
              >
                {translations.termsAndConditions}
              </ThemedText>
              {translations.separator1}
              <ThemedText
                style={styles.link}
                onPress={() =>
                  openPolicyDocument("privacy_policy", translations.privacyPolicy)
                }
              >
                {translations.privacyPolicy}
              </ThemedText>
              {translations.separator2}
              <ThemedText
                style={styles.link}
                onPress={() =>
                  openPolicyDocument("data_safety", translations.dataSafety)
                }
              >
                {translations.dataSafety}
              </ThemedText>
              {translations.descriptionSuffix}
            </ThemedText>
          </ThemedView>
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  contentContainer: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: Colors.light.background,
  },
  ImageView: {
    height: normalizeHeight(300),
  },
  termsImageView: {
    position: "absolute",
    zIndex: 10,
  },
  termsImage: {
    width: screenWidth,
    height: normalizeHeight(300),
    resizeMode: "contain",
  },
  ellipse: {
    position: "absolute",
    zIndex: 12,
    bottom: normalizeHeight(-106),
  },
  ellipseImage: {
    width: screenWidth,
    height: normalizeHeight(180),
    resizeMode: "contain",
  },
  bottomView: {
    justifyContent: "center",
    padding: ResponsiveSpacing.large,
    backgroundColor: Colors.light.white,
    zIndex: 50,
  },
  title: {
    fontSize: ResponsiveFontSizes.title,
    marginBottom: ResponsiveSpacing.large,
    color: Colors.light.text,
    textAlign: "center",
    // ThemedText will handle fontWeight and fontFamily
  },
  description: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    textAlign: "left",
    marginTop: ResponsiveSpacing.small,
    lineHeight: ResponsiveFontSizes.small * 1.4, // Better readability
  },
  link: {
    color: Colors.light.primary,
    textDecorationLine: "underline",
    fontSize: ResponsiveFontSizes.small,
    // ThemedText will handle fontSize and fontFamily
  },
});

export default AcceptTermsScreen;
