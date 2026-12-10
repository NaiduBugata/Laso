import ErrorBoundary from "@/components/ErrorBoundary";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { ENDPOINTS } from "@/config";
import { cacheManager, getReqWithCache } from "@/config/apiCacheWrapper";
import {
  EXPLORE_GRID_ITEMS,
  ExploreCategory,
  ExploreGridItem,
  openExploreService,
} from "@/constants/rideServices";
import { useAppTheme } from "@/hooks/useAppTheme";
import { setRideTypes, setVehicleSegments } from "@/redux/slice/RideSlice";
import { ScreenRouteNames } from "@/routes";
import { useLocalization } from "@/utilities/LocalizationContext";
import { Logger } from "@/utilities/utilityFunctions";
import {
  ResponsiveSpacing,
  normalizeHeight,
  normalizeWidth,
} from "@/utils/scalingUtils";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { DrawerNavigationProp } from "@react-navigation/drawer";
import { useNavigation } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";

const ServicesScreen = () => {
  const { colors } = useAppTheme();
  const navigation = useNavigation<DrawerNavigationProp<any>>();
  const dispatch = useDispatch<any>();
  const { translations } = useLocalization();
  const { rideTypes, vehicleSegments } = useSelector((state: any) => state?.rides || {});
  const [refreshing, setRefreshing] = useState(false);

  const loadCatalogData = useCallback(
    async (useCache = true) => {
      const fetchRideTypes = async () => {
        try {
          if (!useCache) {
            cacheManager.invalidateCache(ENDPOINTS.GET_REQUEST_TYPE);
          }
          const response = await getReqWithCache({
            url: ENDPOINTS.GET_REQUEST_TYPE,
            data: {},
            server: 1,
          });
          dispatch(setRideTypes({ rideTypes: response }));
        } catch (error) {
          Logger.error("Error fetching ride types on ServicesScreen:", error);
        }
      };

      const fetchVehicleSegments = async () => {
        try {
          if (!useCache) {
            cacheManager.invalidateCache(ENDPOINTS.GET_VEHICLE_SEGMENTS);
          }
          const response = await getReqWithCache({
            url: ENDPOINTS.GET_VEHICLE_SEGMENTS,
            data: {},
            server: 1,
          });
          if (response?.data) {
            dispatch(setVehicleSegments({ vehicleSegments: response.data }));
          }
        } catch (error) {
          Logger.error("Error fetching vehicle segments on ServicesScreen:", error);
        }
      };

      await Promise.all([fetchRideTypes(), fetchVehicleSegments()]);
    },
    [dispatch],
  );

  useEffect(() => {
    const missingRideTypes = !rideTypes;
    const missingSegments = !Array.isArray(vehicleSegments) || vehicleSegments.length === 0;
    if (missingRideTypes || missingSegments) {
      void loadCatalogData(true);
    }
  }, [loadCatalogData, rideTypes, vehicleSegments]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadCatalogData(false).finally(() => {
      setRefreshing(false);
    });
  }, [loadCatalogData]);

  const handleBackPress = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate(ScreenRouteNames.HOME_SCREEN);
  }, [navigation]);

  const handleServicePress = (category: ExploreCategory) => {
    openExploreService({
      category,
      dispatch,
      navigation,
      rideTypes,
      vehicleSegments,
    });
  };

  const renderServiceItem = ({ item }: { item: ExploreGridItem }) => {
    if ("placeholder" in item) {
      return <View style={styles.serviceItem} />;
    }

    const label = translations[item.translationKey] || item.label;
    return (
      <TouchableOpacity
        key={item.id}
        onPress={() => handleServicePress(item)}
        style={styles.serviceItem}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <ThemedView
          style={[
            styles.serviceItemContent,
            { backgroundColor: colors.tokens.background.subtle },
          ]}
        >
          <MaterialCommunityIcons
            name={item.icon}
            size={27}
            color={colors.tokens.navigation.active}
          />
          <ThemedText
            style={[styles.serviceItemText, { color: colors.tokens.text.primary }]}
            numberOfLines={2}
            fontWeight="medium"
          >
            {label}
          </ThemedText>
        </ThemedView>
      </TouchableOpacity>
    );
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper scrollEnabled={false} backgroundColor={colors.tokens.background.canvas}>
        <ThemedView
          style={[
            styles.container,
            { backgroundColor: colors.tokens.background.canvas },
          ]}
        >
          <View style={styles.header}>
            <HeaderWithBack
              title={translations.services || "Services"}
              style={{ backgroundColor: colors.tokens.background.canvas }}
              onBackPress={handleBackPress}
            />
          </View>

          <FlatList
            data={EXPLORE_GRID_ITEMS}
            renderItem={renderServiceItem}
            keyExtractor={(item) => item.id}
            numColumns={3}
            columnWrapperStyle={styles.serviceRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.gridContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.tokens.action.primary]}
                tintColor={colors.tokens.action.primary}
              />
            }
            ListHeaderComponent={
              <ThemedText
                style={[styles.sectionTitle, { color: colors.tokens.text.primary }]}
                fontWeight="semibold"
              >
                {translations.explore || "Explore"}
              </ThemedText>
            }
          />
        </ThemedView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  header: {
    paddingTop: ResponsiveSpacing.small,
    paddingBottom: ResponsiveSpacing.small,
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    marginTop: ResponsiveSpacing.small,
    marginBottom: ResponsiveSpacing.medium,
  },
  gridContent: {
    paddingBottom: ResponsiveSpacing.xlarge,
  },
  serviceRow: {
    justifyContent: "space-between",
  },
  serviceItem: {
    width: "31.5%",
    marginBottom: ResponsiveSpacing.small,
  },
  serviceItemContent: {
    minHeight: normalizeHeight(102),
    borderRadius: normalizeWidth(16),
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: ResponsiveSpacing.tiny,
    paddingVertical: ResponsiveSpacing.small,
  },
  serviceItemText: {
    textAlign: "center",
    fontSize: 14,
    lineHeight: 19,
    marginTop: ResponsiveSpacing.tiny,
  },
});

export default ServicesScreen;
