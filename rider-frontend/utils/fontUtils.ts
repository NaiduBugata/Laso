import { TextStyle, Platform } from 'react-native';
import { ROBOTO_FONTS } from '../assets';

/**
 * Font Utilities for consistent Roboto font usage
 * These utilities ensure Roboto fonts are always used regardless of system settings
 * Handles both iOS and Android font naming conventions
 */

// Removed Android-specific font mapping to eliminate duplicacy
// Using unified ROBOTO_FONTS from assets/index.tsx for all platforms

export type RobotoFontWeight = 'regular' | 'medium' | 'semibold' | 'bold';

/**
 * Get Roboto font style for a specific weight
 * This ensures consistent font family usage across the app
 * Uses unified ROBOTO_FONTS configuration for all platforms
 */
export function getRobotoFont(weight: RobotoFontWeight = 'regular'): TextStyle {
  const fontConfig = ROBOTO_FONTS[weight];
  
  return {
    ...fontConfig,
    // Force font family to prevent system font override
    fontFamily: fontConfig.fontFamily,
  };
}

/**
 * Create a text style with Roboto font and additional properties
 * Platform-aware font family selection
 */
export function createRobotoTextStyle(
  weight: RobotoFontWeight = 'regular',
  additionalStyles: TextStyle = {}
): TextStyle {
  const fontConfig = ROBOTO_FONTS[weight];
  
  return {
    ...getRobotoFont(weight),
    ...additionalStyles,
    // Ensure fontFamily is not overridden by additionalStyles
    fontFamily: fontConfig.fontFamily,
  };
}

/**
 * Predefined Roboto text styles for common use cases
 */
export const RobotoTextStyles = {
  // Headers
  h1: createRobotoTextStyle('bold', { fontSize: 32, lineHeight: 40 }),
  h2: createRobotoTextStyle('bold', { fontSize: 28, lineHeight: 36 }),
  h3: createRobotoTextStyle('bold', { fontSize: 24, lineHeight: 32 }),
  h4: createRobotoTextStyle('semibold', { fontSize: 20, lineHeight: 28 }),
  h5: createRobotoTextStyle('semibold', { fontSize: 18, lineHeight: 26 }),
  h6: createRobotoTextStyle('semibold', { fontSize: 16, lineHeight: 24 }),

  // Body text
  body1: createRobotoTextStyle('regular', { fontSize: 16, lineHeight: 24 }),
  body2: createRobotoTextStyle('regular', { fontSize: 14, lineHeight: 22 }),
  
  // Special text
  caption: createRobotoTextStyle('regular', { fontSize: 12, lineHeight: 18 }),
  overline: createRobotoTextStyle('medium', { fontSize: 10, lineHeight: 16, letterSpacing: 1.5 }),
  
  // Interactive elements
  button: createRobotoTextStyle('semibold', { fontSize: 14, lineHeight: 20, letterSpacing: 0.25 }),
  link: createRobotoTextStyle('regular', { fontSize: 16, lineHeight: 24, textDecorationLine: 'underline' }),
  
  // Form elements
  label: createRobotoTextStyle('medium', { fontSize: 14, lineHeight: 20 }),
  input: createRobotoTextStyle('regular', { fontSize: 16, lineHeight: 24 }),
  helper: createRobotoTextStyle('regular', { fontSize: 12, lineHeight: 18 }),
  error: createRobotoTextStyle('regular', { fontSize: 12, lineHeight: 18, color: '#d32f2f' }),
};

/**
 * Enforce Roboto font on any existing style object
 * Use this to override system fonts on existing components
 */
export function enforceRobotoFont(
  existingStyle: TextStyle,
  weight: RobotoFontWeight = 'regular'
): TextStyle {
  return {
    ...existingStyle,
    ...getRobotoFont(weight),
  };
}

/**
 * Check if a style object has Roboto font family
 * Supports both iOS and Android font naming conventions
 */
export function hasRobotoFont(style: TextStyle): boolean {
  const iosRobotoFamilies = ['Roboto', 'RobotoSemibold', 'RobotoBold'];
  const androidRobotoFamilies = ['Roboto-Regular', 'Roboto-Medium', 'Roboto-Bold', 'Roboto-Light', 'Roboto-Thin', 'Roboto-Black'];
  const allRobotoFamilies = [...iosRobotoFamilies, ...androidRobotoFamilies];
  
  return allRobotoFamilies.includes(style.fontFamily || '');
}

/**
 * Validate and fix font families in a style object
 * Replaces non-Roboto fonts with appropriate Roboto variants
 */
export function validateAndFixFontFamily(style: TextStyle): TextStyle {
  if (hasRobotoFont(style)) {
    return style; // Already using Roboto
  }

  // Determine appropriate Roboto weight based on fontWeight
  let weight: RobotoFontWeight = 'regular';
  
  if (style.fontWeight) {
    const fontWeight = style.fontWeight.toString();
    if (fontWeight === 'bold' || fontWeight === '700' || fontWeight === '800' || fontWeight === '900') {
      weight = 'bold';
    } else if (fontWeight === '600') {
      weight = 'semibold';
    } else if (fontWeight === '500') {
      weight = 'medium';
    }
  }

  return {
    ...style,
    ...getRobotoFont(weight),
  };
}
