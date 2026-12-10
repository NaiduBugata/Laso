import { Logger } from '@/utilities/utilityFunctions';
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import { Colors } from "@/constants";
import { RootState } from "@/redux/store";
import { useToast } from "@/utilities";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Button from "@/components/Button";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "@/utils/scalingUtils";
import React, { useState } from "react";
import { Alert, Linking, StyleSheet, TouchableOpacity } from "react-native";
import { TextInput, Avatar } from "react-native-paper";
import { useDispatch, useSelector } from "react-redux";
import { setUserData } from "@/redux/slice/authSlice";
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import dayjs from 'dayjs';
import DateTimePicker from "react-native-ui-datepicker";
import { useLocalization } from "@/utilities/LocalizationContext";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { ScreenRouteNames } from "@/routes";
import { IMAGES } from "@/assets/images";
import { patchReq, postReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { useAppTheme } from "@/hooks/useAppTheme";

interface EditProfileScreenProps {
  navigation: any;
}

const EditProfileScreen: React.FC<EditProfileScreenProps> = ({ navigation }) => {
  const dispatch = useDispatch();
  const { colors } = useAppTheme();
  const { translations } = useLocalization();
  const { showToast } = useToast();
  const {userData} = useSelector((state: RootState) => state.auth);

  const [name, setName] = useState(userData?.name || "");
  const [email, setEmail] = useState(userData?.email || "");
  const [dob, setDob] = useState<string | undefined>(userData?.dob);
  const [profileImage, setProfileImage] = useState<string | undefined>(userData?.avatarUrl || userData?.profile_image);
  const [profileImageBase64, setProfileImageBase64] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [loading, setLoading] = useState(false);
Logger.log("userData",userData)
  const processImage = async (uri: string) => {
    try {
      // Resize and compress the image
      const manipulatedImage = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 500, height: 500 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manipulatedImage.base64) {
        setProfileImageBase64(manipulatedImage.base64);
      }
      return manipulatedImage.uri;
    } catch (error) {
      Logger.error("Error processing image:", error);
      throw error;
    }
  };

  const pickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) {
          Alert.alert("Photo access is off", "Allow photo access in Settings to choose a profile picture.", [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ]);
        } else {
          showToast("error", "Photo access is needed to choose a profile picture.");
        }
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!result.canceled && result.assets[0].uri) {
        const processedUri = await processImage(result.assets[0].uri);
        setProfileImage(processedUri);
      }
    } catch (error) {
      Logger.error("Error picking image:", error);
      showToast("error", translations.imagePickerError || "Failed to pick image");
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) {
          Alert.alert("Camera access is off", "Allow camera access in Settings to take a profile picture.", [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ]);
        } else {
          showToast("error", "Camera access is needed to take a profile picture.");
        }
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setProfileImage(await processImage(result.assets[0].uri));
      }
    } catch (error) {
      Logger.error("Error taking profile photo", error);
      showToast("error", "Failed to take a profile photo.");
    }
  };

  const handleSubmit = async () => {
    try {
      if (!name.trim()) {
        showToast("error", "Enter your name to continue.");
        return;
      }
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        showToast("error", "Enter a valid email address.");
        return;
      }
      setLoading(true);
      if (!LASO_SIMULATION_MODE) {
        let nextAvatarUrl = profileImage || undefined;
        if (profileImageBase64) {
          const uploaded = await postReq({
            url: "storage/upload",
            data: {
              purpose: "avatar",
              mimeType: "image/jpeg",
              base64Data: profileImageBase64,
            },
          });
          if (uploaded?.viewUrl) nextAvatarUrl = uploaded.viewUrl;
        }
        const parts = name.trim().split(/\s+/);
        const firstName = parts[0] || name.trim();
        const lastName = parts.slice(1).join(" ");
        const updatedUser = await patchReq({
          url: "users/me",
          data: {
            firstName,
            lastName,
            ...(email.trim() ? { email: email.trim() } : {}),
            ...(nextAvatarUrl && !nextAvatarUrl.startsWith("file://") ? { avatarUrl: nextAvatarUrl } : {}),
          },
        });
        dispatch(setUserData({ ...userData, ...updatedUser }));
        showToast("success", translations.profileUpdateSuccess || "Profile updated successfully");
        navigation.navigate(ScreenRouteNames.MAIN_APP, {
          screen: ScreenRouteNames.MY_ACCOUNT,
        });
        return;
      }

      const updatedProfile = LocalSimulationService.updateProfile({
        name: name.trim(),
        email: email.trim(),
        dob: dob ? dayjs(dob).format("YYYY-MM-DD") : undefined,
        image: profileImage || null,
        profile_image: profileImage || null,
      });
      dispatch(setUserData({ ...userData, ...updatedProfile }));
      showToast("success", translations.profileUpdateSuccess || "Profile updated successfully");
      navigation.navigate(ScreenRouteNames.MAIN_APP, {
        screen: ScreenRouteNames.MY_ACCOUNT,
      });
    } catch (error: any) {
      Logger.error("Unable to save profile locally", error);
      showToast("error", error.message || translations.profileUpdateError || "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper backgroundColor={colors.background}>
        <HeaderWithBack
          title={translations.editProfile || "Edit Profile"}
          style={{ backgroundColor: colors.tokens.background.surface }}
        />
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <TouchableOpacity
            onPress={() => Alert.alert("Profile Photo", "Choose how to update your picture.", [
              { text: "Take Photo", onPress: takePhoto },
              { text: "Choose from Photos", onPress: pickImage },
              { text: "Cancel", style: "cancel" },
            ])}
            style={styles.avatarContainer}
          >
            <Avatar.Image
              size={100}
              source={
                profileImage || userData?.image || userData?.profile_image
                  ? { uri: profileImage || userData?.image || userData?.profile_image }
                  : IMAGES.APP_ICON
              }
            />
          </TouchableOpacity>

          <TextInput
            label={translations.name || "Name"}
            value={name}
            onChangeText={setName}
            style={[
              styles.input,
              { backgroundColor: colors.tokens.background.surface },
            ]}
            mode="outlined"
          />

          <TextInput
            label={translations.email || "Email"}
            value={email}
            onChangeText={setEmail}
            style={[
              styles.input,
              { backgroundColor: colors.tokens.background.surface },
            ]}
            mode="outlined"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <TouchableOpacity
            onPress={() => setShowDatePicker(true)}
            style={styles.dobContainer}
          >
            <TextInput
              label={translations.dateOfBirth || "Date of Birth"}
              value={dob ? dayjs(dob).format("DD-MM-YYYY") : ""}
              editable={false}
              style={[
                styles.input,
                { backgroundColor: colors.tokens.background.surface },
              ]}
              mode="outlined"
              right={<TextInput.Icon icon="calendar" />}
            />
          </TouchableOpacity>

          {showDatePicker && (
            <ThemedView
              style={[
                styles.datePickerContainer,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderRadius: colors.tokens.radius.card,
                },
              ]}
            >
              <DateTimePicker
                mode="single"
                date={dob ? dayjs(dob).toDate() : undefined}
                onChange={({ date }) => {
                  if (date) {
                    setDob(dayjs(date).format("YYYY-MM-DD"));
                  }
                  setShowDatePicker(false);
                }}
                maxDate={new Date()}
              />
            </ThemedView>
          )}

          <Button
            onPress={handleSubmit}
            style={[
              styles.button,
              {
                backgroundColor: colors.tokens.action.primary,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            disabled={loading}
          >
            {translations.save || "Save"}
          </Button>
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: ResponsiveSpacing.large,
  },
  avatarContainer: {
    alignSelf: "center",
    marginBottom: ResponsiveSpacing.large,
  },
  input: {
    marginBottom: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.background,
  },
  dobContainer: {
    marginBottom: ResponsiveSpacing.medium,
  },
  datePickerContainer: {
    backgroundColor: Colors.light.background,
    borderRadius: normalizeWidth(8),
    marginBottom: ResponsiveSpacing.medium,
    padding: ResponsiveSpacing.medium,
  },
  button: {
    marginTop: ResponsiveSpacing.large,
    backgroundColor: Colors.light.primary,
    borderRadius: normalizeWidth(8),
    paddingVertical: ResponsiveSpacing.medium,
    paddingHorizontal: ResponsiveSpacing.large,
  },
});

export default EditProfileScreen;
