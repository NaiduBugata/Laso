import React from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { Colors } from "@/constants/Colors";
import { useAppTheme } from "@/hooks/useAppTheme";

// Define the types for the props
interface RadioButtonProps {
  selected: boolean;
  onPress: () => void;
}

const RadioButton: React.FC<RadioButtonProps> = ({ selected, onPress }) => {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.radioButton,
        { borderColor: colors.tokens.border.control },
      ]}
    >
      {selected ? (
        <View
          style={[
            styles.radioButtonInner,
            { backgroundColor: colors.tokens.selection.foreground },
          ]}
        />
      ) : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  radioButton: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.light.tokens.border.control,
    alignItems: "center",
    justifyContent: "center",
  },
  radioButtonInner: {
    height: 12,
    width: 12,
    borderRadius: 6,
    backgroundColor: Colors.light.tokens.selection.foreground,
  },
});

export default RadioButton;
