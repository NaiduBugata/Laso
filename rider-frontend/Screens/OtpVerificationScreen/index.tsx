import Button from "@/components/Button";
import HeaderWithBack from "@/components/Header";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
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
import React, { useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, TextInput, TouchableOpacity } from "react-native";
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
}

const OtpVerificationScreen = () => {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const { mode: colorScheme, colors } = useAppTheme();
  const surface = colorScheme === "dark" ? colors.gray : colors.white;
  const { phoneNumber, countryCode, countryIso2, registration } =
    route.params as VerificationRouteParams;
  const [verificationCode, setVerificationCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const verificationStarted = useRef(false);

  const verify = async (code: string) => {
    const trimmedCode = code.trim();
    if (!trimmedCode || verificationStarted.current) return;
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
        showToast(
          "error",
          error?.message || "Could not verify your mobile number.",
        );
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
      showToast("error", error instanceof Error ? error.message : "Could not verify your mobile number.");
    }
  };

  const handleResendOtp = async () => {
    if (LASO_SIMULATION_MODE || isResending || isVerifying) return;
    setIsResending(true);
    try {
      const resp = await postReq({
        url: "auth/otp/send",
        data: {
          phone: phoneNumber,
          countryCode: registration?.countryIso2 || countryIso2 || "BT",
          purpose: registration ? "register" : "login",
        },
      });
      if (resp?.devOtp) {
        showToast("info", `Dev OTP: ${resp.devOtp}`);
      } else {
        showToast("success", "Verification code resent.");
      }
    } catch (error: any) {
      showToast("error", error?.message || "Unable to resend verification code.");
    } finally {
      setIsResending(false);
    }
  };

  const onCodeChange = (code: string) => {
    setVerificationCode(code);
    if (code.trim().length === 6) verify(code);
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
          Verify your mobile number to continue.
        </ThemedText>
        <ThemedText style={[styles.phoneNumber, { color: colors.text }]}>
          {phoneNumber}
        </ThemedText>
        <TextInput
          value={verificationCode}
          onChangeText={onCodeChange}
          placeholder="Enter 6-digit OTP"
          placeholderTextColor={colors.secondary_gray}
          keyboardType={LASO_SIMULATION_MODE ? "default" : "number-pad"}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={6}
          returnKeyType="done"
          onSubmitEditing={() => verify(verificationCode)}
          style={[
            styles.codeInput,
            { color: colors.text, borderColor: colors.liteGray, backgroundColor: surface },
          ]}
          accessibilityLabel="Enter verification code"
        />
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.changeNumber}
          disabled={isVerifying}
        >
          <ThemedText style={{ color: colors.primary }}>Change mobile number</ThemedText>
        </TouchableOpacity>
        {!LASO_SIMULATION_MODE && (
          <TouchableOpacity
            onPress={handleResendOtp}
            style={styles.changeNumber}
            disabled={isResending || isVerifying}
          >
            <ThemedText style={{ color: colors.primary }}>
              {isResending ? "Resending code..." : "Resend verification code"}
            </ThemedText>
          </TouchableOpacity>
        )}
        <ThemedView style={styles.buttonContainer}>
          <Button
            onPress={() => verify(verificationCode)}
            loading={isVerifying}
            disabled={isVerifying || !verificationCode.trim()}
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
  },
  phoneNumber: {
    fontSize: ResponsiveFontSizes.medium,
    marginBottom: ResponsiveSpacing.medium,
  },
  codeInput: {
    minHeight: normalizeHeight(54),
    borderWidth: 1,
    borderRadius: normalizeWidth(10),
    paddingHorizontal: ResponsiveSpacing.medium,
    fontSize: ResponsiveFontSizes.medium,
  },
  changeNumber: {
    alignSelf: "flex-start",
    paddingVertical: ResponsiveSpacing.medium,
  },
  buttonContainer: {
    marginTop: "auto",
    marginBottom: ResponsiveSpacing.medium,
  },
});

export default OtpVerificationScreen;
