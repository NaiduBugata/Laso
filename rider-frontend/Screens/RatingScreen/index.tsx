import React, { useState } from "react";
import { Alert, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { postReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";

const RatingScreen = () => {
  const { params } = useRoute<any>();
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const submitRating = async () => {
    if (!params?.rideId) {
      Alert.alert("Ride unavailable", "This ride could not be found.");
      return;
    }
    if (rating < 1) {
      Alert.alert("Choose a rating", "Select one to five stars to continue.");
      return;
    }
    try {
      if (LASO_SIMULATION_MODE) {
        LocalSimulationService.saveRideReview(params.rideId, rating, comment.trim());
      } else {
        await postReq({
          url: "consumer/review-ride",
          data: { rideId: params.rideId, rating, review: comment.trim() },
        });
      }
      Alert.alert("Thank you", "Your rating has been submitted.");
      navigation.goBack();
    } catch (error) {
      Alert.alert("Rating not saved", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Rate Your Ride" />
        <View style={styles.content}>
          <ThemedText style={styles.title} fontWeight="semibold">How was your ride?</ThemedText>
          <ThemedText style={[styles.description, { color: colors.secondary_gray }]}>
            Share feedback on your driver and trip experience.
          </ThemedText>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((value) => (
              <TouchableOpacity key={value} onPress={() => setRating(value)} accessibilityLabel={`${value} stars`}>
                <Ionicons
                  name={value <= rating ? "star" : "star-outline"}
                  size={38}
                  color="#E5A900"
                />
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Add a comment (optional)"
            placeholderTextColor={colors.secondary_gray}
            multiline
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
          />
          <TouchableOpacity
            style={[
              styles.button,
              {
                backgroundColor: colors.tokens.action.primary,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            onPress={submitRating}
          >
            <ThemedText
              style={[
                styles.buttonText,
                { color: colors.tokens.action.onPrimary },
              ]}
            >
              Submit Rating
            </ThemedText>
          </TouchableOpacity>
        </View>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  content: { alignItems: "center", paddingTop: ResponsiveSpacing.large },
  title: { fontSize: ResponsiveFontSizes.large, textAlign: "center" },
  description: { fontSize: ResponsiveFontSizes.small, marginTop: ResponsiveSpacing.small },
  stars: { flexDirection: "row", marginVertical: ResponsiveSpacing.large },
  input: { minHeight: normalizeWidth(110), width: "100%", borderWidth: 1, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.medium, textAlignVertical: "top" },
  button: { minHeight: normalizeWidth(50), alignItems: "center", justifyContent: "center", borderRadius: normalizeWidth(12), width: "100%", marginTop: ResponsiveSpacing.medium },
  buttonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
});

export default RatingScreen;
