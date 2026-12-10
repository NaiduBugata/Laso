import Button from "@/components/Button";
import HeaderWithBack from "@/components/Header";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { postReq } from "@/config/apiService";
import { tokenVaultStorage } from "@/config/storage/tokenVault";
import { setAuthenticatedSession } from "@/redux/slice/authSlice";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useState } from "react";
import { Keyboard, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useDispatch } from "react-redux";
import { useToast } from "@/utilities";
import { Image } from "expo-image";
import { IMAGES } from "@/assets/images";
import InternationalPhoneInput from "@/components/InternationalPhoneInput";
import {
  DEFAULT_COUNTRY_ISO2,
  getMaxDigitsForCountry,
  RIDER_AUTH_COUNTRIES,
  validateRiderAuthPhone,
} from "@/src/services/phone/countryPhoneService";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { useLocalization } from "@/utilities/LocalizationContext";

const UserRegistrationScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const dispatch = useDispatch();
  const { mode: colorScheme, colors } = useAppTheme();
  const surface = colorScheme === "dark" ? colors.gray : colors.white;
  const { showToast } = useToast();
  const { translations } = useLocalization();
  const onboardingToken: string | undefined = route.params?.onboardingToken;
  const prefilledPhone: string | undefined = route.params?.phoneNumber;
  const initialIso =
    route.params?.countryIso2 === "IN" ? "IN" : DEFAULT_COUNTRY_ISO2;
  const [name, setName] = useState("");
  const [countryIso2, setCountryIso2] = useState<string>(initialIso);
  const [mobile, setMobile] = useState(prefilledPhone || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCountryChange = (iso: string) => {
    const nextIso = iso === "IN" ? "IN" : "BT";
    setCountryIso2(nextIso);
    const limit = getMaxDigitsForCountry(nextIso);
    if (limit) {
      setMobile((prev) => prev.replace(/\D/g, "").slice(0, limit));
    }
  };

  const getPhoneValidationMessage = (reason: string) =>
    reason === "invalid-in"
      ? translations.invalidIndiaPhone ||
        "Enter a valid 10-digit Indian mobile number."
      : translations.invalidBhutanPhone ||
        "Enter a valid 8-digit Bhutan mobile number.";

  const createAccount = async () => {
    if (isSubmitting) return;
    const fullName = name.trim();
    const emailAddress = email.trim();

    if (!fullName) {
      showToast("warn", "Enter your full name.");
      return;
    }
    if (!onboardingToken) {
      const phoneValidation = validateRiderAuthPhone(mobile, countryIso2);
      if (!phoneValidation.valid) {
        showToast("warn", getPhoneValidationMessage(phoneValidation.reason));
        return;
      }
    }
    if (emailAddress && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress)) {
      showToast("warn", "Enter a valid email address.");
      return;
    }
    if (!LASO_SIMULATION_MODE && !onboardingToken) {
      if (password.length < 8) {
        showToast("warn", "Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        showToast("warn", "Passwords do not match.");
        return;
      }
    }
    if (!acceptedTerms) {
      showToast("warn", "Please accept the Terms and Conditions to continue.");
      return;
    }

    Keyboard.dismiss();

    // Register immediately with password (no SMS OTP dependency)
    if (!LASO_SIMULATION_MODE && !onboardingToken) {
      const phoneValidation = validateRiderAuthPhone(mobile, countryIso2);
      if (!phoneValidation.valid) {
        showToast("warn", getPhoneValidationMessage(phoneValidation.reason));
        return;
      }
      setIsSubmitting(true);
      try {
        const regResp = await postReq({
          url: "auth/password/register",
          data: {
            fullName,
            phone: phoneValidation.e164,
            countryCode: phoneValidation.countryIso2,
            ...(emailAddress ? { email: emailAddress } : {}),
            password,
            confirmPassword,
            acceptedTerms: true,
          },
        });
        tokenVaultStorage.setTokens(regResp.accessToken, regResp.refreshToken);
        dispatch(
          setAuthenticatedSession({
            token: regResp.accessToken,
            user: regResp.user,
          }),
        );
        navigation.reset({
          index: 0,
          routes: [{ name: ScreenRouteNames.MAIN_APP }],
        });
      } catch (err: any) {
        showToast("error", err?.message || "Failed to create account.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Complete onboarding directly when arriving with a verified onboarding JWT
    if (!LASO_SIMULATION_MODE && onboardingToken) {
      const nameParts = fullName.split(/\s+/);
      const firstName = nameParts[0] || fullName;
      const lastName = nameParts.slice(1).join(" ") || undefined;
      setIsSubmitting(true);
      try {
        const regResp = await postReq({
          url: "auth/register",
          headers: { Authorization: `Bearer ${onboardingToken}` },
          data: {
            firstName,
            lastName,
            email: emailAddress,
            acceptedTermsVersion: "2026-01",
            acceptedPrivacyVersion: "2026-01",
            acceptedTerms: true,
            acceptedPrivacy: true,
          },
        });
        tokenVaultStorage.setTokens(regResp.accessToken, regResp.refreshToken);
        dispatch(
          setAuthenticatedSession({
            token: regResp.accessToken,
            user: regResp.user,
          }),
        );
        navigation.reset({
          index: 0,
          routes: [{ name: ScreenRouteNames.MAIN_APP }],
        });
      } catch (err: any) {
        showToast("error", err?.message || "Failed to create account.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const phoneValidation = validateRiderAuthPhone(mobile, countryIso2);
    if (!phoneValidation.valid) {
      showToast("warn", getPhoneValidationMessage(phoneValidation.reason));
      return;
    }

    if (LASO_SIMULATION_MODE && LocalSimulationService.hasLocalAccount(phoneValidation.e164)) {
      showToast(
        "warn",
        translations.accountAlreadyRegistered ||
          "An account already exists for this mobile number. Please log in.",
      );
      return;
    }

    const registration = {
      name: fullName,
      email: emailAddress,
      countryCode: phoneValidation.countryCode,
      countryIso2: phoneValidation.countryIso2,
    };

    if (!LASO_SIMULATION_MODE) {
      setIsSubmitting(true);
      try {
        const resp = await postReq({
          url: "auth/otp/send",
          data: {
            phone: phoneValidation.e164,
            countryCode: phoneValidation.countryIso2,
            purpose: "register",
          },
        });
        if (resp?.devOtp) {
          showToast("info", `Dev OTP: ${resp.devOtp}`);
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
      phoneNumber: phoneValidation.e164,
      countryCode: phoneValidation.countryCode,
      countryIso2: phoneValidation.countryIso2,
      registration,
    });
  };

  const inputStyle = [styles.input, {
    backgroundColor: surface,
    color: colors.text,
    borderColor: colors.liteGray,
  }];

  return (
    <SafeAreaWrapper scrollEnabled dismissKeyboardOnPress={false} backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack />
        <Image source={IMAGES.MAIN_LOGO} style={styles.brandLogo} contentFit="contain" />
        <ThemedText style={[styles.title, { color: colors.text }]} fontWeight="semibold">
          Create your account
        </ThemedText>
        <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
          Enter your details to get started with LASO.
        </ThemedText>

        <ThemedText style={[styles.label, { color: colors.text }]}>Full name</ThemedText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Enter your full name"
          placeholderTextColor={colors.secondary_gray}
          autoCapitalize="words"
          style={inputStyle}
        />

        <ThemedText style={[styles.label, { color: colors.text }]}>Mobile number</ThemedText>
        <InternationalPhoneInput
          value={mobile}
          countryIso2={countryIso2}
          onChangeText={setMobile}
          onCountryChange={handleCountryChange}
          allowedIsoCodes={RIDER_AUTH_COUNTRIES}
          placeholder={translations.mobileNumber || "Mobile number"}
        />

        <ThemedText style={[styles.label, { color: colors.text }]}>Email address (optional)</ThemedText>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Enter your email address"
          placeholderTextColor={colors.secondary_gray}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          style={inputStyle}
        />

        {!LASO_SIMULATION_MODE && !onboardingToken && (
          <>
            <ThemedText style={[styles.label, { color: colors.text }]}>Password</ThemedText>
            <View
              style={[
                styles.passwordRow,
                {
                  backgroundColor: surface,
                  borderColor: colors.liteGray,
                },
              ]}
            >
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Minimum 8 characters"
                placeholderTextColor={colors.secondary_gray}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.passwordField, { color: colors.text }]}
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

            <ThemedText style={[styles.label, { color: colors.text }]}>Confirm password</ThemedText>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter your password"
              placeholderTextColor={colors.secondary_gray}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              style={inputStyle}
            />
          </>
        )}

        <TouchableOpacity
          style={styles.termsRow}
          onPress={() => setAcceptedTerms((accepted) => !accepted)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptedTerms }}
        >
          <View style={[styles.checkbox, { borderColor: colors.primary }, acceptedTerms && { backgroundColor: colors.primary }]}>
            {acceptedTerms ? (
              <ThemedText
                style={[
                  styles.checkmark,
                  { color: colors.tokens.action.onPrimary },
                ]}
              >
                ✓
              </ThemedText>
            ) : null}
          </View>
          <ThemedText style={[styles.termsText, { color: colors.text }]}>
            I agree to the Terms and Conditions
          </ThemedText>
        </TouchableOpacity>

        <Button onPress={createAccount} loading={isSubmitting} disabled={isSubmitting} style={styles.submitButton}>
          {isSubmitting ? "Creating Account..." : "Create Account"}
        </Button>

        <View style={styles.loginRow}>
          <ThemedText style={{ color: colors.secondary_gray }}>Already have an account? </ThemedText>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ThemedText style={{ color: colors.primary }} fontWeight="semibold">Login</ThemedText>
          </TouchableOpacity>
        </View>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingBottom: ResponsiveSpacing.large,
  },
  brandLogo: {
    width: normalizeWidth(200),
    height: normalizeHeight(72),
    alignSelf: "center",
    marginTop: ResponsiveSpacing.medium,
  },
  title: {
    fontSize: ResponsiveFontSizes.title,
    marginTop: ResponsiveSpacing.large,
    marginBottom: ResponsiveSpacing.small,
  },
  description: {
    fontSize: ResponsiveFontSizes.medium,
    marginBottom: ResponsiveSpacing.large,
  },
  label: {
    fontSize: ResponsiveFontSizes.small,
    marginBottom: ResponsiveSpacing.tiny,
    marginTop: ResponsiveSpacing.medium,
  },
  input: {
    minHeight: normalizeWidth(52),
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    paddingHorizontal: ResponsiveSpacing.medium,
    fontSize: ResponsiveFontSizes.medium,
  },
  passwordRow: {
    minHeight: normalizeWidth(52),
    borderWidth: 1,
    borderRadius: normalizeWidth(12),
    paddingHorizontal: ResponsiveSpacing.medium,
    flexDirection: "row",
    alignItems: "center",
  },
  passwordField: {
    flex: 1,
    fontSize: ResponsiveFontSizes.medium,
  },
  eyeButton: {
    padding: 6,
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: ResponsiveSpacing.large,
  },
  checkbox: {
    width: normalizeWidth(22),
    height: normalizeWidth(22),
    borderWidth: 1,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    marginRight: ResponsiveSpacing.small,
  },
  checkmark: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 18,
  },
  termsText: {
    fontSize: ResponsiveFontSizes.small,
  },
  submitButton: {
    marginTop: ResponsiveSpacing.xlarge,
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: ResponsiveSpacing.large,
  },
});

export default UserRegistrationScreen;
