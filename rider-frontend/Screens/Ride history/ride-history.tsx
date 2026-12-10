import { Logger } from '@/utilities/utilityFunctions';
import {
  FlatList,
  StyleSheet,
  View,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useCallback } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Colors } from "@/constants";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";
import History from "./components/history";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import { ENDPOINTS } from "@/config";
import { getReq, postReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { toMajorUnits } from "@/utils/money";
import { Card, Surface } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalization } from "@/utilities/LocalizationContext";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { LocalParcelDelivery, LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { Ionicons } from "@expo/vector-icons";
import { ScreenRouteNames } from "@/routes";

interface VehicleDetails {
  name: string;
  number: string;
  color: string;
  segment_name: string;
  segment_image: string;
}

interface FareEstimate {
  total_distance: string;
  total_time: string;
  total_payment: string;
}

interface FareDetails {
  actual_time_taken: string;
  actual_distance_covered: string;
  base_fare: string;
  total_fare: string;
  platform_fee: string;
  driver_cut: string;
}

interface Location {
  address: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
}

export interface RideData {
  id: string;
  route_path: string;
  source: Location;
  destination: Location;
  vehicle_details: VehicleDetails;
  status: string;
  payment_mode: string;
  fare_estimate: FareEstimate;
  fare_details: FareDetails;
  created_on: string;
}

interface ApiResponse {
  status: boolean;
  data: {
    data: RideData[];
    last_page: number;
    current_page: number;
    total: number;
  };
}

export default function RideHistoryScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [rideHistory, setRideHistory] = useState<RideData[]>([]);
  const [parcelHistory, setParcelHistory] = useState<LocalParcelDelivery[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const { translations } = useLocalization();
  const [hasReachedEnd, setHasReachedEnd] = useState(false);
  const insets = useSafeAreaInsets();

  const fetchRideHistory = useCallback(async (pageNumber = 1) => {
    try {
      if (pageNumber > 1) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      const options = {
        url: `${ENDPOINTS.GET_USER_RIDE_HISTORY}?page=${pageNumber}`,
        data: {},
        server: 1,
      };

      const response: ApiResponse = await postReq(options);
      console.log("response", response);
      if (response.status && response.data?.data) {
        setTotalPages(response.data.last_page);
        setTotalItems(response.data.total);

        if (pageNumber === 1) {
          setRideHistory([...response.data.data]);
        } else {
          setRideHistory(prev => [...prev, ...response.data.data]);
        }
        setPage(pageNumber);
        
        // Check if we've reached the end
        if (pageNumber >= response.data.last_page) {
          setHasReachedEnd(true);
        }
      }
    } catch (error) {
      Logger.error("Failed to fetch ride history:", error);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  const fetchParcelHistory = useCallback(async () => {
    if (LASO_SIMULATION_MODE) {
      setParcelHistory(LocalSimulationService.getSnapshot().parcels);
      return;
    }
    try {
      const res = await getReq({ url: "parcels" });
      const rows = Array.isArray(res) ? res : [];
      setParcelHistory(
        rows.map((p: any) => ({
          id: String(p.id || p._id),
          status: p.status || "created",
          destination: {
            address: String(p.destination?.address || ""),
            latitude: Number(p.destination?.latitude || 0),
            longitude: Number(p.destination?.longitude || 0),
          },
          category: String(p.vehicleType || "Parcel").replace(/_/g, " "),
          createdAt: p.createdAt ? new Date(p.createdAt).getTime() : Date.now(),
          estimatedCharge: toMajorUnits(Number(p.totalFareMinor || 0), p.currencyCode || "BTN"),
        })) as any,
      );
    } catch {
      setParcelHistory([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchParcelHistory();
      void fetchRideHistory(1);
    }, [fetchParcelHistory, fetchRideHistory]),
  );

  const onRefresh = useCallback(() => {
    setHasReachedEnd(false);
    setPage(1);
    void fetchParcelHistory();
    fetchRideHistory(1);
  }, [fetchParcelHistory, fetchRideHistory]);

  const handleLoadMore = useCallback(() => {
    if (!isLoading && !isLoadingMore && page < totalPages) {
      fetchRideHistory(page + 1);
    }
  }, [isLoading, isLoadingMore, page, totalPages]);

  const EmptyState = () => (
    <Surface style={[styles.card, { backgroundColor: colors.surfaceSecondary }]}>
      <ThemedView style={styles.emptyState}>
        <MaterialIcons
          name="directions-car"
          size={24}
          color={colors.tokens.action.primary}
        />
        <ThemedText         style={[styles.emptyTitle, { color: colors.text }]} fontWeight="semibold">
          {parcelHistory.length > 0 ? "No ride trips yet" : translations.noTripsFound || "No Trips Found"}
        </ThemedText>
        <ThemedText style={[styles.emptySubtitle, { color: colors.secondary_gray }]} fontWeight="regular">
          {parcelHistory.length > 0
            ? "Your parcel deliveries are listed above."
            : translations.startFirstRide || "Start your first ride to see your journey history"}
        </ThemedText>
      </ThemedView>
    </Surface>
  );

  const ParcelHistoryHeader = () => parcelHistory.length === 0 ? null : (
    <View style={styles.parcelSection}>
      <ThemedText style={[styles.parcelSectionTitle, { color: colors.text }]} fontWeight="semibold">
        Parcel & Logistics
      </ThemedText>
      {parcelHistory.map((parcel) => (
        <TouchableOpacity
          key={parcel.id}
          style={[styles.parcelCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
          onPress={() => navigation.navigate(ScreenRouteNames.PARCEL_LOGISTICS_SCREEN, { parcelId: parcel.id })}
        >
          <View style={[styles.parcelIcon, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="cube-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.parcelText}>
            <ThemedText style={styles.parcelTitle} fontWeight="semibold" numberOfLines={1}>
              {parcel.destination.address}
            </ThemedText>
            <ThemedText style={[styles.parcelSecondary, { color: colors.secondary_gray }]} numberOfLines={1}>
              {parcel.category} · {new Date(parcel.createdAt).toLocaleDateString()}
            </ThemedText>
            <ThemedText style={[styles.parcelStatus, { color: colors.primary }]}>
              {parcel.status.replace(/_/g, " ")}
            </ThemedText>
          </View>
          <ThemedText style={styles.parcelFare}>Nu. {parcel.estimatedCharge}</ThemedText>
        </TouchableOpacity>
      ))}
    </View>
  );

  const FooterComponent = () => {
    if (isLoadingMore) {
      return (
        <ThemedView style={styles.footer}>
          <ActivityIndicator size="small" color={colors.tokens.action.primary} />
          <ThemedText style={styles.footerText} fontWeight="medium">Loading more trips...</ThemedText>
        </ThemedView>
      );
    }

    if (hasReachedEnd && rideHistory.length > 0) {
      return (
        <ThemedView style={styles.footer}>
          <ThemedText style={styles.endText} fontWeight="regular">
            {totalItems > 100 ? "This is the end" : "No more trips to load"}
          </ThemedText>
        </ThemedView>
      );
    }

    return null;
  };
// Logger.log(rideHistory)
  return (
    <ErrorBoundary>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <HeaderWithBack
            title={translations.rideHistory || "Ride History"}
            titleStyle={{ ...styles.stepTitle, color: colors.text }}
            style={{ ...styles.headerStyle, backgroundColor: colors.background }}
          />
          
          {isLoading && rideHistory.length === 0 ? (
            <ThemedView style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.tokens.action.primary} />
              <ThemedText style={styles.loadingText} fontWeight="medium">Loading your trips...</ThemedText>
            </ThemedView>
          ) : (
            <FlatList
              data={rideHistory}
              keyExtractor={(item, index) => `ride-${item.id}-${index}`}
              renderItem={({ item }) => <History rideData={item} />}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.flatListContent, { paddingBottom: Math.max(normalizeWidth(80), insets.bottom + ResponsiveSpacing.large) }]}
              refreshing={isLoading}
              onRefresh={onRefresh}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.5}
              initialNumToRender={5}
              maxToRenderPerBatch={10}
              windowSize={10}
              removeClippedSubviews={true}
              scrollEventThrottle={16}
              ListFooterComponent={FooterComponent}
              ListHeaderComponent={ParcelHistoryHeader}
              ListEmptyComponent={EmptyState}
            />
          )}
        </ThemedView>
      </SafeAreaView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  contentContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.white,
    paddingHorizontal: ResponsiveSpacing.medium,
  },
  Header: {
    backgroundColor: Colors.light.white,
    paddingTop: ResponsiveSpacing.small,
  },
  stepTitle: {
    fontSize: ResponsiveFontSizes.large,
    fontWeight: "600",
    color: Colors.light.text,
  },
  headerStyle: {
    marginVertical: ResponsiveSpacing.small,
    backgroundColor: Colors.light.white,
  },
  flatListContent: {
    paddingBottom: normalizeWidth(80),
  },
  card: {
    marginVertical: ResponsiveSpacing.tiny,
    borderRadius: normalizeWidth(10),
    backgroundColor: Colors.light.gray,
    elevation: 1,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    padding: ResponsiveSpacing.small,
  },
  emptyTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "bold",
    marginTop: ResponsiveSpacing.medium,
    color: Colors.light.text,
  },
  emptySubtitle: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    textAlign: "center",
    marginTop: ResponsiveSpacing.tiny,
  },
  footer: {
    padding: ResponsiveSpacing.large,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  footerText: {
    marginLeft: ResponsiveSpacing.small,
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.medium,
  },
  endText: {
    color: Colors.light.secondary_gray,
    fontSize: ResponsiveFontSizes.medium,
    fontStyle: 'italic',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: ResponsiveSpacing.small,
    color: Colors.light.text,
    fontSize: ResponsiveFontSizes.medium,
  },
  parcelSection: { marginBottom: ResponsiveSpacing.medium },
  parcelSectionTitle: { fontSize: ResponsiveFontSizes.medium, marginBottom: ResponsiveSpacing.small },
  parcelCard: { minHeight: 76, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 12, padding: ResponsiveSpacing.small, marginBottom: ResponsiveSpacing.small },
  parcelIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  parcelText: { flex: 1, marginHorizontal: ResponsiveSpacing.small },
  parcelTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  parcelSecondary: { fontSize: ResponsiveFontSizes.small, lineHeight: 19, marginTop: 3 },
  parcelStatus: { fontSize: ResponsiveFontSizes.tiny, textTransform: "capitalize", marginTop: 4 },
  parcelFare: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
});
