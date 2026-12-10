import React from 'react';
import { View, type ViewProps, Dimensions, PixelRatio, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { Colors } from '@/constants/Colors';
import { RootState } from '@/redux/store';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const widthScale = SCREEN_WIDTH / 375; // Base width (iPhone X)
const heightScale = SCREEN_HEIGHT / 812; // Base height (iPhone X)

// Normalize dimensions based on screen size
export function normalizeWidth(size: number): number {
  const newSize = size * widthScale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

export function normalizeHeight(size: number): number {
  const newSize = size * heightScale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

export function normalize(size: number): number {
  const scale = Math.min(widthScale, heightScale);
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
}

export type ThemedViewProps = ViewProps & {
  responsive?: boolean; // Enable responsive sizing
};

export function ThemedView({ 
  style, 
  responsive = false, 
  ...otherProps 
}: ThemedViewProps) {
  const colorScheme = useSelector((state: RootState) => state.theme.mode);

  // Apply responsive scaling to style if enabled
  const processStyle = (inputStyle: any) => {
    if (!inputStyle) return inputStyle;

    const flattenedStyle = StyleSheet.flatten(inputStyle);
    if (!flattenedStyle) return inputStyle;
    const processedStyle = { ...flattenedStyle };
    
    // Scale common dimensional properties
    if (responsive && processedStyle.width && typeof processedStyle.width === 'number') {
      processedStyle.width = normalizeWidth(processedStyle.width);
    }
    if (responsive && processedStyle.height && typeof processedStyle.height === 'number') {
      processedStyle.height = normalizeHeight(processedStyle.height);
    }
    if (responsive && processedStyle.padding && typeof processedStyle.padding === 'number') {
      processedStyle.padding = normalize(processedStyle.padding);
    }
    if (responsive && processedStyle.paddingHorizontal && typeof processedStyle.paddingHorizontal === 'number') {
      processedStyle.paddingHorizontal = normalizeWidth(processedStyle.paddingHorizontal);
    }
    if (responsive && processedStyle.paddingVertical && typeof processedStyle.paddingVertical === 'number') {
      processedStyle.paddingVertical = normalizeHeight(processedStyle.paddingVertical);
    }
    if (responsive && processedStyle.margin && typeof processedStyle.margin === 'number') {
      processedStyle.margin = normalize(processedStyle.margin);
    }
    if (responsive && processedStyle.marginHorizontal && typeof processedStyle.marginHorizontal === 'number') {
      processedStyle.marginHorizontal = normalizeWidth(processedStyle.marginHorizontal);
    }
    if (responsive && processedStyle.marginVertical && typeof processedStyle.marginVertical === 'number') {
      processedStyle.marginVertical = normalizeHeight(processedStyle.marginVertical);
    }
    if (responsive && processedStyle.borderRadius && typeof processedStyle.borderRadius === 'number') {
      processedStyle.borderRadius = normalize(processedStyle.borderRadius);
    }

    const themeColors = Colors[colorScheme];
    if (
      processedStyle.backgroundColor === '#F1F5F9' ||
      processedStyle.backgroundColor === '#F8FAFC'
    ) {
      processedStyle.backgroundColor = themeColors.tokens.background.subtle;
    } else if (
      processedStyle.backgroundColor === '#E2E8F0' ||
      processedStyle.backgroundColor === '#DCE3EF'
    ) {
      processedStyle.backgroundColor = themeColors.tokens.disabled.background;
    }
    if (
      processedStyle.borderColor === '#E2E8F0' ||
      processedStyle.borderColor === '#DCE3EF' ||
      processedStyle.borderColor === '#F1F5F9'
    ) {
      processedStyle.borderColor = themeColors.tokens.border.subtle;
    }

    if (colorScheme === 'dark') {
      if (processedStyle.backgroundColor === Colors.light.tokens.background.canvas) {
        processedStyle.backgroundColor = Colors.dark.tokens.background.canvas;
      } else if (
        processedStyle.backgroundColor === Colors.light.tokens.background.surface ||
        processedStyle.backgroundColor === Colors.light.white
      ) {
        processedStyle.backgroundColor = Colors.dark.tokens.background.surface;
      } else if (processedStyle.backgroundColor === Colors.light.tokens.background.subtle) {
        processedStyle.backgroundColor = Colors.dark.tokens.background.subtle;
      } else if (processedStyle.backgroundColor === Colors.light.tokens.action.primary) {
        processedStyle.backgroundColor = Colors.dark.tokens.action.primary;
      } else if (
        processedStyle.backgroundColor === Colors.light.tokens.selection.background
      ) {
        processedStyle.backgroundColor = Colors.dark.tokens.selection.background;
      } else if (
        processedStyle.backgroundColor === Colors.light.tokens.semantic.warning.background
      ) {
        processedStyle.backgroundColor = Colors.dark.tokens.semantic.warning.background;
      } else if (
        processedStyle.backgroundColor === Colors.light.tokens.semantic.error.background
      ) {
        processedStyle.backgroundColor = Colors.dark.tokens.semantic.error.background;
      } else if (
        processedStyle.backgroundColor === Colors.light.tokens.semantic.information.background
      ) {
        processedStyle.backgroundColor =
          Colors.dark.tokens.semantic.information.background;
      }
      if (processedStyle.borderColor === Colors.light.tokens.border.subtle) {
        processedStyle.borderColor = Colors.dark.tokens.border.subtle;
      } else if (processedStyle.borderColor === Colors.light.tokens.border.control) {
        processedStyle.borderColor = Colors.dark.tokens.border.control;
      } else if (processedStyle.borderColor === Colors.light.tokens.action.primary) {
        processedStyle.borderColor = Colors.dark.tokens.action.primary;
      } else if (processedStyle.borderColor === Colors.light.secondary_gray) {
        processedStyle.borderColor = Colors.dark.tokens.border.control;
      } else if (
        processedStyle.borderColor === Colors.light.tokens.background.surface ||
        processedStyle.borderColor === Colors.light.white
      ) {
        processedStyle.borderColor = Colors.dark.tokens.border.subtle;
      }
    }

    return processedStyle;
  };

  const processedStyle = Array.isArray(style) 
    ? style.map(processStyle)
    : processStyle(style);

  return <View style={processedStyle} {...otherProps} />;
}
