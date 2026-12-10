import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import Constants from "expo-constants";
import { ActionButton, Badge, Field, Muted, Panel, Screen } from "../components/Ui";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";

type CountryCode = "BT" | "IN";

export function AuthScreen({
  theme,
  loading,
  error,
  onLogin,
  onRegister,
}: {
  theme: ThemeTokens;
  loading: boolean;
  error: string;
  onLogin: (payload: { phone: string; countryCode: CountryCode; password: string }) => void;
  onRegister: (payload: {
    fullName: string;
    phone: string;
    countryCode: CountryCode;
    email?: string;
    serviceRegionSlug: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => void;
}) {
  const { t } = useLocalization();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [countryCode, setCountryCode] = useState<CountryCode>("BT");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [regionSlug, setRegionSlug] = useState("thimphu");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [localError, setLocalError] = useState("");

  const maxDigits = countryCode === "BT" ? 8 : 10;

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

  const handleSubmit = () => {
    const phoneErr = validatePhone();
    if (phoneErr) {
      setLocalError(phoneErr);
      return;
    }
    if (mode === "login") {
      if (!password) {
        setLocalError("Enter your password.");
        return;
      }
      setLocalError("");
      onLogin({ phone: phone.replace(/\D/g, ""), countryCode, password });
      return;
    }
    if (!fullName.trim()) {
      setLocalError("Enter your full name.");
      return;
    }
    if (password.length < 8) {
      setLocalError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }
    if (!acceptedTerms) {
      setLocalError("Please accept Terms & Conditions to register.");
      return;
    }
    setLocalError("");
    onRegister({
      fullName: fullName.trim(),
      phone: phone.replace(/\D/g, ""),
      countryCode,
      email: email.trim() || undefined,
      serviceRegionSlug: regionSlug,
      password,
      confirmPassword,
      acceptedTerms: true,
    });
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
            ? "Sign in with your mobile number and password."
            : "Register with your mobile number and password, then submit KYC & vehicle documents."}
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
          </>
        ) : null}

        <Field
          label="Password"
          theme={theme}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setLocalError("");
          }}
          placeholder={mode === "register" ? "Minimum 8 characters" : "Enter your password"}
          secureTextEntry
        />

        {mode === "register" ? (
          <>
            <Field
              label="Confirm password"
              theme={theme}
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                setLocalError("");
              }}
              placeholder="Re-enter password"
              secureTextEntry
            />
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
                {acceptedTerms ? <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>✓</Text> : null}
              </View>
              <Text style={{ color: theme.text, fontFamily: fontFamily.regular, fontSize: 13, flex: 1 }}>
                I accept the LaSO Driver Terms and Conditions
              </Text>
            </Pressable>
          </>
        ) : null}

        <ActionButton
          label={mode === "login" ? "Sign In" : "Create Account"}
          icon={mode === "login" ? "login" : "account-plus-outline"}
          theme={theme}
          onPress={handleSubmit}
          loading={loading}
        />

        {localError || error ? (
          <Text accessibilityRole="alert" style={{ color: theme.error, fontFamily: fontFamily.medium, fontSize: 13 }}>
            {localError || error}
          </Text>
        ) : null}
      </Panel>
      <Text style={{ color: theme.muted, textAlign: "center", marginTop: 14, fontFamily: fontFamily.regular, fontSize: 12 }}>
        {t("auth.footer", { version: Constants.expoConfig?.version ?? "1.0.0" })}
      </Text>
    </Screen>
  );
}
