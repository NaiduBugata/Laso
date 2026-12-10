import React from 'react';
import { Dimensions, PixelRatio, StyleSheet, Text, type TextProps } from 'react-native';
import { useSelector } from 'react-redux';
import { Colors } from '@/constants/Colors';
import { RootState } from '@/redux/store';
import { getRobotoFont, type RobotoFontWeight } from '../utils/fontUtils';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const scale = Math.min(Math.max(SCREEN_WIDTH / 375, 0.94), 1.15); // Bounded screen scale

// Normalize font size based on screen size
function normalize(size: number): number {
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

export type ThemedTextProps = TextProps & {
  color?: string; // Direct color override
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link';
  allowFontScaling?: boolean; // Control font scaling per component
  responsive?: boolean; // Enable responsive sizing
  fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold'; // Roboto font weight options
  enforceRoboto?: boolean; // Force Roboto font family (default: true)
};

export function ThemedText({
  style,
  color,
  type = 'default',
  allowFontScaling = true,
  responsive = true, // Default to true for responsive sizing
  fontWeight,
  enforceRoboto = true, // Default to true to always use Roboto
  ...rest
}: ThemedTextProps) {
  const colorScheme = useSelector((state: RootState) => state.theme.mode);
  const language = useSelector((state: RootState) => state.language.language);
  const shouldEnforceRoboto = enforceRoboto && language === "en";
  const requestedTextColor = color || Colors[colorScheme].tokens.text.primary;
  const textColor =
    colorScheme === 'dark' &&
    (requestedTextColor === Colors.light.tokens.action.onPrimary ||
      requestedTextColor === Colors.light.tokens.background.canvas ||
      requestedTextColor === Colors.light.gray ||
      requestedTextColor === Colors.light.backgroundColor)
      ? Colors.dark.tokens.action.onPrimary
      : requestedTextColor;

  // Get the appropriate style based on type
  const getTypeStyle = () => {
    switch (type) {
      case 'title':
        return responsive ? styles.titleResponsive : styles.title;
      case 'defaultSemiBold':
        return responsive ? styles.defaultSemiBoldResponsive : styles.defaultSemiBold;
      case 'subtitle':
        return responsive ? styles.subtitleResponsive : styles.subtitle;
      case 'link':
        return responsive ? styles.linkResponsive : styles.link;
      default:
        return responsive ? styles.defaultResponsive : styles.default;
    }
  };

  // Get Roboto font style based on fontWeight prop or type
  const getRobotoFontStyle = () => {
    if (!shouldEnforceRoboto) return {};
    
    // If fontWeight is explicitly provided, use it
    if (fontWeight) {
      return getRobotoFont(fontWeight);
    }
    
    // Otherwise, determine font weight based on type
    let weight: RobotoFontWeight = 'regular';
    switch (type) {
      case 'title':
        weight = 'bold';
        break;
      case 'defaultSemiBold':
        weight = 'semibold';
        break;
      case 'subtitle':
        weight = 'bold';
        break;
      case 'link':
        weight = 'regular';
        break;
      default:
        weight = 'regular';
        break;
    }
    
    return getRobotoFont(weight);
  };

  // Separate user styles to prevent font family/weight override
  const userStyles = Array.isArray(style) ? style : [style];
  const robotoFontStyle = getRobotoFontStyle();
  const nativeFontWeight =
    !shouldEnforceRoboto && fontWeight
      ? {
          fontWeight:
            fontWeight === "regular"
              ? "400"
              : fontWeight === "medium"
                ? "500"
                : fontWeight === "semibold"
                  ? "600"
                  : "700",
        }
      : undefined;
  
  // Filter out fontFamily and fontWeight from user styles if enforceRoboto is true
  const filteredUserStyles = shouldEnforceRoboto
    ? userStyles.map(userStyle => {
        if (!userStyle || typeof userStyle !== 'object') return userStyle;
        const { fontFamily, fontWeight, ...otherStyles } = userStyle as any;
        return resolveThemeTextStyle(otherStyles, colorScheme);
      }).filter(Boolean)
    : userStyles
        .filter(Boolean)
        .map(userStyle => resolveThemeTextStyle(userStyle, colorScheme));

  return (
    <Text
      style={[
        { color: textColor },
        getTypeStyle(),
        nativeFontWeight,
        ...filteredUserStyles, // User styles (without font overrides)
        robotoFontStyle, // Roboto font always applied last and cannot be overridden
      ]}
      allowFontScaling={allowFontScaling}
      {...rest}
    />
  );
}

const resolveThemeTextStyle = (
  style: unknown,
  colorScheme: 'light' | 'dark',
) => {
  const flattenedStyle = StyleSheet.flatten(style as any);
  if (!flattenedStyle) return style;
  const resolvedStyle = { ...flattenedStyle };
  if (
    resolvedStyle.color === '#000000' ||
    resolvedStyle.color === '#000' ||
    resolvedStyle.color === '#1A1A1A'
  ) {
    resolvedStyle.color = Colors[colorScheme].tokens.text.primary;
    return resolvedStyle;
  }
  if (
    resolvedStyle.color === '#666666' ||
    resolvedStyle.color === '#64748B' ||
    resolvedStyle.color === '#94A3B8'
  ) {
    resolvedStyle.color = Colors[colorScheme].tokens.text.secondary;
    return resolvedStyle;
  }
  if (colorScheme !== 'dark') return style;
  if (
    resolvedStyle.color === Colors.light.tokens.action.onPrimary ||
    resolvedStyle.color === Colors.light.tokens.background.canvas ||
    resolvedStyle.color === Colors.light.white ||
    resolvedStyle.color === Colors.light.gray ||
    resolvedStyle.color === Colors.light.backgroundColor
  ) {
    resolvedStyle.color = Colors.dark.tokens.action.onPrimary;
  } else if (
    resolvedStyle.color === Colors.light.tokens.text.primary ||
    resolvedStyle.color === Colors.light.tokens.brand.navy ||
    resolvedStyle.color === Colors.light.lightBlack ||
    resolvedStyle.color === Colors.light.icon
  ) {
    resolvedStyle.color = Colors.dark.tokens.text.primary;
  } else if (
    resolvedStyle.color === Colors.light.tokens.action.primary ||
    resolvedStyle.color === Colors.light.tokens.selection.foreground ||
    resolvedStyle.color === Colors.light.tokens.navigation.active
  ) {
    resolvedStyle.color = Colors.dark.tokens.action.primary;
  } else if (
    resolvedStyle.color === Colors.light.tokens.text.secondary
  ) {
    resolvedStyle.color = Colors.dark.tokens.text.secondary;
  } else if (
    resolvedStyle.color === Colors.light.tokens.semantic.warning.foreground
  ) {
    resolvedStyle.color = Colors.dark.tokens.semantic.warning.foreground;
  } else if (
    resolvedStyle.color === Colors.light.tokens.semantic.error.foreground
  ) {
    resolvedStyle.color = Colors.dark.tokens.semantic.error.foreground;
  } else if (
    resolvedStyle.color === Colors.light.tokens.semantic.information.foreground
  ) {
    resolvedStyle.color = Colors.dark.tokens.focus.ring;
  }
  return resolvedStyle;
};

const styles = StyleSheet.create({
  // Original fixed sizes (for backward compatibility)
  default: {
    fontSize: 15,
    lineHeight: 22,
  },
  defaultSemiBold: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: 'bold',
    lineHeight: 27,
  },
  link: {
    lineHeight: 26,
    fontSize: 15,
    color: Colors.light.tokens.semantic.information.foreground,
  },
  
  // Responsive sizes (normalized for different screen sizes)
  defaultResponsive: {
    fontSize: normalize(15),
    lineHeight: normalize(22),
  },
  defaultSemiBoldResponsive: {
    fontSize: normalize(16),
    lineHeight: normalize(23),
    fontWeight: '600',
  },
  titleResponsive: {
    fontSize: normalize(26),
    fontWeight: 'bold',
    lineHeight: normalize(33),
  },
  subtitleResponsive: {
    fontSize: normalize(20),
    fontWeight: 'bold',
    lineHeight: normalize(27),
  },
  linkResponsive: {
    lineHeight: normalize(26),
    fontSize: normalize(15),
    color: Colors.light.tokens.semantic.information.foreground,
  },
});
