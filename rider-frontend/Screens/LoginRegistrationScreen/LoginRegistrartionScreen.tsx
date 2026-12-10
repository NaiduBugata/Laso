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
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDispatch } from "react-redux";
import { useAppTheme } from "@/hooks/useAppTheme";
import HeaderWithBack from "../../components/Header";
import { Image } from "expo-image";
import { IMAGES } from "@/assets/images";
import InternationalPhoneInput from "@/components/InternationalPhoneInput";
import { postReq } from "@/config/apiService";
import { tokenVaultStorage } from "@/config/storage/tokenVault";
import { setAuthenticatedSession } from "@/redux/slice/authSlice";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import {
  DEFAULT_COUNTRY_ISO2,
  getMaxDigitsForCountry,
  RIDER_AUTH_COUNTRIES,
  validateRiderAuthPhone,
} from "@/src/services/phone/countryPhoneService";

// Define ICountry type since we're not using the full library

const LoginRegistrationScreen = () => {

  // Hooks
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const [inputValue, setInputValue] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState(false);
  const [countryIso2, setCountryIso2] = useState(DEFAULT_COUNTRY_ISO2);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { mode: colorScheme, colors } = useAppTheme();
  const surface = colorScheme === "dark" ? colors.gray : colors.white;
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

    if (!LASO_SIMULATION_MODE) {
      if (!password) {
        showToast("warn", "Enter your password to sign in.");
        return;
      }
      Keyboard.dismiss();
      setIsSubmitting(true);
      try {
        const resp = await postReq({
          url: "auth/login",
          data: {
            phone: result.e164,
            countryCode: result.countryIso2,
            password,
          },
        });
        if (!resp?.accessToken || !resp?.user) {
          throw new Error("Invalid authentication response from server.");
        }
        tokenVaultStorage.setTokens(resp.accessToken, resp.refreshToken);
        dispatch(
          setAuthenticatedSession({
            token: resp.accessToken,
            user: resp.user,
          }),
        );
        navigation.reset({
          index: 0,
          routes: [{ name: ScreenRouteNames.MAIN_APP }],
        });
      } catch (err: any) {
        showToast("error", err?.message || "Invalid mobile number or password.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    Keyboard.dismiss();
    navigation.navigate(ScreenRouteNames.OTP_VERIFICATION, {
      phoneNumber: result.e164,
      countryCode: result.countryCode,
      countryIso2: result.countryIso2,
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
          <ThemedText style={styles.description}>
            {"Sign in with your registered mobile number and password"}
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

          {!LASO_SIMULATION_MODE && (
            <View style={{ marginTop: ResponsiveSpacing.medium }}>
              <ThemedText style={[styles.passwordLabel, { color: colors.text }]}>
                Password
              </ThemedText>
              <View
                style={[
                  styles.passwordInputRow,
                  {
                    backgroundColor: surface,
                    borderColor: colors.liteGray,
                  },
                ]}
              >
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.secondary_gray}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.passwordInput, { color: colors.text }]}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.secondary_gray}
                  />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Next Button - positioned at the bottom but above keyboard */}
        <ThemedView style={styles.buttonContainer}>
          <Button onPress={handleNext} loading={isSubmitting} disabled={isSubmitting}>
            {isSubmitting ? (translations.loading || "Signing in...") : LASO_SIMULATION_MODE ? "Continue" : "Sign In"}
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