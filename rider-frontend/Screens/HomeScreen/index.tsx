import { Logger } from '@/utilities/utilityFunctions';
/* The above code is a TypeScript React component for a HomeScreen in a mobile application. Here is a
summary of what the code is doing: */
import { IMAGES } from "@/assets/images";
import ErrorBoundary from '@/components/ErrorBoundary';
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ENDPOINTS } from "@/config";
import { cacheManager, getReqWithCache } from "@/config/apiCacheWrapper";
import { Colors } from "@/constants/Colors";
import { useAppTheme } from "@/hooks/useAppTheme";
import { CANCELLATION_USER, SUPPORT_TICKET_USER } from "@/constants/Constatns";
import { useLocation } from "@/hooks/useLocation";
import { setActiveRegions } from "@/redux/slice/ActiveRegionsSlice";
import { setActiveRide, setRideTypes, setSelectedSegment, setVehicleSegments } from "@/redux/slice/RideSlice";
import { setModalShownToday } from "@/redux/slice/appConfigSlice";
import { setDropCity } from "@/redux/slice/locationSlice";
import { RootState } from "@/redux/store";
import { ScreenRouteNames } from "@/routes";
import { useLocalization } from "@/utilities/LocalizationContext";
import { fetchSupportReasons } from "@/utilities/supportReasons";
import {
  RIDE_STATUS_CODES
} from "@/utilities/utilityFunctions";
import { isValidCoordinate } from "@/src/services/maps/mapTypes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeHeight, normalizeWidth } from '@/utils/scalingUtils';
import {
  EXPLORE_GRID_ITEMS,
  ExploreCategory,
  ExploreGridItem,
  openExploreService,
} from "@/constants/rideServices";
import { MaterialCommunityIcons, MaterialIcons, Octicons } from "@expo/vector-icons";
import { DrawerNavigationProp } from "@react-navigation/drawer";
import { useNavigation } from "@react-navigation/native";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Keyboard,
  Modal,
  RefreshControl,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";
import * as Location from "expo-location";

const HomeScreen: React.FC = () => {
  // Hooks
  const navigation = useNavigation<DrawerNavigationProp<any>>();
  const dispatch = useDispatch<any>();
  const { mode, colors } = useAppTheme();
  // const [activeRide, setActiveride] = useState([]);
  const { rideTypes, vehicleSegments } = useSelector((state: any) => state?.rides);
  const { home_module, lastModalShownDate } = useSelector((state: RootState) => state.appConfig);
  const [refreshing, setRefreshing] = useState(false);
  const [showHomeModal, setShowHomeModal] = useState(false);
  const { translations } = useLocalization();
  const {
    getCurrentLocation,
    currentLocation,
    isLocationLoading,
  } = useLocation();
  const refreshLocationIfAllowed = useCallback(async () => {
    try {
      const [permission, servicesEnabled] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.hasServicesEnabledAsync(),
      ]);
      if (permission.granted && servicesEnabled) {
        await getCurrentLocation();
      }
    } catch (error) {
      Logger.error("Unable to refresh the permitted device location:", error);
    }
  }, [getCurrentLocation]);
  const { recentList } = useSelector(
    (state: RootState) => state.recentDestinations
  );

  const  activeRide  = useSelector((state: any) => state.rides);

  const getRideTypes = async (useCache = true) => {
    try {
      let option = {
        url: ENDPOINTS.GET_REQUEST_TYPE,
        data: {},
        server: 1,
      };
      // If not using cache, invalidate it first
      if (!useCache) {
        cacheManager.invalidateCache(ENDPOINTS.GET_REQUEST_TYPE);
        cacheManager.clearCache();
      }
      const response = await getReqWithCache(option);
      dispatch(setRideTypes({ rideTypes: response }));
    } catch (error) {
      Logger.error("Error fetching ride types:", error);
    }
  };
  
  const getActiveRegions = async (useCache = true) => {
    try {
      let option = {
        url: ENDPOINTS.ACTIVE_REGIONS,
        data: {},
        server: 1,
      };
      // If not using cache, invalidate it first
      if (!useCache) {
        cacheManager.invalidateCache(ENDPOINTS.ACTIVE_REGIONS);
      }
      const response = await getReqWithCache(option);
      // Logger.log('Active Regions Response',response)
      if (response?.data) {
        dispatch(setActiveRegions({ activeRegions: response.data }));
      }
    } catch (error) {
      Logger.error("Error fetching active regions:", error);
    }
  };

  const getVehicleSegments = async (useCache = true) => {
    try {
      let option = {
        url: ENDPOINTS.GET_VEHICLE_SEGMENTS,
        data: {},
        server: 1,
      };
      // If not using cache, invalidate it first
      if (!useCache) {
        cacheManager.invalidateCache(ENDPOINTS.GET_VEHICLE_SEGMENTS);
      }
      const response = await getReqWithCache(option);
      if (response?.data) {
        dispatch(setVehicleSegments({ vehicleSegments: response.data }));
      }
    } catch (error) {
      Logger.error("Error fetching vehicle segments:", error);
    }
  };


  const loadReasons = async () => {
    try {
      await fetchSupportReasons(CANCELLATION_USER, true);
      await fetchSupportReasons(SUPPORT_TICKET_USER, true);
    } catch (error) {
      Logger.error(error);
    }
  };

  useEffect(() => {
    getRideTypes(true);
    getVehicleSegments(true);
    getActiveRegions(true);
    loadReasons();
    void refreshLocationIfAllowed();
  }, []);

  // Check if home modal should be shown
  useEffect(() => {
    if (home_module?.status) {
      const today = new Date().toDateString();
      const shouldShowModal = !lastModalShownDate || lastModalShownDate !== today;
      
      if (shouldShowModal) {
        setShowHomeModal(true);
      }
    }
  }, [home_module, lastModalShownDate]);
  const handleCloseHomeModal = () => {
    setShowHomeModal(false);
    dispatch(setModalShownToday());
  };

  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    Promise.all([
      getRideTypes(false),
      getVehicleSegments(false),
      getActiveRegions(false),
      fetchSupportReasons(CANCELLATION_USER, false),
      fetchSupportReasons(SUPPORT_TICKET_USER, false),
      refreshLocationIfAllowed(),

    ]).finally(() => {
      setRefreshing(false);
    });
  }, [dispatch, refreshLocationIfAllowed]);

  // Get current active ride from Redux for potential API fallback
  // Wrap in try-catch to prevent crashes during Redux state hydration
  let currentActiveRide: any = null;
  try {
    const rideState = useSelector((state: RootState) => state.rides);
    currentActiveRide = rideState?.activeRide || null;
  } catch (error) {
    // Silent catch - prevent crashes during state initialization
    Logger.error('[HomeScreen] Error accessing Redux state:', error);
  }


  const handleValidation = (
    sourceLatitude: any,
    sourceLongitude: any,
    sourceAddress: any,
    destinationLatitude: any,
    destinationLongitude: any,
    destinationAddress: any
  ) => {
    if (
      !sourceAddress ||
      !destinationAddress ||
      !isValidCoordinate({ latitude: sourceLatitude, longitude: sourceLongitude }) ||
      !isValidCoordinate({ latitude: destinationLatitude, longitude: destinationLongitude })
    ) {
      return false;
    } else {
      return true;
    }
  };

  const handleRider = async (
    sourceLatitude: any,
    sourceLongitude: any,
    sourceAddress: any,
    destinationLatitude: any,
    destinationLongitude: any,
    destinationAddress: any,
    rideType_id: any
  ) => {
    if (
      !handleValidation(
        sourceLatitude,
        sourceLongitude,
        sourceAddress,
        destinationLatitude,
        destinationLongitude,
        destinationAddress
      )
    ) {
      return;
    }

    const rideInfo = {
      source: {
        coordinates: [sourceLatitude, sourceLongitude],
        address: sourceAddress,
      },
      destination: {
        coordinates: [destinationLatitude, destinationLongitude],
        address: destinationAddress,
      },
      rideCategory: (rideType_id && typeof rideType_id === 'number' && rideType_id > 0) ? rideType_id : 10, // Default to 10 (daily) if invalid
      status: RIDE_STATUS_CODES?.DEFAULT,
    };
    // Logger.log(rideInfo);
    dispatch(setActiveRide({ activeRide: rideInfo }));
    navigation.navigate(ScreenRouteNames.REQUEST_RIDE, { requestRideData: rideInfo });
  };
  const handleSuggestionClick = async (suggestion: any) => {
    Keyboard.dismiss();
    const address = suggestion.description; // Extracting the address from the suggestion
    
    try {
  
      
      if (suggestion?.city) {
        dispatch(setDropCity({ dropCity: suggestion?.city }));
      }
      
      // Continue with the ride flow
      await handleRider(
        currentLocation?.latitude,
        currentLocation?.longitude,
        currentLocation?.address,
        suggestion.coordinates.latitude,
        suggestion.coordinates.longitude,
        address,
        rideTypes?.[0]?.id
      );
    } catch (error) {
      Logger.error('Error in handleSuggestionClick:', error);
      // Fallback to original flow without city data
    await handleRider(
      currentLocation?.latitude,
      currentLocation?.longitude,
      currentLocation?.address,
      suggestion.coordinates.latitude,
      suggestion.coordinates.longitude,
      address,
      rideTypes?.[0]?.id
    );
    }
  };

  useEffect(() => {
    if (activeRide.length > 0) {
      navigation.navigate(ScreenRouteNames.RIDE, {
        rideInfo: { currentRideStatus: activeRide },
      });
    }
  }, [activeRide, navigation]);

  const handleLocationSearch = (rideType_id: string, segment_id?: string) => {
    dispatch(setSelectedSegment({ selectedSegment: segment_id ?? null }));
    navigation.navigate(ScreenRouteNames.RIDE_SEARCH, { rideType_id, segment_id });
  };

  const handleExploreItemClick = (category: ExploreCategory) => {
    openExploreService({
      category,
      dispatch,
      navigation,
      rideTypes,
      vehicleSegments,
    });
  };

  const renderExploreItem = ({ item }: { item: ExploreGridItem }) => {
    if ("placeholder" in item) {
      return <View style={styles.exploreItem} />;
    }

    return (
      <TouchableOpacity
        key={item.id}
        onPress={() => handleExploreItemClick(item)}
        style={styles.exploreItem}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={translations[item.translationKey] || item.label}
      >
        <ThemedView
          style={[
            styles.exploreItemContent,
            {
              backgroundColor: colors.tokens.background.subtle,
            },
          ]}
        >
          <MaterialCommunityIcons
            name={item.icon}
            size={27}
            color={colors.tokens.navigation.active}
          />
          <ThemedText
            style={[styles.exploreItemText, { color: colors.tokens.text.primary }]}
            numberOfLines={2}
            fontWeight="medium"
          >
            {translations[item.translationKey] || item.label}
          </ThemedText>
        </ThemedView>
      </TouchableOpacity>
    );
  };




  // Screen
  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        // contentContainerStyle={{
        //   flex: 1
        // }}
      >
        <ThemedView
          style={[
            styles.container,
            { backgroundColor: colors.tokens.background.canvas },
          ]}
        >
          {/* Header */}
          <ThemedView
            style={[
              styles.header,
              { backgroundColor: colors.tokens.background.canvas },
            ]}
          >
            <ThemedView style={styles.brandRow}>
              <Image
                source={IMAGES.LOGO_HORIZONTAL}
                style={[
                  styles.hamburgerIcon,
                  { backgroundColor: mode === "dark" ? "#FFFFFF" : "transparent" },
                ]}
                contentFit="contain"
              />
            </ThemedView>
            <ThemedText
              style={[styles.destinationHeading, { color: colors.tokens.text.primary }]}
              fontWeight="bold"
            >
              {translations.whereTo}
            </ThemedText>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translations.searchDestination}
              onPress={() => handleLocationSearch("")}
              style={[
                styles.searchBoxContainer,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.control,
                },
              ]}
            >
              <MaterialIcons
                name="search"
                size={24}
                color={colors.tokens.action.primary}
                style={styles.searchIcon}
              />
              <TextInput
                style={[styles.searchBox, { color: colors.tokens.text.primary }]}
                placeholder={translations.searchDestination}
                placeholderTextColor={colors.tokens.text.secondary}
                editable={false}
                allowFontScaling
              />
            </TouchableOpacity>
          </ThemedView>

          <FlatList
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.tokens.action.primary]}
                tintColor={colors.tokens.action.primary}
              />
            }
            ListHeaderComponent={() => (
              <>
                {/* Recent Addresses - Now in a ScrollView for better scrolling */}
                {recentList.length > 0 && (
                  <ThemedView style={styles.recentAddress}>
                    {recentList.slice(0, 2).map((item) => (
                      <TouchableOpacity
                        key={item.place_id}
                        style={[
                          styles.resultRow,
                          {
                            backgroundColor: colors.tokens.background.surface,
                            borderColor: colors.tokens.border.subtle,
                          },
                        ]}
                        onPress={() => handleSuggestionClick(item)}
                        accessibilityLabel={item.description}
                      >
                        <ThemedView
                          style={[
                            styles.iconContainer,
                            { backgroundColor: colors.tokens.background.subtle },
                          ]}
                        >
                          <Octicons
                            name="history"
                            size={20}
                            color={colors.tokens.navigation.active}
                          />
                        </ThemedView>

                        <ThemedView style={styles.textContainer}>
                          <ThemedText
                            style={[styles.resultTitle, { color: colors.tokens.text.primary }]}
                            fontWeight="semibold"
                          >
                            {item.structured_formatting.main_text}
                            <ThemedText
                              fontWeight="regular"
                              style={[styles.recentLabel, { color: colors.tokens.text.secondary }]}
                            >
                              • {translations.recent}
                            </ThemedText>
                          </ThemedText>
                          <ThemedText
                            style={[styles.resultAddress, { color: colors.tokens.text.secondary }]}
                            numberOfLines={2}
                          >
                            {item.structured_formatting.secondary_text}
                          </ThemedText>
                        </ThemedView>
                      </TouchableOpacity>
                    ))}
                  </ThemedView>
                )}

                {/* Explore Section Title */}
                <ThemedView style={styles.exploreSection}>
                  <ThemedText
                    style={[
                      styles.exploreTitle,
                      { color: colors.tokens.text.primary },
                    ]}
                    fontWeight="semibold"
                  >
                    {translations.explore}
                  </ThemedText>
                </ThemedView>
              </>
            )}
            data={EXPLORE_GRID_ITEMS}
            renderItem={renderExploreItem}
            keyExtractor={(item) => item.id}
            numColumns={3}
            columnWrapperStyle={styles.exploreRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.flatListContent}
          />
        </ThemedView>
        
        {/* Home Module Modal */}
        <HomeModuleModal
          visible={showHomeModal}
          onClose={handleCloseHomeModal}
          homeModule={home_module}
          translations={translations}
        />
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

// Home Module Modal Component
const HomeModuleModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  homeModule: any;
  translations: any;
}> = ({ visible, onClose, homeModule, translations }) => {
  const { colors } = useAppTheme();
  if (!homeModule || !homeModule.status) return null;
  Logger.log("homeModule",homeModule)
  const renderContent = () => {
    if (homeModule.type === 'image' && homeModule.image) {
      return (
        <Image 
          source={{ uri: homeModule.image }}
          style={styles.homeModalImage}
          contentFit="contain"
        />
      );
    } else if (homeModule.type === 'video' && homeModule.video) {
      return (
        <ThemedView style={styles.homeModalVideoContainer}>
          <ThemedText style={styles.homeModalVideoText}>
            {translations.videoContent || "Video Content Available"}
          </ThemedText>
          <ThemedText style={styles.homeModalVideoUrl}>
            {homeModule.video}
          </ThemedText>
        </ThemedView>
      );
    } else if (homeModule.type === 'youtube' && homeModule.youtube) {
      return (
        <ThemedView style={styles.homeModalVideoContainer}>
          <ThemedText style={styles.homeModalVideoText}>
            {translations.youtubeContent || "YouTube Content"}
          </ThemedText>
          <ThemedText style={styles.homeModalVideoUrl}>
            {homeModule.youtube}
          </ThemedText>
        </ThemedView>
      );
    }
    
    return (
      <ThemedText style={styles.homeModalDefaultText}>
        {translations.homeModuleContent || "Welcome! Check out our latest updates."}
      </ThemedText>
    );
  };
  
  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={styles.homeModalOverlay} 
        activeOpacity={1} 
        onPress={onClose}
      >
        <TouchableOpacity 
          style={[
            styles.homeModalContent,
            { backgroundColor: colors.tokens.background.surface },
          ]}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <ThemedView style={styles.homeModalHeader}>
            <ThemedText style={styles.homeModalTitle}>
              {translations.whatsNew || "What's New"}
            </ThemedText>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.homeModalCloseButton,
                { backgroundColor: colors.tokens.background.subtle },
              ]}
            >
              <ThemedText style={[
                styles.homeModalCloseText,
                { color: colors.tokens.text.primary },
              ]}>×</ThemedText>
            </TouchableOpacity>
          </ThemedView>
          
          <ThemedView style={styles.homeModalBody}>
            {renderContent()}
          </ThemedView>
          
          <TouchableOpacity 
            style={[
              styles.homeModalButton,
              { backgroundColor: colors.tokens.action.primary },
            ]}
            onPress={onClose}
          >
            <ThemedText style={[
              styles.homeModalButtonText,
              { color: colors.tokens.action.onPrimary },
            ]}>
              {translations.gotIt || "Got it!"}
            </ThemedText>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  flatListContent: {
    paddingBottom: ResponsiveSpacing.small,
    flexGrow: 1,
  },
  header: {
    flexDirection: "column",
    marginBottom: ResponsiveSpacing.medium,
    backgroundColor: Colors.light.background,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hamburgerIcon: {
    width: normalizeWidth(84),
    height: normalizeHeight(40),
    marginBottom: ResponsiveSpacing.tiny,
  },
  destinationHeading: {
    fontSize: ResponsiveFontSizes.xxlarge,
    marginTop: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
  },
  searchBoxContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: ResponsiveSpacing.small,
  },
  searchIcon: {
    marginRight: 5,
  },
  cabs: {
    width: 85,
    height: 85,
  },
  searchBox: {
    flex: 1,
    paddingVertical: ResponsiveSpacing.small,
    fontSize: ResponsiveFontSizes.medium,
    fontFamily: 'Roboto',
  },
  searchAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  recentAddress: {},
  locationsList: {
    paddingBottom: 20,
  },
  locationItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.light.gray,
    borderRadius: 10,
    padding: 10,
    marginBottom: 15,
  },
  locationDetails: {
    marginLeft: 10,
  },
  locationLabel: {
    fontWeight: "bold",
    fontSize: 16,
  },
  locationAddress: {
    color: Colors.light.secondary_gray,
    fontSize: 14,
  },
  exploreSection: {
    marginTop: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
  },
  exploreTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 0,
  },
  exploreRow: {
    justifyContent: "space-between",
  },
  exploreItem: {
    width: "31.5%",
    marginBottom: ResponsiveSpacing.small,
  },
  exploreItemContent: {
    minHeight: normalizeHeight(102),
    borderRadius: normalizeWidth(16),
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: ResponsiveSpacing.tiny,
    paddingVertical: ResponsiveSpacing.small,
  },
  exploreItemText: {
    textAlign: "center",
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "500",
    color: Colors.light.text,
    marginTop: ResponsiveSpacing.tiny,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 64,
    padding: ResponsiveSpacing.small,
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: ResponsiveSpacing.small,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  textContainer: {
    flex: 1,
    paddingLeft: 10,
  },
  resultTitle: {
    fontSize: 16,
    color: Colors.light.secondary,
    lineHeight: 22,
  },
  recentLabel: {
    fontSize: 13,
    color: Colors.light.secondary,
    fontStyle: "italic",
    lineHeight: 18,
  },
  resultAddress: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    lineHeight: ResponsiveFontSizes.small * 1.4,
  },
  contentContainer: {
    flexGrow: 1,
  },
  // Home Modal Styles
  homeModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  homeModalContent: {
    backgroundColor: Colors.light.background,
    padding: 20,
    borderRadius: 15,
    width: '90%',
    maxHeight: '80%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 20,
  },
  homeModalTitle: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  homeModalCloseButton: {
    padding: 5,
    borderRadius: 15,
    backgroundColor: Colors.light.gray,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeModalCloseText: {
    fontSize: ResponsiveFontSizes.large,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
  },
  homeModalBody: {
    width: '100%',
    marginBottom: 20,
    alignItems: 'center',
  },
  homeModalImage: {
    width: '100%',
    height: 200,
    borderRadius: 10,
  },
  homeModalVideoContainer: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: Colors.light.gray,
    borderRadius: 10,
    width: '100%',
  },
  homeModalVideoText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.text,
    marginBottom: 10,
    textAlign: 'center',
  },
  homeModalVideoUrl: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.primary,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  homeModalDefaultText: {
    fontSize: ResponsiveFontSizes.medium,
    color: Colors.light.text,
    textAlign: 'center',
    lineHeight: ResponsiveFontSizes.medium * 1.5,
  },
  homeModalButton: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 25,
    width: '100%',
    alignItems: 'center',
  },
  homeModalButtonText: {
    fontSize: ResponsiveFontSizes.medium,
    // ThemedText will handle fontWeight
    color: Colors.light.background,
  },
});

export default HomeScreen;
