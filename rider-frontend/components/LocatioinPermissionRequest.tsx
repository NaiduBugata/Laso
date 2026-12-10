import { Logger } from '@/utilities/utilityFunctions';
import { useLocation } from "@/hooks/useLocation";
import { SF, SW } from "@/utilities/fontScaling";
import { useLocalization } from "@/utilities/LocalizationContext";
import { useAppTheme } from "@/hooks/useAppTheme";
import type { AppTheme } from "@/constants/Colors";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import React, { useEffect } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";

interface PermissionItemProps {
  iconName: string &
    (keyof typeof MaterialIcons.glyphMap | keyof typeof Ionicons.glyphMap);
  iconType: "material" | "ionicons";
  iconColor: string;
  tokens: AppTheme["tokens"];
  title: string;
  description: string;
  onPress: () => Promise<void>;
}

const PermissionItem: React.FC<PermissionItemProps> = ({
  iconName,
  iconType,
  iconColor,
  tokens,
  title,
  description,
  onPress,
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={[
      styles.itemContainer,
      { backgroundColor: tokens.semantic.warning.background },
    ]}
    activeOpacity={0.7}
  >
    <View style={styles.leftIcon}>
      {iconType === "material" ? (
        <MaterialIcons
          name={iconName as keyof typeof MaterialIcons.glyphMap}
          size={24}
          color={iconColor}
        />
      ) : (
        <Ionicons
          name={iconName as keyof typeof Ionicons.glyphMap}
          size={24}
          color={iconColor}
        />
      )}
    </View>
    <View style={styles.textContainer}>
      <Text style={[styles.title, { color: tokens.semantic.warning.foreground }]}>{title}</Text>
      <Text style={[styles.description, { color: tokens.semantic.warning.foreground }]}>{description}</Text>
    </View>
    <MaterialIcons
      name="chevron-right"
      size={24}
      color={tokens.semantic.warning.foreground}
      style={styles.rightIcon}
    />
  </TouchableOpacity>
);

const LocationPermissionRequests = () => {
  const { colors } = useAppTheme();
  const isFocused = useIsFocused();
  const navigation = useNavigation<any>();
  const {
    locationServicesEnabled,
    foregroundPermissionGranted,
    backgroundPermissionGranted,
    hasAskedForeground,
    requestBackgroundPermission,
    requestForegroundPermission,
    initializeLocationServices,
    currentLocation,
    getCurrentLocation,
    } = useLocation();
  const { translations } = useLocalization();
  //
  useEffect(() => {
    const init = async () => {
      await initializeLocationServices();
    };
    if (isFocused) {
      init();
    }
  }, [isFocused]);

  // Force location refresh when coming back to screen
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      if (currentLocation) {
        const loc = await getCurrentLocation();
      }
    });
    return unsubscribe;
  }, [navigation, getCurrentLocation, currentLocation]);

  const handleForegroundPermission = async () => {
    try {
      const granted = await requestForegroundPermission(true);
      if (granted) {
        // Permission was granted, proceed with your logic
        Logger.log("Permission granted");
        getCurrentLocation();
      } else {
        // Permission was denied
        Logger.log("Permission denied");
      }
    } catch (error) {
      Logger.error("Error requesting foreground permission:", error);
    }
  };

  const handleBackgroundPermission = async () => {
    try {
      requestBackgroundPermission();
    } catch (error) {
      Logger.error("Error requesting background permission:", error);
    }
  };

  if (!locationServicesEnabled) {
    return null;
  }
  if (
    foregroundPermissionGranted &&
    backgroundPermissionGranted &&
    locationServicesEnabled
  )
    return null;

  return (
    <View style={[styles.container, { backgroundColor: colors.tokens.background.surface }]}>
      {/* Foreground Permission Request */}
      {hasAskedForeground && !foregroundPermissionGranted && (
        <PermissionItem
          iconType="material"
          iconName="location-on"
          iconColor={colors.tokens.semantic.error.foreground}
          tokens={colors.tokens}
          title={translations.locationPermissionRequired}
          description={translations.enableLocationAccess}
          onPress={() => handleForegroundPermission()}
        />
      )}

      {/* Background Permission Request */}
      {foregroundPermissionGranted &&
        (backgroundPermissionGranted === null || false) && (
          <PermissionItem
            iconType="ionicons"
            iconName="location"
            iconColor={colors.tokens.semantic.information.foreground}
            tokens={colors.tokens}
            title={translations.backgroundLocation}
            description={translations.allowLocationBackground}
            onPress={handleBackgroundPermission}
          />
        )}

      {/* Warning when no permissions are granted */}
      {!foregroundPermissionGranted && !backgroundPermissionGranted && (
        <PermissionItem
          iconType="material"
          iconName="warning"
          iconColor={colors.tokens.semantic.warning.foreground}
          tokens={colors.tokens}
          title={translations.locationAccessDisabled}
          description={translations.featuresWithoutLocation}
          onPress={handleForegroundPermission}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
  },
  itemContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SW(5),
    paddingHorizontal: 20,
  },
  leftIcon: {
    marginRight: 16,
    width: 24,
    alignItems: "center",
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: SF(13),
    fontWeight: "600",
    marginBottom: 4,
  },
  description: {
    fontSize: SF(10),
  },
  rightIcon: {
    marginLeft: 8,
  },
});

export default LocationPermissionRequests;
