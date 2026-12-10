import { Colors } from "@/constants";
import { SW } from "@/utilities/fontScaling";
import { ThemedText } from "@/components/ThemedText";
import { ResponsiveFontSizes, ResponsiveSpacing } from "@/utils/scalingUtils";
import React, { useState } from "react";
import {
  Pressable,
  StyleProp,
  StyleSheet,
  TextStyle,
  ViewStyle,
} from "react-native";
import { ActivityIndicator } from "react-native-paper";
import { useAppTheme } from "@/hooks/useAppTheme";

interface CustomButtonProps {
  children: React.ReactNode;
  onPress: () => void;
  mode?: 'contained' | 'outlined' | 'text';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  allowFontScaling?: boolean;
}

const Button: React.FC<CustomButtonProps> = ({
  children,
  onPress,
  mode = "contained",
  disabled = false,
  loading = false,
  style,
  textStyle,
  allowFontScaling = true,
}) => {
  const { colors } = useAppTheme();
  const [isFocused, setIsFocused] = useState(false);
  const getButtonStyle = (): StyleProp<ViewStyle> => {
    const baseStyles: StyleProp<ViewStyle>[] = [styles.buttonBase];
    
    switch (mode) {
      case 'contained':
        baseStyles.push(styles.containedButton);
        break;
      case 'outlined':
        baseStyles.push(styles.outlinedButton);
        break;
      case 'text':
        baseStyles.push(styles.textButton);
        break;
    }
    
    if (disabled) {
      baseStyles.push(styles.disabledButton);
    }
    
    if (style) baseStyles.push(style);
    
    return baseStyles;
  };
  
  const getTextColor = () => {
    if (disabled) return colors.tokens.disabled.foreground;
    
    switch (mode) {
      case 'contained':
        return colors.tokens.action.onPrimary;
      case 'outlined':
      case 'text':
        return colors.tokens.text.primary;
      default:
        return colors.tokens.text.primary;
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        getButtonStyle(),
        mode === 'contained' && {
          backgroundColor: disabled
            ? colors.tokens.disabled.background
            : pressed
              ? colors.tokens.action.pressed
              : colors.tokens.action.primary,
        },
        mode === 'outlined' && {
          borderColor: pressed
            ? colors.tokens.action.pressed
            : colors.tokens.action.primary,
        },
        disabled && {
          backgroundColor: colors.tokens.disabled.background,
          borderColor: colors.tokens.border.subtle,
        },
        isFocused && {
          borderWidth: 2,
          borderColor: colors.tokens.focus.ring,
        },
      ]}
      onPress={onPress}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator size="small" color={getTextColor()} />
      ) : (
        <ThemedText
          style={[
            styles.buttonText,
            { color: getTextColor() },
            textStyle,
          ]}
          allowFontScaling={allowFontScaling}
          fontWeight="medium"
          enforceRoboto={true}
        >
          {children}
        </ThemedText>
      )}
    </Pressable>
  );
};

export default Button;
const styles = StyleSheet.create({
  buttonBase: {
    borderRadius: 12,
    paddingHorizontal: ResponsiveSpacing.large,
    paddingVertical: ResponsiveSpacing.medium,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50, // Ensure minimum touch target & room for 15-16sp scaled text
  },
  containedButton: {
    backgroundColor: Colors.light.tokens.action.primary,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
  },
  outlinedButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.light.tokens.action.primary,
  },
  textButton: {
    backgroundColor: 'transparent',
  },
  disabledButton: {
    elevation: 0,
    shadowOpacity: 0,
  },
  buttonText: {
    fontSize: ResponsiveFontSizes.medium,
    lineHeight: 22,
    textAlign: 'center',
    // ThemedText will handle font family and weight
  },
});
