import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  Platform,
  View,
  ViewStyle,
} from "react-native";
import MapView, {
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
} from "react-native-maps";
import type { Region } from "react-native-maps";
import { Colors } from "@/constants/Colors";
import MapStyle from "@/constants/MapStyle.json";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";
import { isValidCoordinate, MapCoordinate, MapRegion } from "@/src/services/maps/mapTypes";
import {
  REAL_MAPS_CONFIGURED,
  REAL_MAPS_ENABLED,
} from "@/src/services/maps/mapConfig";

export interface MapMarkerData {
  id: string;
  coordinate: MapCoordinate;
  title?: string;
  description?: string;
  type?: "source" | "destination" | "driver" | string;
}

export interface RealMapHandle {
  animateToRegion: (region: MapRegion, duration?: number) => void;
  fitToCoordinates: (
    coordinates: MapCoordinate[],
    options?: {
      edgePadding?: { top?: number; right?: number; bottom?: number; left?: number };
      animated?: boolean;
    }
  ) => void;
}

interface RealMapViewProps {
  style?: StyleProp<ViewStyle>;
  initialRegion: MapRegion;
  region?: MapRegion;
  markers?: MapMarkerData[];
  routeCoordinates?: MapCoordinate[];
  routeIsRoadRoute?: boolean;
  showDemoModeIndicator?: boolean;
  centerMarker?: boolean;
  centerLabel?: string;
  showsUserLocation?: boolean;
  onRegionChange?: (region: MapRegion) => void;
  onRegionChangeComplete?: (region: MapRegion) => void;
  onMapPress?: (coordinate: MapCoordinate) => void;
  onMapReady?: () => void;
}

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: Colors.dark.tokens.background.canvas }] },
  { elementType: "geometry.stroke", stylers: [{ color: Colors.dark.tokens.background.surface }] },
  { elementType: "labels.text.fill", stylers: [{ color: Colors.dark.tokens.text.secondary }] },
  { elementType: "labels.text.stroke", stylers: [{ color: Colors.dark.tokens.background.canvas }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: Colors.dark.tokens.background.subtle }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: Colors.dark.tokens.border.subtle }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: Colors.dark.tokens.background.surface }] },
];

const RealMapView = forwardRef<RealMapHandle, RealMapViewProps>(
  (
    {
      style,
      initialRegion,
      region,
      markers = [],
      routeCoordinates = [],
      routeIsRoadRoute = false,
      showDemoModeIndicator = false,
      centerMarker = false,
      centerLabel,
      showsUserLocation = false,
      onRegionChange,
      onRegionChangeComplete,
      onMapPress,
      onMapReady,
    },
    ref
  ) => {
    const { mode, colors } = useAppTheme();
    const { translations } = useLocalization();
    const nativeMapRef = useRef<MapView>(null);
    const mapLoadTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isMapReady, setIsMapReady] = useState(false);
    const [mapLoadFailed, setMapLoadFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const safeInitialRegion = isValidCoordinate(initialRegion)
      ? initialRegion
      : {
          latitude: 27.4728,
          longitude: 89.639,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        };

    React.useEffect(() => {
      if (!REAL_MAPS_CONFIGURED) return;
      setIsMapReady(false);
      setMapLoadFailed(false);
      mapLoadTimeout.current = setTimeout(() => setMapLoadFailed(true), 30000);
      return () => {
        if (mapLoadTimeout.current) clearTimeout(mapLoadTimeout.current);
      };
    }, [retry]);

    useImperativeHandle(ref, () => ({
      animateToRegion: (nextRegion, duration = 1000) => {
        nativeMapRef.current?.animateToRegion(nextRegion, duration);
      },
      fitToCoordinates: (coordinates, options) => {
        const validCoordinates = coordinates.filter(isValidCoordinate);
        if (validCoordinates.length === 0) return;
        const padding = options?.edgePadding;
        nativeMapRef.current?.fitToCoordinates(validCoordinates, {
          edgePadding: {
            top: padding?.top ?? 40,
            right: padding?.right ?? 40,
            bottom: padding?.bottom ?? 40,
            left: padding?.left ?? 40,
          },
          animated: options?.animated ?? true,
        });
      },
    }));

    const handleMapReady = useCallback(() => {
      onMapReady?.();
    }, [onMapReady]);

    const handleMapLoaded = useCallback(() => {
      if (mapLoadTimeout.current) clearTimeout(mapLoadTimeout.current);
      setIsMapReady(true);
      setMapLoadFailed(false);
    }, []);

    if (!REAL_MAPS_CONFIGURED) {
      return (
        <View
          style={[
            styles.unavailable,
            { backgroundColor: colors.tokens.background.canvas },
            style,
          ]}
          accessibilityRole="alert"
        >
          <Text style={[styles.title, { color: colors.tokens.text.primary }]}>
            {translations.realMapSetupRequired}
          </Text>
          <Text style={[styles.message, { color: colors.tokens.text.secondary }]}>
            {!REAL_MAPS_ENABLED
              ? translations.enableMapsAndRebuild
              : Platform.OS === "ios"
                ? translations.enableMapsIos
                : translations.enableMapsAndroid}{" "}
            {translations.noSimulatedMap}
          </Text>
        </View>
      );
    }

    return (
      <View style={[styles.container, { backgroundColor: colors.tokens.background.canvas }, style]}>
        <MapView
          key={retry}
          ref={nativeMapRef}
          style={StyleSheet.absoluteFill}
          provider={PROVIDER_GOOGLE}
          customMapStyle={mode === "dark" ? DARK_MAP_STYLE : MapStyle}
          initialRegion={safeInitialRegion}
          region={region}
          onMapReady={handleMapReady}
          onMapLoaded={handleMapLoaded}
          onRegionChange={(nextRegion: Region) => onRegionChange?.(nextRegion)}
          onRegionChangeComplete={(nextRegion: Region) => onRegionChangeComplete?.(nextRegion)}
          onPress={(event) => onMapPress?.(event.nativeEvent.coordinate)}
          showsUserLocation={showsUserLocation}
          showsMyLocationButton={false}
          showsCompass
          loadingEnabled
          toolbarEnabled={false}
          accessibilityLabel="Interactive Google map"
        >
          {routeCoordinates.length > 1 && routeCoordinates.every(isValidCoordinate) ? (
            <>
              <Polyline
                coordinates={routeCoordinates}
                strokeColor={mode === "dark"
                  ? colors.tokens.background.subtle
                  : colors.tokens.background.surface}
                strokeWidth={9}
                lineDashPattern={routeIsRoadRoute ? undefined : [8, 7]}
              />
              <Polyline
                coordinates={routeCoordinates}
                strokeColor={colors.tokens.map.route}
                strokeWidth={5}
                lineDashPattern={routeIsRoadRoute ? undefined : [8, 7]}
              />
            </>
          ) : null}
          {markers.filter((marker) => isValidCoordinate(marker.coordinate)).map((marker) => (
            <Marker
              key={marker.id}
              coordinate={marker.coordinate}
              title={marker.title}
              description={marker.description}
              pinColor={
                marker.type === "source"
                  ? colors.tokens.map.pickup
                  : marker.type === "destination"
                    ? colors.tokens.map.destination
                    : colors.tokens.action.primary
              }
              tracksViewChanges={false}
            />
          ))}
        </MapView>

        {!isMapReady ? (
          <View style={[
            styles.loading,
            { backgroundColor: colors.tokens.background.surface },
          ]}>
            {mapLoadFailed ? (
              <>
                <Text style={[styles.title, { color: colors.tokens.text.primary }]}>
                  {translations.mapCouldNotLoad}
                </Text>
                <Text style={[styles.message, { color: colors.tokens.text.secondary }]}>
                  {translations.checkMapNetworkKeyRestrictionsAndQuota}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translations.retryLoadingMap}
                  style={[styles.retryButton, { backgroundColor: colors.tokens.action.primary }]}
                  onPress={() => setRetry((value) => value + 1)}
                >
                  <Text style={[
                    styles.retryText,
                    { color: colors.tokens.action.onPrimary },
                  ]}>{translations.retry}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <ActivityIndicator size="large" color={colors.tokens.action.primary} />
                  <Text style={[
                    styles.loadingText,
                    { color: colors.tokens.text.primary },
                  ]}>{translations.loadingRealMap}</Text>
              </>
            )}
          </View>
        ) : null}
        {showDemoModeIndicator ? (
          <View pointerEvents="none" style={[
            styles.demoBadge,
            { backgroundColor: colors.tokens.background.surface },
          ]}>
            <Text style={[
              styles.demoBadgeText,
              { color: colors.tokens.text.primary },
            ]}>{translations.presentationPrototype}</Text>
          </View>
        ) : null}
        {centerMarker ? (
          <View pointerEvents="none" style={styles.centerMarker}>
            <View style={[
              styles.pinHead,
              {
                backgroundColor: colors.tokens.map.pickup,
                borderColor: colors.tokens.background.surface,
              },
            ]} />
            {centerLabel ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.centerLabel,
                  {
                    color: colors.tokens.map.text,
                    backgroundColor: colors.tokens.map.surface,
                  },
                ]}
              >
                {centerLabel}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }
);

RealMapView.displayName = "RealMapView";

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    backgroundColor: Colors.light.tokens.background.canvas,
  },
  unavailable: {
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    backgroundColor: Colors.light.tokens.background.canvas,
  },
  title: {
    color: Colors.light.tokens.text.primary,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    color: Colors.light.tokens.text.secondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 16,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: Colors.light.tokens.action.primary,
  },
  retryText: {
    color: Colors.light.tokens.action.onPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  loadingText: {
    marginTop: 8,
    color: Colors.light.tokens.text.primary,
    fontSize: 14,
    fontWeight: "500",
  },
  demoBadge: {
    position: "absolute",
    top: 14,
    left: 14,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: Colors.light.tokens.background.surface,
  },
  demoBadgeText: {
    color: Colors.light.tokens.text.primary,
    fontSize: 11,
    fontWeight: "600",
  },
  centerMarker: {
    position: "absolute",
    top: "50%",
    left: "50%",
    alignItems: "center",
    transform: [{ translateX: -11 }, { translateY: -11 }],
  },
  pinHead: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: Colors.light.tokens.background.surface,
    backgroundColor: Colors.light.tokens.map.pickup,
    elevation: 5,
  },
  centerLabel: {
    position: "absolute",
    left: 28,
    top: 0,
    width: 104,
    overflow: "hidden",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: Colors.light.tokens.map.text,
    backgroundColor: Colors.light.tokens.map.surface,
    fontSize: 11,
    fontWeight: "600",
  },
});

export default RealMapView;
