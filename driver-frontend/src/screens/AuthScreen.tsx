import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Image,
  NativeSyntheticEvent,
  Pressable,
  Text,
  TextInput,
  TextInputKeyPressEventData,
  View,
} from "react-native";
import Constants from "expo-constants";
import { ActionButton, Badge, Field, IconButton, Muted, Panel, Screen } from "../components/Ui";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";

type CountryCode = "BT" | "IN";
const OTP_LENGTH = 6;

export function AuthScreen({
  theme,
  loading,
  error,
  onSendOtp,
  onVerifyOtp,
}: {
  theme: ThemeTokens;
  loading: boolean;
  error: string;
  onSendOtp: (payload: {
    phone: string;
    countryCode: CountryCode;
    purpose: "login" | "register";
  }) => Promise<{
    phoneE164: string;
    resendAfterSeconds?: number;
    devOtp?: string;
  } | null>;
  onVerifyOtp: (payload: {
    phone: string;
    countryCode: CountryCode;
    otp: string;
    purpose: "login" | "register";
    fullName?: string;
    email?: string;
    serviceRegionSlug?: string;
  }) => Promise<void>;
}) {
  const { t } = useLocalization();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [countryCode, setCountryCode] = useState<CountryCode>("BT");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [regionSlug, setRegionSlug] = useState("thimphu");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [sentPhoneE164, setSentPhoneE164] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [localError, setLocalError] = useState("");
  const otpRefs = useRef<Array<TextInput | null>>([]);
  const verifyBusyRef = useRef(false);

  const maxDigits = countryCode === "BT" ? 8 : 10;
  const otpCode = otpDigits.join("");

  useEffect(() => {
    if (step !== "otp") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep("phone");
      setLocalError("");
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      return true;
    });
    const focusTimer = setTimeout(() => {
      otpRefs.current[0]?.focus();
    }, 150);
    return () => {
      sub.remove();
      clearTimeout(focusTimer);
    };
  }, [step]);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const id = setInterval(() => {
      setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCountdown]);

  const validatePhone = () => {
    const digits = phone.replace(/\D/g, "");
    if (countryCode === "BT" && digits.length !== 8) {
      return "Enter a valid 8-digit Bhutan mobile number.";
    }
    if (countryCode === "IN" && digits.length !== 10) {
      return "Enter a valid 10-digit Indian mobile number.";
    }
    return null;
  };

  const handleRequestOtp = async () => {
    const phoneErr = validatePhone();
    if (phoneErr) {
      setLocalError(phoneErr);
      return;
    }
    if (mode === "register") {
      if (!fullName.trim()) {
        setLocalError("Enter your full name.");
        return;
      }
      if (!acceptedTerms) {
        setLocalError("Please accept Terms & Conditions to register.");
        return;
      }
    }
    setLocalError("");
    const cleanedDigits = phone.replace(/\D/g, "");
    const e164 = `${countryCode === "BT" ? "+975" : "+91"}${cleanedDigits}`;
    const result = await onSendOtp({
      phone: e164,
      countryCode,
      purpose: mode,
    });
    if (!result) return;
    setSentPhoneE164(result.phoneE164 || e164);
    setDevOtpHint(result.devOtp || "");
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    setFocusedIndex(0);
    setResendCountdown(typeof result.resendAfterSeconds === "number" ? result.resendAfterSeconds : 30);
    setStep("otp");
  };

  const triggerVerify = async (code: string) => {
    const cleaned = code.replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (cleaned.length !== OTP_LENGTH) {
      setLocalError("Enter the 6-digit verification code.");
      return;
    }
    if (verifyBusyRef.current || loading) return;
    verifyBusyRef.current = true;
    setLocalError("");
    try {
      const cleanedDigits = phone.replace(/\D/g, "");
      const e164 = sentPhoneE164 || `${countryCode === "BT" ? "+975" : "+91"}${cleanedDigits}`;
      await onVerifyOtp({
        phone: e164,
        countryCode,
        otp: cleaned,
        purpose: mode,
        ...(mode === "register"
          ? {
              fullName: fullName.trim(),
              email: email.trim() || undefined,
              serviceRegionSlug: regionSlug,
            }
          : {}),
      });
    } finally {
      verifyBusyRef.current = false;
    }
  };

  const handleDigitChange = (index: number, rawText: string) => {
    setLocalError("");
    const digitsOnly = rawText.replace(/\D/g, "");
    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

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
      otpRefs.current[nextFocus]?.focus();
      const joined = next.join("");
      if (joined.length === OTP_LENGTH) {
        void triggerVerify(joined);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      const nextIndex = index + 1;
      setFocusedIndex(nextIndex);
      otpRefs.current[nextIndex]?.focus();
    } else {
      const joined = next.join("");
      if (joined.length === OTP_LENGTH) {
        void triggerVerify(joined);
      }
    }
  };

  const handleOtpKeyPress = (
    index: number,
    e: NativeSyntheticEvent<TextInputKeyPressEventData>,
  ) => {
    if (e.nativeEvent.key === "Backspace") {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = "";
        setOtpDigits(next);
        setLocalError("");
      } else if (index > 0) {
        const prevIndex = index - 1;
        const next = [...otpDigits];
        next[prevIndex] = "";
        setOtpDigits(next);
        setLocalError("");
        setFocusedIndex(prevIndex);
        otpRefs.current[prevIndex]?.focus();
      }
    }
  };

  const handleResend = async () => {
    if (loading || resendCountdown > 0) return;
    setLocalError("");
    const cleanedDigits = phone.replace(/\D/g, "");
    const e164 = sentPhoneE164 || `${countryCode === "BT" ? "+975" : "+91"}${cleanedDigits}`;
    const res = await onSendOtp({
      phone: e164,
      countryCode,
      purpose: mode,
    });
    if (res) {
      setDevOtpHint(res.devOtp || "");
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setFocusedIndex(0);
      otpRefs.current[0]?.focus();
      setResendCountdown(typeof res.resendAfterSeconds === "number" ? res.resendAfterSeconds : 30);
    }
  };

  return (
    <Screen theme={theme} contentStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 24 }}>
      <View style={{ alignItems: "center", gap: 10, marginBottom: 16 }}>
        <Image
          source={require("../../assets/brand/laso-logo.png")}
          resizeMode="contain"
          accessibilityLabel="LaSO logo"
          style={{ width: 176, height: 68 }}
        />
        <Badge label={t("auth.driverPlatform")} theme={theme} tone="information" />
      </View>

      {step === "otp" ? (
        <Panel theme={theme} style={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <IconButton
              icon="arrow-left"
              label="Back to phone number"
              theme={theme}
              onPress={() => {
                setStep("phone");
                setLocalError("");
                setOtpDigits(Array(OTP_LENGTH).fill(""));
              }}
            />
            <Text style={{ color: theme.text, fontSize: 20, fontFamily: fontFamily.bold, flex: 1 }}>
              Verify Mobile OTP
            </Text>
          </View>

          <Muted theme={theme}>
            Enter the 6-digit verification code sent to {sentPhoneE164 || phone}.
          </Muted>

          {devOtpHint ? (
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: radius.sm,
                backgroundColor: theme.semantic.information.background,
              }}
            >
              <Text
                style={{
                  color: theme.semantic.information.foreground,
                  fontFamily: fontFamily.medium,
                  fontSize: 13,
                }}
              >
                Dev OTP: {devOtpHint}
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            {otpDigits.map((digit, idx) => {
              const isFocused = focusedIndex === idx;
              const borderColor =
                localError || error
                  ? theme.error
                  : isFocused || digit
                    ? theme.primary
                    : theme.borderPalette.control;
              return (
                <TextInput
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  value={digit}
                  onChangeText={(text) => handleDigitChange(idx, text)}
                  onKeyPress={(e) => handleOtpKeyPress(idx, e)}
                  onFocus={() => setFocusedIndex(idx)}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="sms-otp"
                  maxLength={idx === 0 ? OTP_LENGTH : 6}
                  selectTextOnFocus
                  editable={!loading}
                  accessibilityLabel={`Driver OTP digit ${idx + 1}`}
                  style={{
                    flex: 1,
                    height: 52,
                    borderRadius: radius.sm,
                    borderWidth: isFocused ? 2 : 1,
                    borderColor,
                    backgroundColor: theme.background,
                    color: theme.text,
                    textAlign: "center",
                    fontSize: 21,
                    fontFamily: fontFamily.bold,
                  }}
                />
              );
            })}
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Pressable
              onPress={() => {
                setStep("phone");
                setLocalError("");
                setOtpDigits(Array(OTP_LENGTH).fill(""));
              }}
              disabled={loading}
            >
              <Text style={{ color: theme.primary, fontFamily: fontFamily.medium, fontSize: 13 }}>
                Change mobile number
              </Text>
            </Pressable>
            <Pressable onPress={() => void handleResend()} disabled={loading || resendCountdown > 0}>
              <Text
                style={{
                  color: resendCountdown > 0 || loading ? theme.muted : theme.primary,
                  fontFamily: fontFamily.medium,
                  fontSize: 13,
                }}
              >
                {resendCountdown > 0 ? `Resend OTP in ${resendCountdown}s` : "Resend OTP"}
              </Text>
            </Pressable>
          </View>

          <ActionButton
            label="Verify & Continue"
            icon="check-circle-outline"
            theme={theme}
            onPress={() => void triggerVerify(otpCode)}
            loading={loading}
            disabled={loading || otpCode.length !== OTP_LENGTH}
          />

          {localError || error ? (
            <Text accessibilityRole="alert" style={{ color: theme.error, fontFamily: fontFamily.medium, fontSize: 13 }}>
              {localError || error}
            </Text>
          ) : null}
        </Panel>
      ) : (
        <Panel theme={theme} style={{ padding: 20, gap: 13 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Sign In"
                compact
                variant={mode === "login" ? "primary" : "outline"}
                theme={theme}
                onPress={() => {
                  setMode("login");
                  setLocalError("");
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Register"
                compact
                variant={mode === "register" ? "primary" : "outline"}
                theme={theme}
                onPress={() => {
                  setMode("register");
                  setLocalError("");
                }}
              />
            </View>
          </View>

          <Text style={{ color: theme.text, fontSize: 22, fontFamily: fontFamily.bold }}>
            {mode === "login" ? "Driver Sign In" : "Create Driver Account"}
          </Text>
          <Muted theme={theme}>
            {mode === "login"
              ? "Sign in with your mobile number via 6-digit OTP verification."
              : "Register with your mobile number via 6-digit OTP, then submit KYC & vehicle documents."}
          </Muted>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {([
              ["BT", "Bhutan (+975)"],
              ["IN", "India (+91)"],
            ] as const).map(([code, label]) => (
              <Pressable
                key={code}
                onPress={() => {
                  setCountryCode(code);
                  setPhone((prev) => prev.replace(/\D/g, "").slice(0, code === "BT" ? 8 : 10));
                  setLocalError("");
                }}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 10,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: countryCode === code ? theme.primary : theme.border,
                  backgroundColor: countryCode === code ? theme.selection.background : theme.surface,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: countryCode === code ? theme.selection.foreground : theme.text,
                    fontFamily: fontFamily.bold,
                    fontSize: 13,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === "register" ? (
            <Field
              label="Full name"
              theme={theme}
              value={fullName}
              onChangeText={(v) => {
                setFullName(v);
                setLocalError("");
              }}
              placeholder="Tashi Dorji"
            />
          ) : null}

          <Field
            label={`${t("auth.mobileNumber")} (${countryCode === "BT" ? "+975" : "+91"})`}
            theme={theme}
            value={phone}
            onChangeText={(value) => {
              setPhone(value.replace(/\D/g, "").slice(0, maxDigits));
              setLocalError("");
            }}
            placeholder={countryCode === "BT" ? "8-digit number (e.g. 17112233)" : "10-digit number"}
            keyboardType="number-pad"
            maxLength={maxDigits}
          />

          {mode === "register" ? (
            <>
              <Field
                label="Email (optional)"
                theme={theme}
                value={email}
                onChangeText={setEmail}
                placeholder="driver@example.com"
                keyboardType="email-address"
              />
              <View style={{ gap: 6 }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>Service region</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {["thimphu", "paro", "phuentsholing"].map((slug) => (
                    <ActionButton
                      key={slug}
                      label={slug.charAt(0).toUpperCase() + slug.slice(1)}
                      compact
                      variant={regionSlug === slug ? "primary" : "outline"}
                      theme={theme}
                      onPress={() => setRegionSlug(slug)}
                    />
                  ))}
                </View>
              </View>
              <Pressable
                onPress={() => setAcceptedTerms((v) => !v)}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 5,
                    borderWidth: 1,
                    borderColor: theme.primary,
                    backgroundColor: acceptedTerms ? theme.primary : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {acceptedTerms ? <Text style={{ color: theme.onPrimary, fontSize: 13, fontWeight: "700" }}>✓</Text> : null}
                </View>
                <Text style={{ color: theme.text, fontFamily: fontFamily.regular, fontSize: 13, flex: 1 }}>
                  I accept the LaSO Driver Terms and Conditions
                </Text>
              </Pressable>
            </>
          ) : null}

          <ActionButton
            label="Send OTP"
            icon="message-text-outline"
            theme={theme}
            onPress={() => void handleRequestOtp()}
            loading={loading}
          />

          {localError || error ? (
            <Text accessibilityRole="alert" style={{ color: theme.error, fontFamily: fontFamily.medium, fontSize: 13 }}>
              {localError || error}
            </Text>
          ) : null}
        </Panel>
      )}

      <Text style={{ color: theme.muted, textAlign: "center", marginTop: 14, fontFamily: fontFamily.regular, fontSize: 12 }}>
        {t("auth.footer", { version: Constants.expoConfig?.version ?? "1.0.0" })}
      </Text>
    </Screen>
  );
}
