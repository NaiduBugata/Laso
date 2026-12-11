import Button from "@/components/Button";
import HeaderWithBack from "@/components/Header";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { setAuthenticatedSession, setUserData, startDemoSession } from "@/redux/slice/authSlice";
import { postReq } from "@/config/apiService";
import { tokenVaultStorage } from "@/config/storage/tokenVault";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import {
  LocalAuthenticationProvider,
  LocalPhoneIdentity,
  LocalRegistrationDetails,
} from "@/src/services/simulation/LocalAuthenticationProvider";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { Keyboard, NativeSyntheticEvent, Platform, StyleSheet, TextInput, TextInputKeyPressEventData, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useDispatch } from "react-redux";
import { useToast } from "@/utilities";
import { Image } from "expo-image";
import { IMAGES } from "@/assets/images";

interface VerificationRouteParams {
  phoneNumber: string;
  countryCode?: string;
  countryIso2?: string;
  registration?: LocalRegistrationDetails;
  resendAfterSeconds?: number;
}

const OTP_LENGTH = 6;

const OtpVerificationScreen = () => {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const { mode: colorScheme, colors } = useAppTheme();
  const surface = colorScheme === "dark" ? colors.surfaceSecondary : colors.white;
  const params = (route.params || {}) as VerificationRouteParams;
  const { phoneNumber, countryCode, countryIso2, registration } = params;
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [otpError, setOtpError] = useState<string>("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCountdown, setResendCountdown] = useState<number>(
    Number.isFinite(params.resendAfterSeconds) ? Number(params.resendAfterSeconds) : 30,
  );
  const inputRefs = useRef<Array<TextInput | null>>([]);
  const verificationStarted = useRef(false);

  const verificationCode = otpDigits.join("");

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const id = setInterval(() => {
      setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCountdown]);

  const verify = async (code: string) => {
    const trimmedCode = code.replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (trimmedCode.length !== OTP_LENGTH) {
      setOtpError("Enter the 6-digit verification code.");
      return;
    }
    if (verificationStarted.current) return;
    setOtpError("");
    verificationStarted.current = true;
    setIsVerifying(true);
    Keyboard.dismiss();

    const phoneIdentity: LocalPhoneIdentity = {
      countryCode: registration?.countryCode || countryCode || "",
      countryIso2: registration?.countryIso2 || countryIso2 || "BT",
    };

    if (!LASO_SIMULATION_MODE) {
      try {
        const verifyResp = await postReq({
          url: "auth/otp/verify",
          data: {
            phone: phoneNumber,
            countryCode: phoneIdentity.countryIso2 || "BT",
            otp: trimmedCode,
            purpose: registration ? "register" : "login",
            platform: Platform.OS === "ios" ? "ios" : "android",
          },
        });

        let finalSession = verifyResp;
        if (verifyResp?.requiresRegistration) {
          if (!registration) {
            verificationStarted.current = false;
            setIsVerifying(false);
            navigation.replace(ScreenRouteNames.USER_REGISTRATION, {
              onboardingToken: verifyResp.onboardingToken,
              phoneNumber,
              countryCode: verifyResp.callingCode || phoneIdentity.countryCode,
              countryIso2: verifyResp.countryCode || phoneIdentity.countryIso2,
            });
            return;
          }

          const nameParts = (registration.name || "LASO User").trim().split(/\s+/);
          const firstName = nameParts[0] || "LASO";
          const lastName = nameParts.slice(1).join(" ") || undefined;
          finalSession = await postReq({
            url: "auth/register",
            headers: { Authorization: `Bearer ${verifyResp.onboardingToken}` },
            data: {
              firstName,
              lastName,
              email: registration.email,
              acceptedTermsVersion: "2026-01",
              acceptedPrivacyVersion: "2026-01",
              acceptedTerms: true,
              acceptedPrivacy: true,
            },
          });
        }

        if (!finalSession?.accessToken) {
          throw new Error("Server did not return a valid session token.");
        }

        tokenVaultStorage.setTokens(
          finalSession.accessToken,
          finalSession.refreshToken || null,
        );
        dispatch(
          setAuthenticatedSession({
            token: finalSession.accessToken,
            user: finalSession.user,
          }),
        );
        requestAnimationFrame(() => {
          navigation.reset({
            index: 0,
            routes: [{ name: ScreenRouteNames.MAIN_APP }],
          });
        });
      } catch (error: any) {
        verificationStarted.current = false;
        setIsVerifying(false);
        const msg = error?.message || "Invalid or expired verification code.";
        setOtpError(msg);
        showToast("error", msg);
      }
      return;
    }

    try {
      const user = LocalAuthenticationProvider.verify(
        phoneNumber,
        trimmedCode,
        registration,
        phoneIdentity,
      );
      dispatch(startDemoSession({ phoneNumber, ...phoneIdentity }));
      dispatch(setUserData(user));
      requestAnimationFrame(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: ScreenRouteNames.MAIN_APP }],
        });
      });
    } catch (error) {
      verificationStarted.current = false;
      setIsVerifying(false);
      const msg = error instanceof Error ? error.message : "Could not verify your mobile number.";
      setOtpError(msg);
      showToast("error", msg);
    }
  };

  const handleDigitChange = (index: number, rawText: string) => {
    setOtpError("");
    const digitsOnly = rawText.replace(/\D/g, "");
    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    // Handle full or partial OTP paste
    if (digitsOnly.length > 1) {
      const startIndex = digitsOnly.length >= OTP_LENGTH ? 0 : index;
      const chars = digitsOnly.slice(0, OTP_LENGTH).split("");
      const next = [...otpDigits];
      chars.forEach((ch, offset) => {
        if (startIndex + offset < OTP_LENGTH) {
          next[startIndex + offset] = ch;
        }
      });
      setOtpDigits(next);
      const nextFocus = Math.min(startIndex + chars.length, OTP_LENGTH - 1);
      setFocusedIndex(nextFocus);
      inputRefs.current[nextFocus]?.focus();
      const fullCode = next.join("");
      if (fullCode.length === OTP_LENGTH) {
        void verify(fullCode);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      const nextIndex = index + 1;
      setFocusedIndex(nextIndex);
      inputRefs.current[nextIndex]?.focus();
    } else {
      const fullCode = next.join("");
      if (fullCode.length === OTP_LENGTH) {
        void verify(fullCode);
      }
    }
  };

  const handleKeyPress = (
    index: number,
    e: NativeSyntheticEvent<TextInputKeyPressEventData>,
  ) => {
    if (e.nativeEvent.key === "Backspace") {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = "";
        setOtpDigits(next);
        setOtpError("");
      } else if (index > 0) {
        const prevIndex = index - 1;
        const next = [...otpDigits];
        next[prevIndex] = "";
        setOtpDigits(next);
        setOtpError("");
        setFocusedIndex(prevIndex);
        inputRefs.current[prevIndex]?.focus();
      }
    }
  };

  const handleResendOtp = async () => {
    if (LASO_SIMULATION_MODE || isResending || isVerifying || resendCountdown > 0) return;
    setIsResending(true);
    setOtpError("");
    try {
      const resp = await postReq({
        url: "auth/otp/send",
        data: {
          phone: phoneNumber,
          countryCode: registration?.countryIso2 || countryIso2 || "BT",
          purpose: registration ? "register" : "login",
        },
      });
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setFocusedIndex(0);
      inputRefs.current[0]?.focus();
      setResendCountdown(
        typeof resp?.resendAfterSeconds === "number" ? resp.resendAfterSeconds : 30,
      );
      if (resp?.devOtp) {
        showToast("info", `Dev OTP: ${resp.devOtp}`);
      } else {
        showToast("success", "Verification code resent.");
      }
    } catch (error: any) {
      const msg = error?.message || "Unable to resend verification code.";
      setOtpError(msg);
      showToast("error", msg);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <SafeAreaWrapper scrollEnabled={false} backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack />
        <Image source={IMAGES.MAIN_LOGO} style={styles.brandLogo} contentFit="contain" />
        <ThemedText style={[styles.title, { color: colors.text }]} fontWeight="semibold">
          Enter verification code
        </ThemedText>
        <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
          Enter the 6-digit OTP sent to {phoneNumber}
        </ThemedText>

        <View style={styles.otpRow}>
          {otpDigits.map((digit, idx) => {
            const isFocused = focusedIndex === idx;
            const borderColor = otpError
              ? colors.tokens.semantic.error.foreground
              : isFocused || digit
                ? colors.tokens.action.primary
                : colors.tokens.border.control;
            return (
              <TextInput
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                value={digit}
                onChangeText={(text) => handleDigitChange(idx, text)}
                onKeyPress={(e) => handleKeyPress(idx, e)}
                onFocus={() => setFocusedIndex(idx)}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                maxLength={idx === 0 ? OTP_LENGTH : 6}
                selectTextOnFocus
                editable={!isVerifying}
                accessibilityLabel={`OTP digit ${idx + 1}`}
                style={[
                  styles.otpBox,
                  {
                    backgroundColor: surface,
                    color: colors.text,
                    borderColor,
                    borderWidth: isFocused ? 2 : 1,
                  },
                ]}
              />
            );
          })}
        </View>

        {otpError ? (
          <ThemedText
            accessibilityRole="alert"
            style={[styles.errorText, { color: colors.tokens.semantic.error.foreground }]}
          >
            {otpError}
          </ThemedText>
        ) : null}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.actionLink}
            disabled={isVerifying}
          >
            <ThemedText style={{ color: colors.primary, fontWeight: "600" }}>
              Change mobile number
            </ThemedText>
          </TouchableOpacity>
          {!LASO_SIMULATION_MODE && (
            <TouchableOpacity
              onPress={handleResendOtp}
              style={styles.actionLink}
              disabled={isResending || isVerifying || resendCountdown > 0}
            >
              <ThemedText
                style={{
                  color:
                    resendCountdown > 0 || isResending
                      ? colors.secondary_gray
                      : colors.primary,
                  fontWeight: "600",
                }}
              >
                {isResending
                  ? "Resending..."
                  : resendCountdown > 0
                    ? `Resend OTP in ${resendCountdown}s`
                    : "Resend OTP"}
              </ThemedText>
            </TouchableOpacity>
          )}
        </View>

        <ThemedView style={[styles.buttonContainer, { backgroundColor: colors.background }]}>
          <Button
            onPress={() => void verify(verificationCode)}
            loading={isVerifying}
            disabled={isVerifying || verificationCode.length !== OTP_LENGTH}
          >
            {isVerifying ? "Verifying..." : "Verify and Continue"}
          </Button>
        </ThemedView>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.large,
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
    lineHeight: 22,
  },
  otpRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: ResponsiveSpacing.medium,
  },
  otpBox: {
    flex: 1,
    height: normalizeHeight(54),
    borderRadius: normalizeWidth(10),
    textAlign: "center",
    fontSize: 22,
    fontWeight: "700",
  },
  errorText: {
    fontSize: ResponsiveFontSizes.small,
    marginBottom: ResponsiveSpacing.small,
    fontWeight: "500",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: ResponsiveSpacing.small,
    flexWrap: "wrap",
    gap: 8,
  },
  actionLink: {
    paddingVertical: ResponsiveSpacing.small,
  },
  buttonContainer: {
    marginTop: "auto",
    marginBottom: ResponsiveSpacing.medium,
  },
});

export default OtpVerificationScreen;
