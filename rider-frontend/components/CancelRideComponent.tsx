import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { SH, SW, SF } from "@/utilities/fontScaling";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useAppTheme } from "@/hooks/useAppTheme";

interface CancelRideComponentProps {
  onBackPress: () => void;
  onCancelPress: () => void;
  setReason: (reason: { id: string; text: string }) => void;
}

function CancelRideComponent({ onBackPress, onCancelPress, setReason }: CancelRideComponentProps) {
  const { colors } = useAppTheme();
  // Retrieve supportReasons from Redux
  const supportReasons = useSelector((state: any) => state?.supportReasons?.reasons) || {};
  // Assuming cancellation reasons for the user are stored under key "1"
  const cancellationReasons = supportReasons["1"] || {};
  const [selectedReasonId, setSelectedReasonId] = useState<string | null>(null);
  const handleSelect = (id: string) => {
    setSelectedReasonId(id);
    const reasonText = cancellationReasons[id];
    if (typeof reasonText === "string") {
      setReason({ id, text: reasonText });
    }
  };
  return (
    <View style={styles.container}>
      <Text style={[styles.mainText, { color: colors.tokens.text.primary }]}>Do You Really Want To Cancel Ride</Text>
      <View style={[styles.divider, { backgroundColor: colors.tokens.border.subtle }]} />
      <Text style={[styles.descriptionText, { color: colors.tokens.text.secondary }]}>
        You are really close to find a ride. Do you really want to cancel this ride?
      </Text>
      <BottomSheetScrollView style={styles.listContainer}>
        {Object.entries(cancellationReasons).map(([id, reason]) => (
          <TouchableOpacity
            key={id}
            style={styles.optionContainer}
            onPress={() => handleSelect(id)}
          >
            <Ionicons
              name={selectedReasonId === id ? "radio-button-on" : "radio-button-off"}
              size={24}
              color={selectedReasonId === id ? colors.tokens.action.primary : colors.tokens.text.secondary}
            />
            {typeof reason === "string" && (
              <Text style={[styles.optionText, { color: colors.tokens.text.primary }]}>{reason}</Text>
            )}
          </TouchableOpacity>
        ))}
      </BottomSheetScrollView>
      <View style={styles.buttonsContainer}>
        <TouchableOpacity
          style={[styles.confirmButton, { backgroundColor: colors.tokens.action.primary }]}
          onPress={onBackPress}
        >
          <Text style={[styles.confirmButtonText, { color: colors.tokens.action.onPrimary }]}>Back</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.cancelButton, { borderColor: colors.tokens.semantic.error.foreground }]}
          onPress={onCancelPress}
        >
          <Text style={[styles.cancelButtonText, { color: colors.tokens.semantic.error.foreground }]}>Cancel Ride</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 16,
  },
  mainText: {
    fontSize: 20,
    fontWeight: "500",
    textAlign: "center",
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  divider: {
    height: 1,
  },
  descriptionText: {
    fontSize: 14,
    fontWeight: "400",
    paddingHorizontal: 20,
  },
  listContainer: {
    maxHeight: 300,
  },
  optionContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SH(8),
    paddingHorizontal: SW(20),
  },
  optionText: {
    marginLeft: SW(10),
    fontSize: SF(16),
  },
  buttonsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    paddingHorizontal: 20,
    marginBottom: SH(55),
  },
  confirmButton: {
    padding: 15,
    borderRadius: 15,
    alignItems: "center",
    flexBasis: "40%",
  },
  confirmButtonText: {
    fontSize: 18,
    fontWeight: "bold",
  },
  cancelButton: {
    backgroundColor: "transparent",
    padding: 15,
    borderRadius: 15,
    alignItems: "center",
    borderWidth: 1,
    borderStyle: "solid",
    flexBasis: "40%",
  },
  cancelButtonText: {
    fontSize: 18,
    fontWeight: "bold",
  },
});

export default CancelRideComponent;
