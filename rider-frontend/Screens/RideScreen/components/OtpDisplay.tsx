import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useAppTheme } from '@/hooks/useAppTheme';

interface OtpDisplayProps {
  otp?: string;
  title?: string;
  subtitle?: string;
}

const OtpDisplay: React.FC<OtpDisplayProps> = ({ 
  otp, 
  title = "Ride Code",
  subtitle = "Your booking code"
}) => {
  const { colors } = useAppTheme();
  // Split OTP into individual digits with proper null/undefined checking
  const otpDigits = otp && typeof otp === 'string' ? otp.split('') : [];

  // Show loading state if no OTP is available
  if (!otp || typeof otp !== 'string' || otp.length === 0) {
    return (
      <ThemedView
        style={[
          styles.container,
          {
            backgroundColor: colors.tokens.background.surface,
            borderRadius: colors.tokens.radius.card,
          },
        ]}
      >
        <ThemedText
          style={[styles.title, { color: colors.tokens.text.primary }]}
          fontWeight="semibold"
        >
          {title}
        </ThemedText>
        <ThemedText style={styles.subtitle} fontWeight="medium">Generating OTP...</ThemedText>
        
        <ThemedView style={styles.otpContainer}>
          {[1, 2, 3, 4].map((_, index) => (
            <ThemedView
              key={index}
              style={[
                styles.otpBox,
                styles.loadingBox,
                {
                  backgroundColor: colors.tokens.background.subtle,
                  borderColor: colors.tokens.border.control,
                },
              ]}
            >
              <ThemedText
                style={[
                  styles.otpDigit,
                  styles.loadingText,
                  { color: colors.tokens.text.secondary },
                ]}
                fontWeight="semibold"
              >
                -
              </ThemedText>
            </ThemedView>
          ))}
        </ThemedView>
      </ThemedView>
    );
  }

  return (
    <ThemedView
      style={[
        styles.container,
        {
          backgroundColor: colors.tokens.background.surface,
          borderRadius: colors.tokens.radius.card,
        },
      ]}
    >
      <ThemedText
        style={[styles.title, { color: colors.tokens.text.primary }]}
        fontWeight="semibold"
      >
        {title}
      </ThemedText>
      <ThemedText style={styles.subtitle} fontWeight="medium">{subtitle}</ThemedText>
      
      <ThemedView style={styles.otpContainer}>
        {otpDigits.map((digit, index) => (
          <ThemedView
            key={index}
            style={[
              styles.otpBox,
              {
                backgroundColor: colors.tokens.background.subtle,
                borderColor: colors.tokens.border.control,
              },
            ]}
          >
            <ThemedText
              style={[styles.otpDigit, { color: colors.tokens.text.primary }]}
              fontWeight="semibold"
            >
              {digit}
            </ThemedText>
          </ThemedView>
        ))}
      </ThemedView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.light.white,
    borderRadius: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: normalizeHeight(2) },
    shadowOpacity: 0.1,
    shadowRadius: normalizeWidth(4),
    elevation: 3,
  },
  title: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.primary,
    marginBottom: ResponsiveSpacing.tiny,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    textAlign: 'center',
    marginBottom: ResponsiveSpacing.medium,
    lineHeight: ResponsiveFontSizes.small * 1.4,
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: ResponsiveSpacing.tiny,
  },
  otpBox: {
    width: normalizeWidth(36),
    height: normalizeHeight(44),
    backgroundColor: Colors.light.background,
    borderRadius: ResponsiveSpacing.tiny,
    borderWidth: normalizeWidth(2),
    borderColor: Colors.light.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: normalizeHeight(1) },
    shadowOpacity: 0.05,
    shadowRadius: normalizeWidth(2),
    elevation: 1,
  },
  otpDigit: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.tertiary,
  },
  loadingBox: {
    backgroundColor: Colors.light.background,
  },
  loadingText: {
    color: Colors.light.secondary_gray,
  },
});

export default OtpDisplay; 