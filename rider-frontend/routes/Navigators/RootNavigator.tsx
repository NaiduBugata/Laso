import AcceptTerms from "@/Screens/AcceptTermsScreen";
import GettingStartedScreen from "@/Screens/GettingStartedScreen";
import {
  LoginRegistrationScreen,
  UserRegistrationScreen,
} from "@/Screens/LoginRegistrationScreen";
import OtpVerificationScreen from "@/Screens/OtpVerificationScreen";
import PermissionsScreen from "@/Screens/PermissionsScreen";
import RatingScreen from "@/Screens/RatingScreen";
import RideCompletedScreen from "@/Screens/RideCompletedScreen";
import RideScreen from "@/Screens/RideScreen";
import RideSearchScreen from "@/Screens/RideSearchScreen";
import RideSearchWaitingScreen from "@/Screens/RideSearchWaitingScreen";
import RequestRideScreen from "@/Screens/RequestRideScreen";
import SelectOnMapScreen from "@/Screens/SelectOnMapScreen";
import SplashScreenComponent from "@/Screens/SplashScreen";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import React, { useRef, useEffect } from "react";
import "react-native-gesture-handler";
import { adaptNavigationTheme } from "react-native-paper";
import { useSelector } from "react-redux";

import ScreenRouteNames from "../ScreenRouteNames";
import EditProfileScreen from "@/Screens/EditProfileScreen";
import NotificationsScreen from "@/Screens/NotificationsScreen";
import InviteScreen from "@/Screens/InviteScreen";
import AboutScreen from "@/Screens/AboutScreen";
import SupportScreen from "@/Screens/SupportScreen";
import HelpAndSupportScreen from "@/Screens/HelpAndSupportScreen";
import ReportIssueScreen from "@/Screens/ReportIssueScreen";
import SafetyCenterScreen from "@/Screens/SafetyCenterScreen";
import ContactSupportScreen from "@/Screens/ContactSupportScreen";
import EmergencyServicesScreen from "@/Screens/EmergencyServicesScreen";
import {
  RideHistoryDetailsScreen,
} from "@/Screens/Ride history";
import SelectContactScreen from "@/Screens/Contacts/SelectContactScreen";
import MessageScreen from "@/Screens/message-screen";
import { LanguageSelectionScreen } from "@/Screens/Language";
import ChangeDestinationScreen from "@/Screens/ChangeDestinationScreen";
import CrashReporting from "@/utilities/crashReporting";
import BottomTabNavigator from "@/navigation/BottomTabNavigator";
import PermissionsWrapper from "@/components/PermissionsWrapper";
import WalletScreen from "@/Screens/WalletScreen";
import SettingsScreen from "@/Screens/SettingsScreen";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import ParcelLogisticsScreen from "@/Screens/ParcelLogisticsScreen";
import ProfileFeatureScreen from "@/Screens/ProfileFeatureScreen";
import type { RootState } from "@/redux/store";
import type { MapLocation } from "@/src/services/maps/mapTypes";

// Define the root stack param list type using ScreenRouteNames
export type RootStackParamList = {
  [ScreenRouteNames.SPLASH_SCREEN]: undefined;
  [ScreenRouteNames.GETTING_STARTED]: undefined;
  [ScreenRouteNames.LOGIN_REGISTER]: undefined;
  [ScreenRouteNames.USER_REGISTRATION]: {
    countryIso2?: string;
    onboardingToken?: string;
    phoneNumber?: string;
    countryCode?: string;
  } | undefined;
  [ScreenRouteNames.OTP_VERIFICATION]: {
    phoneNumber: string;
    countryCode?: string;
    countryIso2?: string;
    registration?: {
      name: string;
      email: string;
      countryCode: string;
      countryIso2: string;
    };
  };
  [ScreenRouteNames.ACCEPT_TERMS]: undefined;
  [ScreenRouteNames.PERMISSIONS_SCREEN]: { fromSettings?: boolean } | undefined;
  [ScreenRouteNames.MAIN_APP]: { screen?: string } | undefined;
  [ScreenRouteNames.RIDE_SEARCH]: {
    rideType_id?: string | number;
    segment_id?: string | number;
    focusSearch?: boolean;
    isSourceActive?: boolean;
  } | undefined;
  [ScreenRouteNames.RIDE_SEARCH_WAITING]: undefined;
  [ScreenRouteNames.SELECT_ON_MAP]: {
    isSourceActive?: boolean;
    latitude?: number;
    longitude?: number;
    address?: string;
    name?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    source?: MapLocation["source"];
    returnToSearch?: boolean;
    rideType_id?: string | number;
    onLocationSelect?: (location: MapLocation) => void;
    requestRideDraftTarget?: "pickup" | "destination";
    requestRideDraftKey?: string;
    requestRideDraftFingerprint?: string;
  };
  [ScreenRouteNames.PARCEL_LOGISTICS_SCREEN]: { parcelId?: string } | undefined;
  [ScreenRouteNames.PROFILE_FEATURE_SCREEN]: { feature: string };
  [ScreenRouteNames.RIDE]: { rideId: string };
  [ScreenRouteNames.REQUEST_RIDE]: { requestRideData: any };
  [ScreenRouteNames.RIDE_COMPLETED_SCREEN]: { rideId?: string; rideInfo?: Record<string, any> };
  [ScreenRouteNames.RATING_SCREEN]: { rideId: string };
  [ScreenRouteNames.EDIT_PROFILE]: undefined;
  [ScreenRouteNames.SETTINGS_SCREEN]: undefined;
  [ScreenRouteNames.WALLET]: undefined;
  [ScreenRouteNames.NOTIFICATIONS]: undefined;
  [ScreenRouteNames.INVITE]: undefined;
  [ScreenRouteNames.ABOUT]: undefined;
  [ScreenRouteNames.SUPPORT]: undefined;
  [ScreenRouteNames.HELP_AND_SUPPORT_SCREEN]: undefined;
  [ScreenRouteNames.REPORT_ISSUE_SCREEN]: undefined;
  [ScreenRouteNames.SAFETY_CENTER_SCREEN]: undefined;
  [ScreenRouteNames.CONTACT_SUPPORT_SCREEN]: undefined;
  [ScreenRouteNames.EMERGENCY_SERVICES_SCREEN]: undefined;
  [ScreenRouteNames.RIDE_HISTORY_DETAILS_SCREEN]: { rideId: string };
  [ScreenRouteNames.RIDE_RECEIPT_SCREEN]: { rideId: string };
  [ScreenRouteNames.SELECT_CONTACT_SCREEN]: { onContactSelect: (contact: any) => void };
  [ScreenRouteNames.MESSAGE_SCREEN]: { conversationId: string };
  [ScreenRouteNames.SELECT_LANGUAGE_SCREEN]: undefined;
  [ScreenRouteNames.ONBOARDING_LANGUAGE_SCREEN]: { isOnboarding?: boolean } | undefined;
  ChangeDestinationScreen: { currentRide: any; onDestinationChange: (newDestination: { address: string; coordinates: [number, number] }) => void };
  // Add other screen params as needed
};

const Stack = createStackNavigator<RootStackParamList>();

const RootNavigator: React.FC = () => {
  const { token, demoMode } = useSelector((state: any) => state?.auth);
  const isSignedIn = LASO_SIMULATION_MODE
    ? Boolean(token || demoMode)
    : Boolean(token);
  const onboardingStep = useSelector(
    (state: RootState) => state.onboarding.step
  );
  const { LightTheme } = adaptNavigationTheme({
    reactNavigationLight: DefaultTheme,
  });
  
  // Create local navigation ref
  const navigationRef = useRef<any>(null);

  useEffect(() => {
    if (navigationRef.current?.isReady()) {
      CrashReporting.getRoutingInstrumentation().registerNavigationContainer(
        navigationRef.current
      );
    }
  }, []);

  // Screen
  return (
    <PermissionsWrapper>
      <Stack.Navigator
        initialRouteName={
          !isSignedIn
            ? onboardingStep === "complete"
              ? ScreenRouteNames.LOGIN_REGISTER
              : onboardingStep === "terms"
                ? ScreenRouteNames.ACCEPT_TERMS
                : onboardingStep === "permissions"
                  ? ScreenRouteNames.PERMISSIONS_SCREEN
                  : onboardingStep === "language"
                    ? ScreenRouteNames.ONBOARDING_LANGUAGE_SCREEN
                    : ScreenRouteNames.GETTING_STARTED
            : ScreenRouteNames.MAIN_APP
        }
        screenOptions={{ headerShown: false }}
      >
        {!isSignedIn ? (
          <React.Fragment>
            <Stack.Screen
              name={ScreenRouteNames.SPLASH_SCREEN}
              component={SplashScreenComponent}
            />
            <Stack.Screen
              name={ScreenRouteNames.GETTING_STARTED}
              component={GettingStartedScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.ACCEPT_TERMS}
              component={AcceptTerms}
            />
            <Stack.Screen
              name={ScreenRouteNames.LOGIN_REGISTER}
              component={LoginRegistrationScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.OTP_VERIFICATION}
              component={OtpVerificationScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.USER_REGISTRATION}
              component={UserRegistrationScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.PERMISSIONS_SCREEN}
              component={PermissionsScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.ONBOARDING_LANGUAGE_SCREEN}
              component={LanguageSelectionScreen}
              initialParams={{ isOnboarding: true }}
            />
          </React.Fragment>
        ) : (
          <React.Fragment>
            <Stack.Screen
              name={ScreenRouteNames.MAIN_APP}
              component={BottomTabNavigator}
            />
            <Stack.Screen
              name={ScreenRouteNames.RIDE_SEARCH}
              component={RideSearchScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.RIDE_SEARCH_WAITING}
              component={RideSearchWaitingScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.SELECT_ON_MAP}
              component={SelectOnMapScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.RIDE}
              component={RideScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.REQUEST_RIDE}
              component={RequestRideScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.RATING_SCREEN}
              component={RatingScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.RIDE_COMPLETED_SCREEN}
              component={RideCompletedScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.EDIT_PROFILE}
              component={EditProfileScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.PARCEL_LOGISTICS_SCREEN}
              component={ParcelLogisticsScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.PROFILE_FEATURE_SCREEN}
              component={ProfileFeatureScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.SETTINGS_SCREEN}
              component={SettingsScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.WALLET}
              component={WalletScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.NOTIFICATIONS}
              component={NotificationsScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.INVITE}
              component={InviteScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.ABOUT}
              component={AboutScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.SUPPORT}
              component={SupportScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.RIDE_HISTORY_DETAILS_SCREEN}
              component={RideHistoryDetailsScreen}
            />
         
            <Stack.Screen
              name={ScreenRouteNames.SELECT_CONTACT_SCREEN}
              component={SelectContactScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.MESSAGE_SCREEN}
              component={MessageScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.SELECT_LANGUAGE_SCREEN}
              component={LanguageSelectionScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.PERMISSIONS_SCREEN}
              component={PermissionsScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.HELP_AND_SUPPORT_SCREEN}
              component={HelpAndSupportScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.REPORT_ISSUE_SCREEN}
              component={ReportIssueScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.SAFETY_CENTER_SCREEN}
              component={SafetyCenterScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.CONTACT_SUPPORT_SCREEN}
              component={ContactSupportScreen}
            />
            <Stack.Screen
              name={ScreenRouteNames.EMERGENCY_SERVICES_SCREEN}
              component={EmergencyServicesScreen}
            />
            <Stack.Screen
              name="ChangeDestinationScreen"
              component={ChangeDestinationScreen}
              options={{
                headerShown: false,
                presentation: 'modal'
              }}
            />
          </React.Fragment>
        )}
      </Stack.Navigator>
    </PermissionsWrapper>
  );
};

export default RootNavigator;
