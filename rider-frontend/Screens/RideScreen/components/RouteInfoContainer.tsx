import React from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';

interface RouteInfo {
  distance: string;
  duration: string;
  eta: string;
}

interface RouteInfoContainerProps {
  routeInfo: RouteInfo;
  isLoading: boolean;
  routeType: 'pickup' | 'trip' | 'default';
}

export const RouteInfoContainer: React.FC<RouteInfoContainerProps> = ({
  routeInfo,
  isLoading,
  routeType
}) => {
  const { colors } = useAppTheme();
  const getRouteTypeText = () => {
    switch (routeType) {
      case 'pickup':
        return 'Driver arriving in';
      case 'trip':
        return 'Trip duration';
      default:
        return 'Route info';
    }
  };

  const getRouteTypeIcon = () => {
    switch (routeType) {
      case 'pickup':
        return 'car-outline';
      case 'trip':
        return 'navigate-outline';
      default:
        return 'map-outline';
    }
  };

  if (isLoading) {
  return (
      <View style={[
        styles.container,
        {
          backgroundColor: colors.tokens.background.subtle,
          borderColor: colors.tokens.border.subtle,
        },
      ]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.tokens.semantic.information.foreground} />
          <Text style={[
            styles.loadingText,
            { color: colors.tokens.text.secondary },
          ]}>Calculating route...</Text>
        </View>
      </View>
    );
  }

  if (!routeInfo.distance && !routeInfo.duration) {
    return null;
  }

  return (
    <View style={[
      styles.container,
      {
        backgroundColor: colors.tokens.background.subtle,
        borderColor: colors.tokens.border.subtle,
      },
    ]}>
      <View style={styles.header}>
        <Ionicons
          name={getRouteTypeIcon() as any}
          size={16}
          color={colors.tokens.text.secondary}
        />
        <Text style={[
          styles.headerText,
          { color: colors.tokens.text.primary },
        ]}>{getRouteTypeText()}</Text>
      </View>
      
      <View style={styles.infoRow}>
        {/* Duration */}
        {routeInfo.duration && (
          <View style={styles.infoItem}>
            <Ionicons
              name="time-outline"
              size={18}
              color={colors.tokens.semantic.information.foreground}
            />
            <Text style={[
              styles.infoValue,
              { color: colors.tokens.text.primary },
            ]}>{routeInfo.duration}</Text>
          </View>
        )}
        
        {/* Distance */}
        {routeInfo.distance && (
          <View style={styles.infoItem}>
            <Ionicons
              name="location-outline"
              size={18}
              color={colors.tokens.semantic.information.foreground}
            />
            <Text style={[
              styles.infoValue,
              { color: colors.tokens.text.primary },
            ]}>{routeInfo.distance}</Text>
            </View>
        )}
        
        {/* ETA */}
        {routeInfo.eta && (
          <View style={styles.infoItem}>
            <Ionicons
              name="alarm-outline"
              size={18}
              color={colors.tokens.semantic.information.foreground}
            />
            <Text style={[
              styles.etaValue,
              { color: colors.tokens.semantic.information.foreground },
            ]}>ETA {routeInfo.eta}</Text>
          </View>
      )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 12,
    borderRadius: 12,
    marginVertical: 8,
    borderWidth: 1,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  loadingText: {
    marginLeft: 8,
    fontSize: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 4,
  },
  etaValue: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
});