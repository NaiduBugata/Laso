import React, { PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

export function Screen({
  children,
  theme,
  contentStyle,
}: PropsWithChildren<{ theme: ThemeTokens; contentStyle?: StyleProp<ViewStyle> }>) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.canvas }}
      contentContainerStyle={[styles.screenContent, contentStyle]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Panel({
  children,
  theme,
  style,
}: PropsWithChildren<{ theme: ThemeTokens; style?: StyleProp<ViewStyle> }>) {
  return (
    <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>
      {children}
    </View>
  );
}

export function Heading({
  title,
  subtitle,
  theme,
  action,
}: {
  title: string;
  subtitle?: string;
  theme: ThemeTokens;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.headingRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.heading, { color: theme.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Label({
  children,
  theme,
  style,
}: PropsWithChildren<{ theme: ThemeTokens; style?: StyleProp<ViewStyle> }>) {
  return <Text style={[styles.label, { color: theme.text }, style as never]}>{children}</Text>;
}

export function Muted({
  children,
  theme,
  style,
}: PropsWithChildren<{ theme: ThemeTokens; style?: any }>) {
  return <Text style={[styles.muted, { color: theme.muted }, style]}>{children}</Text>;
}

export function ActionButton({
  label,
  onPress,
  theme,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  compact = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  theme: ThemeTokens;
  variant?: "primary" | "dark" | "outline" | "danger" | "quiet";
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const backgroundColor =
    variant === "primary"
      ? theme.primary
      : variant === "dark"
        ? theme.navy
        : variant === "danger"
          ? theme.error
          : variant === "quiet"
            ? theme.background
            : "transparent";
  const foregroundColor =
    variant === "primary"
      ? theme.onPrimary
      : variant === "outline" || variant === "quiet"
        ? theme.text
        : variant === "danger"
          ? "#FFFFFF"
          : "#FFFFFF";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor,
          borderColor: variant === "outline" ? theme.border : backgroundColor,
          opacity: disabled ? 0.48 : pressed ? 0.82 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foregroundColor} />
      ) : (
        <View style={styles.buttonContent}>
          {icon ? <MaterialCommunityIcons name={icon} size={18} color={foregroundColor} /> : null}
          <Text style={[styles.buttonText, { color: foregroundColor }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  theme,
  label,
}: {
  icon: IconName;
  onPress: () => void;
  theme: ThemeTokens;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: theme.background, borderColor: theme.border, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={20} color={theme.text} />
    </Pressable>
  );
}

export function Badge({
  label,
  theme,
  tone = "neutral",
}: {
  label: string;
  theme: ThemeTokens;
  tone?: "neutral" | "success" | "warning" | "error" | "information";
}) {
  const color =
    tone === "success"
      ? theme.success
      : tone === "warning"
        ? theme.warning
        : tone === "error"
          ? theme.error
          : tone === "information"
            ? theme.information
            : theme.muted;
  return (
    <View style={[styles.badge, { backgroundColor: `${color}18` }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Field({
  label,
  theme,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType,
  editable = true,
  rightLabel,
  maxLength,
  secureTextEntry = false,
}: {
  label: string;
  theme: ThemeTokens;
  value: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: TextInputProps["keyboardType"];
  editable?: boolean;
  rightLabel?: string;
  maxLength?: number;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <View style={styles.fieldLabelRow}>
        <Text style={[styles.fieldLabel, { color: theme.text }]}>{label}</Text>
        {rightLabel ? <Text style={[styles.fieldHint, { color: theme.muted }]}>{rightLabel}</Text> : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        editable={editable}
        maxLength={maxLength}
        secureTextEntry={secureTextEntry}
        style={[
          styles.input,
          {
            backgroundColor: theme.background,
            borderColor: theme.border,
            color: theme.text,
            minHeight: multiline ? 92 : 50,
            textAlignVertical: multiline ? "top" : "center",
          },
        ]}
      />
    </View>
  );
}

export function MetricCard({
  label,
  value,
  icon,
  theme,
  accent = false,
}: {
  label: string;
  value: string;
  icon: IconName;
  theme: ThemeTokens;
  accent?: boolean;
}) {
  return (
    <View
      style={[
        styles.metricCard,
        {
          backgroundColor: accent ? theme.primary : theme.surface,
          borderColor: accent ? theme.primary : theme.border,
        },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={20} color={accent ? theme.onPrimary : theme.text} />
      <Text style={[styles.metricValue, { color: accent ? theme.onPrimary : theme.text }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: accent ? theme.onPrimary : theme.muted }]}>{label}</Text>
    </View>
  );
}

export function Divider({ theme }: { theme: ThemeTokens }) {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginVertical: spacing.md }} />;
}

const styles = StyleSheet.create({
  screenContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: 116,
    gap: spacing.md,
  },
  panel: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  heading: {
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  label: {
    fontFamily: fontFamily.medium,
    fontSize: 15,
  },
  muted: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.sm,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  buttonCompact: {
    minHeight: 48,
    paddingHorizontal: spacing.sm,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    textAlign: "center",
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  },
  fieldWrap: {
    gap: 7,
  },
  fieldLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fieldLabel: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
  },
  fieldHint: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
  },
  input: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontFamily: fontFamily.regular,
    fontSize: 14,
  },
  metricCard: {
    flex: 1,
    minWidth: "30%",
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: 12,
    gap: 6,
  },
  metricValue: {
    fontFamily: fontFamily.bold,
    fontSize: 19,
  },
  metricLabel: {
    fontFamily: fontFamily.medium,
    fontSize: 11,
  },
});
