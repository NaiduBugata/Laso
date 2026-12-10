import { Colors } from "@/constants";
import { ScreenRouteNames } from "@/routes";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import React from "react";
import { StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLocalization } from "@/utilities/LocalizationContext";
// Removed responsive scaling imports to fix icon visibility issues
import HomeScreen from "@/Screens/HomeScreen";
import ServicesScreen from "@/Screens/ServicesScreen";
import { RideHistoryScreen } from "@/Screens/Ride history";
import MyAccountScreen from "@/Screens/MyAccountScreen";

const Tab = createBottomTabNavigator();

const BottomTabNavigator = () => {
  const { colors } = useAppTheme();
  const { translations } = useLocalization();

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarStyle: [
          styles.bottomBar,
          {
            backgroundColor: colors.tokens.navigation.background,
            borderTopColor: colors.tokens.navigation.border,
            shadowColor: colors.tokens.navigation.active,
          },
        ],
        tabBarActiveTintColor: colors.tokens.action.primary,
        tabBarInactiveTintColor: colors.tokens.navigation.inactive,
        tabBarLabelStyle: {
          fontFamily: 'Roboto',
          fontSize: 12,
          fontWeight: '500',
        },
        tabBarAllowFontScaling: true,
        headerShown: false,
      }}
    >
      <Tab.Screen
        name={ScreenRouteNames.HOME_SCREEN}
        component={HomeScreen}
        options={{
          tabBarLabel: translations.home,
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrap, focused && { backgroundColor: colors.tokens.selection.background }]}>
              <MaterialCommunityIcons name={focused ? "home" : "home-outline"} size={21} color={color} />
            </View>
          ),
        }}
      />
      <Tab.Screen
        name={ScreenRouteNames.SERVICES_SCREEN}
        component={ServicesScreen}
        options={{
          tabBarLabel: translations.services,
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrap, focused && { backgroundColor: colors.tokens.selection.background }]}>
              <MaterialCommunityIcons name={focused ? "cog" : "cog-outline"} size={21} color={color} />
            </View>
          ),
        }}
      />
      <Tab.Screen
        name={ScreenRouteNames.RIDE_HISTORY}
        component={RideHistoryScreen}
        options={{
          tabBarLabel: translations.rideHistory,
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrap, focused && { backgroundColor: colors.tokens.selection.background }]}>
              <MaterialCommunityIcons name={focused ? "layers" : "layers-outline"} size={21} color={color} />
            </View>
          ),
        }}
      />
      <Tab.Screen
        name={ScreenRouteNames.MY_ACCOUNT}
        component={MyAccountScreen}
        options={{
          tabBarLabel: translations.profile,
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrap, focused && { backgroundColor: colors.tokens.selection.background }]}>
              <MaterialCommunityIcons name={focused ? "account" : "account-outline"} size={21} color={color} />
            </View>
          ),
        }}
      />
    </Tab.Navigator>
  );
};

export default BottomTabNavigator;

const styles = StyleSheet.create({
  iconWrap: {
    minWidth: 42,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBar: {
    elevation: 8,
    shadowColor: Colors.light.tokens.navigation.active,
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: -3 },
    shadowRadius: 3,
    borderWidth: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    minHeight: 64,
    paddingBottom: 6,
    paddingTop: 4,
    overflow: "hidden",
  },
}); 