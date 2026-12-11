import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import polyline from "@mapbox/polyline";
import MapView, { Marker, Polyline } from "react-native-maps";
import { fontFamily, radius, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";

export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

class MapErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const OfflineMap = memo(function OfflineMap({
  theme,
  progress = 0,
  label = "Thimphu",
  driverCoord,
  pickupCoord,
  destinationCoord,
  encodedPolyline,
}: {
  theme: ThemeTokens;
  progress?: number;
  label?: string;
  driverCoord?: LatLngPoint | null;
  pickupCoord?: LatLngPoint | null;
  destinationCoord?: LatLngPoint | null;
  encodedPolyline?: string | null;
}) {
  const { t } = useLocalization();
  const mapRef = useRef<MapView | null>(null);
  const [delta, setDelta] = useState(0.025);

  const center = useMemo<LatLngPoint>(() => {
    if (driverCoord && Number.isFinite(driverCoord.latitude)) return driverCoord;
    if (pickupCoord && Number.isFinite(pickupCoord.latitude)) return pickupCoord;
    if (destinationCoord && Number.isFinite(destinationCoord.latitude)) return destinationCoord;
    return { latitude: 27.4712, longitude: 89.6339 };
  }, [driverCoord?.latitude, driverCoord?.longitude, pickupCoord?.latitude, pickupCoord?.longitude, destinationCoord?.latitude, destinationCoord?.longitude]);

  const initialRegionRef = useRef({
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta: delta,
    longitudeDelta: delta,
  });

  useEffect(() => {
    mapRef.current?.animateToRegion(
      {
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: delta,
        longitudeDelta: delta,
      },
      250,
    );
  }, [center.latitude, center.longitude, delta]);

  const routeCoords = useMemo<LatLngPoint[]>(() => {
    if (encodedPolyline) {
      try {
        const pts = polyline.decode(encodedPolyline).map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
        if (pts.length > 1) return pts;
      } catch {}
    }
    if (pickupCoord && destinationCoord) return [pickupCoord, destinationCoord];
    return [];
  }, [encodedPolyline, pickupCoord, destinationCoord]);

  const fallback = (
    <View style={[styles.map, { backgroundColor: theme.mapBase, justifyContent: "center", alignItems: "center", padding: 16 }]}>
      <MaterialCommunityIcons name="map-marker-radius-outline" size={28} color={theme.primary} />
      <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 13, marginTop: 6 }}>{label}</Text>
      <Text style={{ color: theme.muted, fontFamily: fontFamily.regular, fontSize: 11, marginTop: 2 }}>
        {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
      </Text>
    </View>
  );

  return (
    <View accessibilityRole="image" accessibilityLabel={t("map.accessibility", { label })} style={[styles.map, { backgroundColor: theme.mapBase }]}>
      <MapErrorBoundary fallback={fallback}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          initialRegion={initialRegionRef.current}
        >
          {driverCoord ? (
            <Marker coordinate={driverCoord} title="Your Location" pinColor={theme.brand.navy} />
          ) : null}
          {pickupCoord ? (
            <Marker coordinate={pickupCoord} title="Pickup" pinColor={theme.success} />
          ) : null}
          {destinationCoord ? (
            <Marker coordinate={destinationCoord} title="Destination" pinColor={theme.error} />
          ) : null}
          {routeCoords.length >= 2 ? (
            <Polyline coordinates={routeCoords} strokeWidth={4} strokeColor={theme.semantic.information.foreground} />
          ) : null}
        </MapView>
      </MapErrorBoundary>
      <View style={[styles.mapLabel, { backgroundColor: theme.surface }]}>
        <MaterialCommunityIcons name="map-marker-radius-outline" size={14} color={theme.primary} />
        <Text style={[styles.mapLabelText, { color: theme.text }]}>
          {label} · {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
        </Text>
      </View>
      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("map.zoomIn")}
          onPress={() => setDelta((d) => Math.max(0.004, d * 0.65))}
          style={[styles.control, { backgroundColor: theme.surface }]}
        >
          <MaterialCommunityIcons name="plus" size={19} color={theme.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("map.zoomOut")}
          onPress={() => setDelta((d) => Math.min(0.25, d * 1.4))}
          style={[styles.control, { backgroundColor: theme.surface }]}
        >
          <MaterialCommunityIcons name="minus" size={19} color={theme.text} />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  map: {
    height: 205,
    borderRadius: radius.md,
    overflow: "hidden",
    position: "relative",
  },
  mapLabel: {
    position: "absolute",
    top: 10,
    left: 10,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  mapLabelText: {
    fontFamily: fontFamily.medium,
    fontSize: 11,
  },
  controls: {
    position: "absolute",
    right: 10,
    bottom: 10,
    gap: 6,
  },
  control: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
