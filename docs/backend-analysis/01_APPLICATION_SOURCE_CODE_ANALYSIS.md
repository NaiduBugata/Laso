# 01 — Application Source Code Analysis (`laso-consumer`)

> **Verification Legend**: Every claim in this report is marked as:
> - `VERIFIED`: Directly observed in the source files, configuration manifests, or static assets of this repository.
> - `INFERRED`: Logically deduced from multiple verified code paths, types, or legacy documentation.
> - `MISSING`: Expected capability or artifact absent from the inspected source code.

---

## 1. Executive Summary & Architectural State

- **Application**: LaSO Consumer (`LASO`, package `com.laso.consumer`, Expo SDK `~53.0.27`, React Native `0.79.6`, React `19.0.0`, version `15.0.0`, `versionCode: 15`) — `VERIFIED` in [package.json](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/package.json#L1-L110) and [app.config.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/app.config.ts#L1-L176).
- **Project Root**: `c:\Users\HP\OneDrive\画像\ドキュメント\Internship\Laso` (`VERIFIED`).
- **Scope Metrics** (`VERIFIED` from recursive directory scan excluding `node_modules`, `.git`, Gradle build caches):
  - **434** project-owned/workspace files total (`81` under `Screens/`, `80` under `android/`, `67` under `assets/`, `31` under `docs/`, `29` under `components/`, `24` under `src/`, `23` under `utilities/`, `17` root files, `16` under `redux/`, `15` under `release/`, `8` under `constants/`, `7` under `locales/`, `7` under `config/`, `6` under `hooks/`, `4` under `scripts/`, `4` under `email-templates/`, `3` under `@types/`, `3` under `routes/`, `2` under `.expo/`, `2` under `types/`, `2` under `utils/`, `1` under `navigation/`, `1` under `patches/`, `1` under `.vscode/`).
  - **213** application `.ts`/`.tsx`/`.js`/`.jsx` files outside `android/`, `assets/`, `docs/`, `patches/`, `release/`, and `.expo/`.
  - **0** automated unit/integration test files (`*.test.*`, `*.spec.*`, `__tests__/`): **no automated test suite exists** (`MISSING`).
- **Runtime Mode (`LASO_SIMULATION_MODE = true`)**: The application currently operates as a **standalone local presentation / simulation build** (`VERIFIED` in [runtime.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/runtime.ts#L1-L10)). All non-auth API calls (`getReq`, `postReq`) are intercepted in [apiService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiService.ts#L1-L97) and routed to [LocalSimulationService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalSimulationService.ts#L1-L1868), which persists synthetic rides, drivers, vehicles, parcels, wallet transactions, and tickets inside unencrypted MMKV (`laso.simulation.v1`).
- **Dual-Backend Heritage**: Network configuration, legacy documentation ([Ride_API_Documentation.md](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/Ride_API_Documentation.md#L1-L293)), and event handlers reveal the consumer app was originally built against a split backend:
  1. **Laravel HTTP REST backend** (`server: 1` -> `baseURL_laravel`) for auth, profile, ride history, vehicle segments, active regions, promo codes, support reasons/tickets, reviews, and geocoding proxy.
  2. **Node.js + Socket.IO real-time & dispatch backend** (`server: 0` + `SOCKET_CONFIG`) for ride creation, nearby drivers, cancellation, destination changes, live telemetry, OTP verification, and chat.
  - Both URLs are now empty/unset in simulation mode (`baseURL = undefined`, `SOCKET_CONFIG.url = ''`), and `SocketInitializer` is unmounted from [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx#L1-L366).

---

## 2. Entry Points & Provider Hierarchy

### 2.1 Bootstrap & Root Provider Chain
`VERIFIED` in [package.json](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/package.json#L4) (`"main": "expo/AppEntry"` -> resolves [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx)) and Android [MainActivity.kt](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/src/main/java/com/laso/consumer/MainActivity.kt#L1-L65):

```
ErrorBoundary
 └─ GestureHandlerRootView
     └─ SafeAreaProvider
         └─ NavigationContainer
             └─ Provider (Redux store)
                 └─ PersistGate (MMKV persistence)
                     └─ QueryClientProvider (TanStack Query)
                         └─ RootSiblingParent
                             └─ PaperProvider
                                 └─ ToastProvider
                                     └─ LocalizationProvider
                                         └─ BottomSheetModalProvider
                                             ├─ AppStateHandler
                                             ├─ RootNavigator
                                             ├─ NavigationListener
                                             └─ ActiveRideBubble
```

### 2.2 Side-Effect Hooks Executed at Root Mount
In [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx):
- Runs `freshInstallDetector` to detect new installs/updates and optionally purge persisted state.
- Configures `Notifications.setNotificationHandler` and listens for incoming notifications / tap responses (`expo-notifications`), routing active-ride notifications via [NavigationListener.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/components/NavigationListener.tsx).
- Loads 10 Roboto custom fonts via `expo-font`.
- **Notable Gap (`VERIFIED`)**: [SocketInitializer.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/components/SocketInitializer.tsx) and [InternetConnectionWrapper.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/components/InternetConnectionWrapper.tsx) exist in `components/`, but `SocketInitializer` is **not mounted** inside `App.tsx` or `RootNavigator.tsx`.

---

## 3. Navigation Architecture & Route Inventory

`VERIFIED` in [ScreenRouteNames.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/routes/ScreenRouteNames.tsx#L1-L104), [RootNavigator.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/routes/Navigators/RootNavigator.tsx#L1-L324), and [BottomTabNavigator.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/navigation/BottomTabNavigator.tsx#L1-L118).

### 3.1 Authentication Gate
`RootNavigator.tsx` splits navigation into two mutually exclusive stacks using Redux state:
- **Unauthenticated Stack (`!token && !demoMode`)**: `SPLASH_SCREEN`, `GETTING_STARTED`, `ACCEPT_TERMS`, `LOGIN_REGISTER`, `OTP_VERIFICATION`, `USER_REGISTRATION`, `PERMISSIONS_SCREEN`, `ONBOARDING_LANGUAGE_SCREEN`.
- **Authenticated Stack (`token || demoMode`)**: `MAIN_APP` (`BottomTabNavigator` with `4` tabs) + `27` stack screens (`36` total `<Stack.Screen>` entries in `RootNavigator.tsx` across unauthenticated + authenticated stacks).

### 3.2 Route-to-File Mapping
| Route Constant | Mounted In | Component / File | Status |
| :--- | :--- | :--- | :--- |
| `SPLASH_SCREEN` | Unauth Stack | `Screens/SplashScreen/index.tsx` | `VERIFIED` |
| `GETTING_STARTED` | Unauth Stack | `Screens/GettingStartedScreen/index.tsx` | `VERIFIED` |
| `ACCEPT_TERMS` | Unauth Stack | `Screens/AcceptTermsScreen/index.tsx` | `VERIFIED` |
| `LOGIN_REGISTER` | Unauth Stack | `Screens/LoginRegistrationScreen/index.tsx` | `VERIFIED` |
| `OTP_VERIFICATION` | Unauth Stack | `Screens/OtpVerificationScreen/index.tsx` | `VERIFIED` |
| `USER_REGISTRATION` | Unauth Stack | `Screens/LoginRegistrationScreen/User-Registration.tsx` | `VERIFIED` |
| `PERMISSIONS_SCREEN` | Unauth Stack | `Screens/PermissionsScreen/index.tsx` | `VERIFIED` |
| `ONBOARDING_LANGUAGE_SCREEN` | Unauth Stack | `Screens/Language/index.tsx` | `VERIFIED` |
| `MAIN_APP` | Auth Stack | `navigation/BottomTabNavigator.tsx` | `VERIFIED` |
| `HOME_SCREEN` | Bottom Tab 1 | `Screens/HomeScreen/index.tsx` | `VERIFIED` |
| `SERVICES_SCREEN` | Bottom Tab 2 | `Screens/ServicesScreen/index.tsx` | `VERIFIED` |
| `RIDE_HISTORY` | Bottom Tab 3 + Auth Stack | `Screens/Ride history/index.tsx` | `VERIFIED` |
| `MY_ACCOUNT` | Bottom Tab 4 | `Screens/MyAccountScreen/index.tsx` | `VERIFIED` |
| `PARCEL_LOGISTICS_SCREEN` | Auth Stack | `Screens/ParcelLogisticsScreen/index.tsx` | `VERIFIED` |
| `RIDE_SEARCH_SCREEN` | Auth Stack | `Screens/RideSearchScreen/index.tsx` | `VERIFIED` |
| `REQUEST_RIDE_SCREEN` | Auth Stack | `Screens/RequestRideScreen/index.tsx` | `VERIFIED` |
| `RIDE_SEARCH_WAITING_SCREEN` | Auth Stack | `Screens/RideSearchWaitingScreen/index.tsx` | `VERIFIED` |
| `RIDE_SCREEN` | Auth Stack | `Screens/RideScreen/index.tsx` | `VERIFIED` |
| `RIDE_COMPLETED_SCREEN` | Auth Stack | `Screens/RideCompletedScreen/index.tsx` | `VERIFIED` |
| `RATING_SCREEN` | Auth Stack | `Screens/RatingScreen/index.tsx` | `VERIFIED` |
| `SELECT_ON_MAP_SCREEN` | Auth Stack | `Screens/SelectOnMapScreen/index.tsx` | `VERIFIED` |
| `ChangeDestinationScreen` | Auth Stack | `Screens/ChangeDestinationScreen/index.tsx` | `VERIFIED` |
| `CHAT_SCREEN` | Auth Stack | `Screens/message-screen/index.tsx` | `VERIFIED` |
| `RIDE_HISTORY_DETAILS` | Auth Stack | `Screens/Ride history/ride-history-details.tsx` | `VERIFIED` |
| `EDIT_PROFILE` | Auth Stack | `Screens/EditProfileScreen/index.tsx` | `VERIFIED` |
| `WALLET_SCREEN` | Auth Stack | `Screens/WalletScreen/index.tsx` | `VERIFIED` |
| `LANGUAGE_SELECTION_SCREEN` | Auth Stack | `Screens/Language/LanguageSelectionScreen.tsx` | `VERIFIED` |
| `NOTIFICATIONS_SCREEN` | Auth Stack | `Screens/NotificationsScreen/index.tsx` | `VERIFIED` |
| `SETTINGS_SCREEN` | Auth Stack | `Screens/SettingsScreen/index.tsx` | `VERIFIED` |
| `PROFILE_FEATURE_SCREEN` | Auth Stack | `Screens/ProfileFeatureScreen/index.tsx` | `VERIFIED` |
| `ABOUT_SCREEN` | Auth Stack | `Screens/AboutScreen/index.tsx` | `VERIFIED` |
| `INVITE_SCREEN` | Auth Stack | `Screens/InviteScreen/index.tsx` | `VERIFIED` |
| `SUPPORT_SCREEN` | Auth Stack | `Screens/SupportScreen/index.tsx` | `VERIFIED` |
| `HELP_SUPPORT_SCREEN` | Auth Stack | `Screens/HelpAndSupportScreen/index.tsx` | `VERIFIED` |
| `REPORT_ISSUE_SCREEN` | Auth Stack | `Screens/ReportIssueScreen/index.tsx` | `VERIFIED` |
| `CONTACT_SUPPORT_SCREEN` | Auth Stack | `Screens/ContactSupportScreen/index.tsx` | `VERIFIED` |
| `SAFETY_CENTER_SCREEN` | Auth Stack | `Screens/SafetyCenterScreen/index.tsx` | `VERIFIED` |
| `EMERGENCY_SERVICES_SCREEN` | Auth Stack | `Screens/EmergencyServicesScreen/index.tsx` | `VERIFIED` |
| `SELECT_CONTACT` | Auth Stack | `Screens/Contacts/SelectContactScreen.tsx` | `VERIFIED` |
| `RIDE_RECEIPT_SCREEN`, `LOCATION_PERMISSION`, `PERSONAL_DETAILS`, `RIDE_SELECTED`, `DRAWER_STACK` | Defined in `ScreenRouteNames.tsx` | Not mounted in `RootNavigator.tsx` | `MISSING` |

---

## 4. Dependency & Native Configuration Analysis

### 4.1 Key Dependencies (`package.json`)
`VERIFIED` from [package.json](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/package.json):
- **Core / Navigation**: `expo` `~53.0.27`, `react` `19.0.0`, `react-native` `0.79.6`, `@react-navigation/native`, `@react-navigation/stack`, `@react-navigation/bottom-tabs`, `react-native-gesture-handler`, `react-native-reanimated`, `@gorhom/bottom-sheet`.
- **State / Storage / Networking**: `@reduxjs/toolkit`, `react-redux`, `redux-persist`, `react-native-mmkv`, `@tanstack/react-query`, `axios`, `socket.io-client` `^4.8.0`, `@react-native-community/netinfo`.
- **Maps / Geo / Phone / Hardware**: `react-native-maps` `1.20.1`, `expo-location`, `h3-js`, `libphonenumber-js`, `i18n-iso-countries`, `expo-notifications`, `expo-contacts`, `expo-image-picker`, `expo-image-manipulator`, `expo-battery`, `react-native-otp-verify` (with local patch `patches/react-native-otp-verify+1.1.8.patch`).
- **UI**: `react-native-paper`, `expo-image`, `@expo/vector-icons`, `react-native-root-toast`, `react-native-svg`.

### 4.2 Android Native & Build Configuration
`VERIFIED` from [AndroidManifest.xml](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/src/main/AndroidManifest.xml#L1-L50), [android/build.gradle](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/build.gradle#L1-L42), [android/app/build.gradle](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/build.gradle#L1-L263), and [app.config.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/app.config.ts#L1-L176):
- **SDK Targets**: `minSdkVersion 24`, `targetSdkVersion 34`, `compileSdkVersion 35`, `kotlinVersion 1.9.24`, New Architecture enabled via `BuildConfig.IS_NEW_ARCHITECTURE_ENABLED`.
- **Declared Android Permissions**: `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_NETWORK_STATE`, `CAMERA`, `INTERNET`, `POST_NOTIFICATIONS`, `READ_CONTACTS`, `READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`, `VIBRATE`, `WAKE_LOCK` (`tools:node="remove"` strips WiFi/Activity/Audio/Video/Alarm/WriteContacts/WriteExternalStorage).
- **Deep Link Scheme**: `laso://` registered in `MainActivity` intent-filter + `app.config.ts` (`scheme: "laso"`).
- **Backup & Signing Risks**: `android:allowBackup="true"` is enabled; `android/app/build.gradle:159` falls back to `signingConfigs.debug` for `release` if `LASO_SIGNING_STORE_FILE` is not set; `enableProguardInReleaseBuilds` defaults to `false`.
- **Notifications & Background Location**: `expo-notifications` sets `enableBackgroundRemoteNotifications: false`; `expo-location` sets `isAndroidBackgroundLocationEnabled: false`.

---

## 5. Complete Project Directory & Module Inventory

| File or Directory | Purpose | Connected Features | Backend Relevance |
| :--- | :--- | :--- | :--- |
| [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx) | Root provider tree, fonts, notifications, `AppStateHandler`, `NavigationListener` | App lifecycle, push notifications, persisted hydration | Needs FCM token sync, version check hook, socket bootstrap |
| [app.config.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/app.config.ts) & [eas.json](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/eas.json) | Expo runtime config, Maps API key injection, env flags | Google Maps SDK, permissions, build profiles | Must strip `simulationMode`, supply prod API/socket URLs |
| `.env.example`, `.env.development` | Environment variable declarations (`EXPO_PUBLIC_*`) | Maps SDK flags, optional auth URL, routing proxy | Backend proxy URL for Google Maps & API base URL |
| [config/apiConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiConfig.ts) | Defines 23 REST endpoint paths (`ENDPOINTS`) & empty `baseURL` | All HTTP modules (`server: 0` Node vs `server: 1` Laravel) | Canonical list of legacy endpoints to replace/unify |
| [config/apiClient.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiClient.ts) | Dual Axios instances, token header injection, retry/401 logout | Auth session expiry, HTTP transport | Requires HTTPS base URLs, refresh-token flow, request IDs |
| [config/apiService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiService.ts) | `getReq`/`postReq` wrappers + `LASO_SIMULATION_MODE` interception | Intercepts every non-auth call to `LocalSimulationService` | Must toggle off simulation routing for real backend |
| [config/apiCacheWrapper.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiCacheWrapper.ts) | MMKV-backed response caching for GET requests (`getReqWithCache`) | Vehicle segments, active regions, promos, support reasons | Needs ETag/`Cache-Control` alignment with backend |
| [config/storage/mmkvStorage.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/storage/mmkvStorage.ts) | MMKV wrapper (`laso-app-storage`, unencrypted) | Redux Persist + simulation cache + location cache | Must migrate auth secrets to SecureStore / encrypted MMKV |
| [redux/store.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/redux/store.tsx) & `redux/slice/*` (16 files) | 14 persisted Redux slices (`auth`, `rides`, `location`, `driverLocation`, `chat`, `contacts`, `appConfig`, `ActiveRegions`, `recentDestinations`, `language`, `onboarding`, `socket`, `supportReasons`, `theme`) | Entire app state & local persistence | Defines exact client data models backend must hydrate |
| [routes/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/routes/Navigators/RootNavigator.tsx) & [navigation/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/navigation/BottomTabNavigator.tsx) | Auth-gated stack + 4-tab bottom navigator | All navigation transitions & deep links | Requires token/session validation & push deep links |
| [src/services/simulation/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalSimulationService.ts) (4 files) | Local API emulator (`LocalSimulationService`), `LocalAuthenticationProvider`, `parcelVehicleConfig`, `runtime` | Simulates auth, rides, 15s match, 10s completion, parcels, wallet, tickets | Every simulated handler maps 1:1 to required backend APIs |
| [src/services/socket/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/socket/SocketService.ts) (4 files) | Socket.IO singleton, config, integration & reconnection lifecycle | Real-time rides, chat, location tracking | Defines exact Socket.IO client contract & auth payload |
| [src/services/events/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/EventProcessor.ts) (5 files) | `EventProcessor`, `RideEventHandler`, `LocationEventHandler`, `ChatEventHandler` | Socket/FCM event normalization & Redux dispatch | Defines server-emitted event names & payload schemas |
| [src/services/maps/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/maps/locationService.ts) (5 files) | Google Maps wrapper, `expo-location` geocoder, Haversine routing, 20 Bhutan locations | Map rendering, geocoding, distance/ETA approximation | Requires backend Places/Directions proxy & zone configs |
| [src/services/phone/](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/phone/countryPhoneService.ts) | `libphonenumber-js/max` E.164 normalization & Bhutan-first country codes | Login, registration, validation (`BT`, `IN`, `NP`, `BD` prioritized) | Backend must enforce E.164 canonical uniqueness |
| `src/components/`, `src/hooks/`, `src/types/` | `RealMapView`, `SafeAreaWrapper`, `useSocketConnection`, `useSocketIntegration`, `SocketTypes.ts` | Google Maps display, socket hooks, strongly-typed WS contracts | Defines frontend map/socket expectations |
| `Screens/` (81 files across 28 feature groups) | Onboarding, auth, home, ride booking, active ride, parcel, history, wallet, profile, chat, support, safety | Complete consumer UX | See Section 6 & Report 06 for screen-by-screen backend needs |
| `components/` (29 files) | `ActiveRideBubble`, `CancelRideComponent`, `InternationalPhoneInput`, `SocketInitializer`, debuggers, UI primitives | Reusable UI, active-ride floating bubble, phone input | `ActiveRideBubble` depends on live `rides.activeRide` status |
| `utilities/` (23 files) & `utils/` (2 files) | `LocalizationContext`, `geofencingUtils`, `robustLocationManager`, `backgroundLocationTaskManager`, `crashReporting`, `version`, `supportReasons`, `Toast` | H3/polygon geofencing (`useGeofencing` + `h3-js`), i18n, battery/perf monitors | Backend geofence polygons, telemetry, crash & app-version endpoints |
| `constants/` (8 files), `types/` (2 files), `assets/` | `RIDE_STATUS_CODES`, `RIDE_TYPE`, support reason IDs, `Colors`, `requestRide.ts`, `ride.ts`, `vehicleCategoryAssets.ts` | Shared enums, vehicle images, currency/theme tokens | Backend enums must match (`10..20` status codes, `10/11/12/20` ride types) |
| `locales/` (7 files) | `languages.ts` + 6 JSON bundles (`en`, `dz`, `ne`, `hi`, `bn`, `te`) | Multi-language UI | `en`/`hi` have 305 keys; `dz`/`ne`/`bn`/`te` only have 119 keys (**186 missing**) |
| `email-templates/` (4 HTML files) | `otp-verification.html`, `welcome-greeting.html`, `ride-invoice.html`, `coupon-offer.html` | Transactional emails (HTML with `{{PLACEHOLDER}}` vars) | Backend notification worker should adopt/render these templates |
| `scripts/` (4 files), `patches/` (1 file), `android/` (80 files) | `assemble.ts`, `bundle.ts`, `clean.ts`, `start-dev.ps1`, OTP Android patch, Gradle/Kotlin | Local demo APK builds (`LASO-Consumer-Presentation-v15.apk`) | Build pipeline requires prod keystore & non-simulation env profile |
| `docs/` (31 files) & [Ride_API_Documentation.md](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/Ride_API_Documentation.md) | Historical sprint notes, socket/FCM investigations, legacy API contract | Reference context only (many endpoints superseded by sim or incomplete) | Highlighted conflicts documented in Reports 02 & 06 |

---

## 6. Screen Modules, State Slices & Relationship Overview

### 6.1 Redux Store Topology (`redux/store.tsx`)
All **14 slices** are configured in `persistConfig.whitelist` and serialized to unencrypted MMKV (`laso-app-storage`):
- `auth` (`authSlice.tsx`): `user`, `token`, `isAuthenticated`, `demoMode`, `pendingVerification`
- `rides` (`RideSlice.tsx`): `activeRide`, `rideStatus`, `loading`, `error`
- `location` (`locationSlice.tsx`): `currentLocation`, `pickupLocation`, `destinationLocation`
- `driverLocation` (`driverLocationSlice.tsx`): live coordinates, heading, timestamps
- `chat` (`chatSlice.tsx`): keyed message arrays `messages[rideId]`
- `contacts` (`contactsSlice.tsx`): emergency contacts synced/picked locally
- `appConfig` (`appConfigSlice.tsx`): feature flags, `social_media` links (currently unpopulated)
- `ActiveRegions` (`ActiveRegionsSlice.tsx`): serviceable regions / geofence data
- `recentDestinations` (`recentDestinationsSlice.tsx`): recent searched places
- `language` (`languageSlice.tsx`): active locale code (`en`, `dz`, `ne`, `hi`, `bn`, `te`)
- `onboarding` (`onboardingSlice.tsx`): onboarding step/terms completion flags
- `socket` (`socketSlice.ts`): socket connection status & metrics
- `supportReasons` (`supportReasonsSlice.ts`): cached support/cancel/review reason dictionaries
- `theme` (`themeSlice.ts`): light/dark mode preference

### 6.2 Core Functional Screen Clusters (`Screens/`)
1. **Onboarding & Auth (`7` screens)**: `SplashScreen`, `GettingStartedScreen`, `AcceptTermsScreen`, `PermissionsScreen`, `Language`, `LoginRegistrationScreen` (+ `User-Registration`), `OtpVerificationScreen`.
2. **Discovery & Home (`4` screens)**: `HomeScreen` (with greeting, ride/explore grids, wallet/saved/recent cards), `ServicesScreen`, `RideSearchScreen` (pickup/drop search + saved Home/Work + "Select Rider" sheet), `SelectOnMapScreen`.
3. **Ride Booking & Tracking (`5` screens + `19` helper components/hooks)**: `RequestRideScreen` (vehicle selector, fares, promo modal, ride type selector, confirmation sheet), `RideSearchWaitingScreen` (15s simulated matching + cancel sheet), `RideScreen` (driver profile, OTP display, active map/route, safety/cancel actions), `ChangeDestinationScreen`, `RideCompletedScreen`, `RatingScreen`.
4. **Parcel & Logistics (`1` screen)**: `ParcelLogisticsScreen` (8 vehicle tiers, dimensions/weight/fragile/recipient/booking/claim flows, Nu. pricing).
5. **History, Chat & Account (`11` screens)**: `Ride history` (`index`, `ride-history`, `ride-history-details`), `message-screen`, `MyAccountScreen`, `EditProfileScreen`, `ProfileFeatureScreen` (Ride Pass, Saved Places, Emergency Contacts, Rewards, Wallet quick stats), `WalletScreen`, `NotificationsScreen`, `SettingsScreen`, `LanguageSelectionScreen`, `AboutScreen`, `InviteScreen`, `SupportScreen`, `HelpAndSupportScreen`, `ReportIssueScreen`, `ContactSupportScreen`, `SafetyCenterScreen`, `EmergencyServicesScreen`, `SelectContactScreen`.

### 6.3 Key Architectural Weaknesses Discovered in Source Inspection
1. **Coordinate Ordering Mismatch (`VERIFIED`)**: `LocalSimulationService` stores ride pickup/drop coordinates as `[latitude, longitude]` (`types/ride.ts` and legacy `data.json` mix conventions), while GeoJSON `Point`, `mockDrivers`, `driver_location`, and `types/ride.ts:26` comment expect `[longitude, latitude]`. Maps hooks (`RealMapView`) work around this with runtime heuristic checks (`Math.abs(a) > 90`).
2. **Currency & Region Split (`VERIFIED`)**: `ParcelLogisticsScreen` and `LocalizationContext.formatCurrency("BTN")` use Bhutanese Ngultrum (`Nu.`), phone validation defaults to Bhutan (`BT`, `+975`), and preset locations list 20 Bhutan places — yet `LocalSimulationService` defaults coordinates to **Jaipur, India (`26.9124, 75.7873`)**, and fare/wallet UI components hardcode `₹` (`INR`).
3. **Simulated Timers Coupled Directly to Storage (`VERIFIED`)**: `LocalSimulationService.readState()` and `currentRide` passively mutate ride statuses based on wall-clock `Date.now()` deltas (`15s` match, `5s` arrival/ongoing, `10s` auto-complete), meaning refreshing or polling state drives transitions rather than server events.
4. **Disabled Network/Socket Infrastructure (`VERIFIED`)**: `SocketInitializer` is not mounted; `MessageScreen` does not call socket send handlers; `DriverProfile` and `MessageScreen` call buttons display `"Contact unavailable"` alerts; `AcceptTermsScreen` displays unavailable policy alert; `SelectContactScreen` and `RideSearchScreen` "Select Rider" buttons have empty or missing `onPress` handlers.
5. **Unencrypted Storage of Sensitive State (`VERIFIED`)**: Auth tokens (when present), user PII, chat logs, saved places, and ride history sit in unencrypted MMKV (`laso-app-storage` and `laso.simulation.v1`) alongside Android `allowBackup="true"`.
