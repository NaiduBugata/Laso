import { Text, TextInput } from 'react-native';

/**
 * Global Font Scaling Configuration
 * 
 * This file provides methods to control font scaling behavior across the entire app.
 * Call setupGlobalFontScaling() in your App.js or index.js to apply global settings.
 */

/**
 * Disable font scaling globally for all Text and TextInput components
 * This prevents system font size settings from affecting your app's layout
 */
export function disableGlobalFontScaling(): void {
  // Disable font scaling for Text components
  if ((Text as any).defaultProps) {
    (Text as any).defaultProps.allowFontScaling = false;
  } else {
    (Text as any).defaultProps = { allowFontScaling: false };
  }

  // Disable font scaling for TextInput components
  if ((TextInput as any).defaultProps) {
    (TextInput as any).defaultProps.allowFontScaling = false;
  } else {
    (TextInput as any).defaultProps = { allowFontScaling: false };
  }
}

/**
 * Enable controlled font scaling with maximum scale limit
 * This allows some scaling but prevents extreme sizes
 */
export function enableControlledFontScaling(maxScale: number = 1.3): void {
  // For controlled scaling, we'll use defaultProps with maxFontSizeMultiplier
  // This is more reliable than overriding render methods
  
  // Set controlled scaling for Text components
  (Text as any).defaultProps = (Text as any).defaultProps || {};
  (Text as any).defaultProps.allowFontScaling = true;
  (Text as any).defaultProps.maxFontSizeMultiplier = maxScale;

  // Set controlled scaling for TextInput components
  (TextInput as any).defaultProps = (TextInput as any).defaultProps || {};
  (TextInput as any).defaultProps.allowFontScaling = true;
  (TextInput as any).defaultProps.maxFontSizeMultiplier = maxScale;
}

/**
 * Setup global font scaling configuration
 * Choose your preferred approach:
 * - 'disable': Completely disable font scaling (recommended for complex UIs)
 * - 'controlled': Allow limited font scaling with maximum multiplier
 */
export function setupGlobalFontScaling(
  mode: 'disable' | 'controlled' = 'disable',
  maxScale: number = 1.3
): void {
  if (mode === 'disable') {
    disableGlobalFontScaling();
    console.log('🔧 Global font scaling disabled');
  } else if (mode === 'controlled') {
    enableControlledFontScaling(maxScale);
    console.log(`🔧 Controlled font scaling enabled with max scale: ${maxScale}`);
  }
}

/**
 * Reset font scaling to React Native defaults
 * Use this if you need to restore original behavior
 */
export function resetFontScaling(): void {
  if ((Text as any).defaultProps) {
    delete (Text as any).defaultProps.allowFontScaling;
    delete (Text as any).defaultProps.maxFontSizeMultiplier;
  }
  
  if ((TextInput as any).defaultProps) {
    delete (TextInput as any).defaultProps.allowFontScaling;
    delete (TextInput as any).defaultProps.maxFontSizeMultiplier;
  }
  
  console.log('🔧 Font scaling reset to defaults');
}
