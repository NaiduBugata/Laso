// Label.tsx
import { Colors } from '@/constants';
import { ResponsiveFontSizes, ResponsiveSpacing } from '@/utils/scalingUtils';
import React from 'react';
import { StyleSheet, TextStyle } from 'react-native';
import { ThemedText } from '@/components/ThemedText';

interface LabelProps {
  text: string;
  style?: TextStyle;  // Optional style for custom label styles
}

const Label: React.FC<LabelProps> = ({ text, style }) => {
  return (
    <ThemedText 
      style={[styles.label, style]}
      fontWeight="semibold"
    >
      {text}
    </ThemedText>
  );
};

export default Label;

const styles = StyleSheet.create({
  label: {
    fontSize: ResponsiveFontSizes.medium,
    marginVertical: ResponsiveSpacing.small,  // Space between label and field
    color: Colors.light.tokens.text.primary,
    // ThemedText will handle fontWeight and fontFamily
  },
});
