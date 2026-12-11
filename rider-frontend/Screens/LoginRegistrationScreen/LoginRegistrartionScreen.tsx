import Button from "@/components/Button";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants/Colors";
import { ScreenRouteNames } from "@/routes";
import { useToast } from "@/utilities";
import { useLocalization } from "@/utilities/LocalizationContext";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useNavigation } from '@react-navigation/native';
import React, { useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import HeaderWithBack from "../../components/Header";
import { Image } from "expo-image";
import { IMAGES } from "@/assets/images";
import InternationalPhoneInput from "@/components/InternationalPhoneInput";
import { postReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import {
  DEFAULT_COUNTRY_ISO2,
  getMaxDigitsForCountry,
  RIDER_AUTH_COUNTRIES,
  validateRiderAuthPhone,
} from "@/src/services/phone/countryPhoneService";

const LoginRegistrationScreen = () => {

  // Hooks
  const navigation = useNavigation<any>();
  const [inputValue, setInputValue] = useState<string>("");
  const [countryIso2, setCountryIso2] = useState(DEFAULT_COUNTRY_ISO2);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { mode: colorScheme, colors } = useAppTheme();
  const { showToast } = useToast();
  const { translations } = useLocalization();

  function handleInputValue(phoneNumber: string) {
    setInputValue(phoneNumber);
  }

  function handleCountryChange(iso: string) {
    const nextIso = iso === "IN" ? "IN" : "BT";
    setCountryIso2(nextIso);
    const limit = getMaxDigitsForCountry(nextIso);
    if (limit) {
      setInputValue((prev) => prev.replace(/\D/g, "").slice(0, limit));
    }
  }

  const handleNext = async () => {
    if (isSubmitting) return;
    const result = validateRiderAuthPhone(inputValue, countryIso2);
    if (!result.valid) {
      const message =
        result.reason === "invalid-in"
          ? translations.invalidIndiaPhone ||
            "Enter a valid 10-digit Indian mobile number."
          : translations.invalidBhutanPhone ||
            "Enter a valid 8-digit Bhutan mobile number.";
      showToast("warn", message);
      return;
    }

    Keyboard.dismiss();
    let resendAfterSeconds = 30;
    if (!LASO_SIMULATION_MODE) {
      setIsSubmitting(true);
      try {
        const resp = await postReq({
          url: "auth/otp/send",
          data: {
            phone: result.e164,
            countryCode: result.countryIso2,
            purpose: "login",
          },
        });
        if (typeof resp?.resendAfterSeconds === "number") {
          resendAfterSeconds = resp.resendAfterSeconds;
        }
        if (resp?.devOtp) {
          showToast("info", `Dev OTP: ${resp.devOtp}`);
        } else {
          showToast("success", "6-digit verification code sent.");
        }
      } catch (err: any) {
        showToast("error", err?.message || "Failed to send verification code.");
        setIsSubmitting(false);
        return;
      } finally {
        setIsSubmitting(false);
      }
    }

    navigation.navigate(ScreenRouteNames.OTP_VERIFICATION, {
      phoneNumber: result.e164,
      countryCode: result.countryCode,
      countryIso2: result.countryIso2,
      resendAfterSeconds,
    });
  };

  const handleRegistration = () => {
    navigation.navigate(ScreenRouteNames.USER_REGISTRATION, { countryIso2 });
  };

  // Screen
  return (
    <SafeAreaWrapper scrollEnabled={false} backgroundColor={colors.background}>
      <StatusBar backgroundColor={colors.background} barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.keyboardAvoidingView, { backgroundColor: colors.background }]}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 20}
      >
        <HeaderWithBack />
        
        <ScrollView 
          style={styles.content} 
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Image source={IMAGES.MAIN_LOGO} style={styles.brandLogo} contentFit="contain" />
          <ThemedText 
            style={styles.heading}
            type="title"
            fontWeight="semibold"
          >
            {translations.phoneVerificationTitle || "Login"}
          </ThemedText>
          <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
            {translations.enterPhoneDescription ||
              "Enter your mobile number to receive a 6-digit OTP verification code."}
          </ThemedText>

          <ThemedView style={[styles.phoneInputContainer, { backgroundColor: colors.background }]}>
            <InternationalPhoneInput
              value={inputValue}
              countryIso2={countryIso2}
              onChangeText={handleInputValue}
              onCountryChange={handleCountryChange}
              allowedIsoCodes={RIDER_AUTH_COUNTRIES}
              placeholder={translations.mobileNumber || translations.enterPhone}
            />
          </ThemedView>
        </ScrollView>

        {/* Next Button - positioned at the bottom but above keyboard */}
        <ThemedView style={[styles.buttonContainer, { backgroundColor: colors.background }]}>
          <Button onPress={handleNext} loading={isSubmitting} disabled={isSubmitting}>
            {isSubmitting ? (translations.loading || "Sending OTP...") : "Send OTP"}
          </Button>
          <Button mode="outlined" onPress={handleRegistration} style={styles.getStartedButton}>
            Get Started
          </Button>
        </ThemedView>
      </KeyboardAvoidingView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.white,
  },
  keyboardAvoidingView: {
    flex: 1,
    padding: ResponsiveSpacing.large,
    backgroundColor: Colors.light.white,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heading: {
    fontSize: ResponsiveFontSizes.title,
    marginBottom: ResponsiveSpacing.medium,
    lineHeight: ResponsiveFontSizes.title * 1.3,
    // ThemedText will handle fontFamily and fontWeight
  },
  brandLogo: {
    width: normalizeWidth(200),
    height: normalizeHeight(72),
    alignSelf: "center",
    marginBottom: ResponsiveSpacing.medium,
  },
  description: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.secondary_gray,
    textAlign: "left",
    marginBottom: ResponsiveSpacing.xlarge,
    lineHeight: ResponsiveFontSizes.medium * 1.4,
  },
  phoneInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.gray,
  },
  countryCode: {
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  phoneNumberInput: {
    flex: 1,
    fontSize: 16,
  },
  passwordLabel: {
    fontSize: ResponsiveFontSizes.small,
    marginBottom: ResponsiveSpacing.tiny,
  },
  passwordInputRow: {
    minHeight: normalizeWidth(52),
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  passwordInput: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
  },
  eyeButton: {
    padding: 6,
  },
  buttonContainer: {
    width: '100%',
    marginVertical: ResponsiveSpacing.medium,
  },
  getStartedButton: {
    marginTop: ResponsiveSpacing.small,
  },
});


export default LoginRegistrationScreen;