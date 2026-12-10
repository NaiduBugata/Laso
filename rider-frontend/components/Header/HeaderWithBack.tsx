import {
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
  TextStyle,
} from "react-native";
import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { useNavigation } from "@react-navigation/native";
import { SF, SW } from "@/utilities/fontScaling";
import { ThemedText } from "../ThemedText";
import { ThemedView } from "../ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing } from "@/utils/scalingUtils";
import { useAppTheme } from "@/hooks/useAppTheme";

interface HeaderWithBackProps {
  title?: string; // Mark title as optional
  style?: ViewStyle; // Style prop for the header
  titleStyle?: TextStyle; // Style prop for the title
  onBackPress?: () => void;
}

const HeaderWithBack: React.FC<HeaderWithBackProps> = ({
  title,
  style,
  titleStyle,
  onBackPress,
}) => {
  const navigation = useNavigation();
  const { colors } = useAppTheme();

  const handleBackNavigation = () => {
    if (onBackPress) {
      onBackPress();
      return;
    }
    
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return (
    <ThemedView
      style={[
        styles.header,
        {
          backgroundColor: colors.tokens.background.surface,
        },
        style,
      ]}
    >
      <TouchableOpacity
        onPress={handleBackNavigation}
        style={[
          styles.backButton,
          {
            borderColor: colors.tokens.border.control,
            backgroundColor: colors.tokens.background.surface,
            borderRadius: colors.tokens.radius.control,
          },
        ]}
      >
        <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
      </TouchableOpacity>
      {title && ( // Conditionally render title if it exists
        <ThemedText 
          style={[styles.headerText, titleStyle]}
          type="defaultSemiBold"
          allowFontScaling
        >
          {title}
        </ThemedText>
      )}
    </ThemedView>
  );
};

export default HeaderWithBack;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.light.tokens.background.surface,
  },
  backButton: {
    borderWidth: 1,
    borderColor: Colors.light.tokens.border.control,
    borderRadius: ResponsiveSpacing.small, // Using responsive spacing
    backgroundColor: Colors.light.tokens.background.surface,
    padding: ResponsiveSpacing.tiny, // Using responsive spacing
  },
  headerText: {
    fontSize: ResponsiveFontSizes.large, // Using responsive font size
    fontWeight: "600",
    marginLeft: ResponsiveSpacing.small, // Using responsive spacing
  },
});
