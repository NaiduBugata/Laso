import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, CommonActions } from '@react-navigation/native';
import { ScreenRouteNames } from "@/routes";
import { useAppTheme } from "@/hooks/useAppTheme";

export default function MapHeader({ title = "" }) {
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();

  const handleBackNavigation = () => {
    // Check if we can go back to a previous screen
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // If there's no screen to go back to, reset to MAIN_APP
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: ScreenRouteNames.MAIN_APP }]
        })
      );
    }
  };
  
  return (
    <View style={styles.header}>
      <TouchableOpacity
        onPress={handleBackNavigation}
        style={[
          styles.backButton,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.control,
          },
        ]}
      >
        <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
      </TouchableOpacity>
      <Text style={[styles.headerText, { color: colors.tokens.text.primary }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 30,
  },
  backButton: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 5,
    // Shadow properties for iOS
    shadowColor: "#000", // Shadow color
    shadowOffset: { width: 0, height: 2 }, // Offset
    shadowOpacity: 0.25, // Opacity
    shadowRadius: 3.5, // Radius
    // Elevation for Android
    elevation: 5, // Elevation for Android
  },
  headerText: {
    fontSize: 18,
    fontWeight: "semibold",
    marginLeft: 10,
  },
});
