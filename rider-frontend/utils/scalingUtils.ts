import { Dimensions, PixelRatio, Platform } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Base dimensions (iPhone X as reference)
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

// Calculate scale factors
const widthScale = SCREEN_WIDTH / BASE_WIDTH;
const heightScale = SCREEN_HEIGHT / BASE_HEIGHT;

/**
 * Normalize font size based on screen width
 * Prevents fonts from becoming too large on bigger screens or too small on Android
 */
export function normalizeFontSize(size: number): number {
  const scale = Math.min(Math.max(widthScale, 0.94), 1.15);
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

/**
 * Normalize width dimensions
 */
export function normalizeWidth(size: number): number {
  const newSize = size * widthScale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

/**
 * Normalize height dimensions
 */
export function normalizeHeight(size: number): number {
  const newSize = size * heightScale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

/**
 * Normalize general dimensions (uses minimum scale to prevent over-scaling)
 */
export function normalize(size: number): number {
  const scale = Math.min(widthScale, heightScale);
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

/**
 * Get responsive padding/margin values
 */
export function getResponsiveSpacing(size: number): number {
  return normalize(size);
}

/**
 * Get responsive border radius
 */
export function getResponsiveBorderRadius(size: number): number {
  return normalize(size);
}

/**
 * Check if device is a tablet
 */
export function isTablet(): boolean {
  const aspectRatio = SCREEN_HEIGHT / SCREEN_WIDTH;
  return aspectRatio < 1.6 && Math.min(SCREEN_WIDTH, SCREEN_HEIGHT) > 600;
}

/**
 * Get device type specific scaling
 */
export function getDeviceTypeScale(): number {
  if (isTablet()) {
    return 1.3; // Slightly larger for tablets
  }
  return 1.0;
}

/**
 * Responsive font sizes for common text types
 */
export const ResponsiveFontSizes = {
  tiny: normalizeFontSize(12),
  small: normalizeFontSize(14),
  regular: normalizeFontSize(15),
  medium: normalizeFontSize(16),
  large: normalizeFontSize(18),
  xlarge: normalizeFontSize(20),
  xxlarge: normalizeFontSize(24),
  title: normalizeFontSize(26),
  largeTitle: normalizeFontSize(28),
};

/**
 * Responsive spacing values
 */
export const ResponsiveSpacing = {
  tiny: getResponsiveSpacing(4),
  small: getResponsiveSpacing(8),
  medium: getResponsiveSpacing(12),
  large: getResponsiveSpacing(16),
  xlarge: getResponsiveSpacing(20),
  xxlarge: getResponsiveSpacing(24),
  huge: getResponsiveSpacing(32),
};

/**
 * Screen dimension utilities
 */
export const ScreenDimensions = {
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
  isSmallScreen: SCREEN_WIDTH < 375,
  isMediumScreen: SCREEN_WIDTH >= 375 && SCREEN_WIDTH < 414,
  isLargeScreen: SCREEN_WIDTH >= 414,
  isTablet: isTablet(),
};
