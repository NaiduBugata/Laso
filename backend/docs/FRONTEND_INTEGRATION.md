# LaSO Consumer Application — Backend Integration Architecture

## 1. Environment & Mode Switch

Frontend simulation bypass has been isolated behind:

- `src/services/simulation/runtime.ts`: `LASO_SIMULATION_MODE = process.env.EXPO_PUBLIC_LASO_SIMULATION_MODE === "true"`
- `.env.development` (default development target against local NestJS backend via Android Emulator host alias `10.0.2.2` / `adb reverse tcp:3000 tcp:3000`):
  - `EXPO_PUBLIC_LASO_SIMULATION_MODE=false`
  - `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api/v1`
  - `EXPO_PUBLIC_SOCKET_URL=http://10.0.2.2:3000`

No secrets, database URIs, or JWT signing keys are stored in `EXPO_PUBLIC_*`.

## 2. Token Storage & Refresh Rotation

- `config/storage/tokenVault.ts` stores `accessToken` and `refreshToken` inside an encrypted MMKV vault (`laso-auth-vault`).
- `redux/store.tsx` uses `authVaultTransform` so plaintext JWTs are stripped from unencrypted Redux Persist MMKV blobs and rehydrated cleanly from `tokenVaultStorage`. Any persisted `demoMode` flag is cleared automatically when `LASO_SIMULATION_MODE` is `false`.
- `config/apiClient.ts` injects `Authorization: Bearer <accessToken>` and performs single-flight token rotation against `POST /api/v1/auth/token/refresh` on HTTP `401` responses, clearing tokens and resetting auth state if refresh fails.
- `android/app/src/main/AndroidManifest.xml` enforces `android:allowBackup="false"`, and cleartext HTTP traffic for local dev (`10.0.2.2`, `127.0.0.1`, `localhost`) is scoped strictly to `android/app/src/debug/AndroidManifest.xml` and `android/app/src/debug/res/xml/network_security_config.xml`.

## 3. Transport Adapter (`config/backendAdapter.ts` & `config/apiService.ts`)

When `LASO_SIMULATION_MODE` is `false`:
- `config/apiService.ts` never falls back to `LocalSimulationService` if requests fail — network or backend errors surface directly to screens.
- Direct `/api/v1/*` routes (`auth/*`, `users/*`, `geo/*`, `catalog/*`, `rides*`, `parcels*`, `wallet*`, `payments*`, `promotions*`, `ride-passes*`, `notifications*`, `support*`, `config/*`) pass directly to NestJS and unwrap the `{ success, data, meta }` envelope.
- Legacy `ENDPOINTS.*` calls are translated in `config/backendAdapter.ts` (`consumer/get-vehicle-segment`, `ride/requestride`, `ride/:id`, `ride/cancelride`, `ride/checkcouponstatus`, `ride/estimatedestinationchange`, `ride/destinationchange`, `consumer/review-ride`, `consumer/get-geocode`, `consumer/get-support-reasons`, `consumer/create-support-request`, `consumer/history`, `consumer/profile`).

## 4. Consumer Screen Integration Map

| Screen / Component | File | Backend Integration |
|---|---|---|
| App Bootstrap & Quarantine | `App.tsx` | Mounts `<InternetConnectionWrapper>` and `<SocketInitializer />` (when `!LASO_SIMULATION_MODE`), fetches `GET /api/v1/config/bootstrap`, quarantines legacy `laso.simulation.v1` blob |
| Auth Guard & Routing | `routes/Navigators/RootNavigator.tsx` | Requires valid vault/session `token` (`demoMode` ignored when `!LASO_SIMULATION_MODE`) |
| Legal Policy Links | `Screens/AcceptTermsScreen/index.tsx` | Reads `social_media` policy URLs from `appConfig` (`GET /api/v1/config/bootstrap`) and opens via `Linking.openURL` |
| Phone Login | `Screens/LoginRegistrationScreen/LoginRegistrartionScreen.tsx` | Calls `POST /api/v1/auth/otp/send` (`purpose: "login"`) |
| Registration | `Screens/LoginRegistrationScreen/User-Registration.tsx` | Calls `POST /api/v1/auth/otp/send` (`purpose: "register"`) or `POST /api/v1/auth/register` with onboarding token |
| OTP Verification | `Screens/OtpVerificationScreen/index.tsx` | Calls `POST /api/v1/auth/otp/verify`, branches cleanly on `requiresRegistration`, supports resend OTP, saves tokens to `tokenVaultStorage` |
| Ride Search & Rider Modal | `Screens/RideSearchScreen/index.tsx` | Wired `Skip` and `Continue` handlers in rider selection modal + recipient contact navigation |
| Emergency / Recipient Contacts | `Screens/Contacts/SelectContactScreen.tsx` | Wired contact selection `onPress` + `POST /api/v1/users/me/emergency-contacts` |
| Fare Estimation & Booking | `Screens/RequestRideScreen/index.tsx`, `FareEstimateSelector.tsx`, `RideConfirmationBottomSheet.tsx` | Dynamic currency formatting (`formatZoneMoney` via `utils/money.ts`), signed fare quote tokens (`POST /api/v1/rides/quotes` -> `POST /api/v1/rides`), `"Rental"` / `"Outstation"` labels |
| Driver Dispatch Wait | `Screens/RideSearchWaitingScreen/index.tsx` | Disables 15s simulation timer when `!LASO_SIMULATION_MODE`; subscribes to Socket.IO `rideStatus` + polls `GET /api/v1/rides/:id` |
| Active Ride & Destination Change | `Screens/RideScreen/index.tsx`, `Screens/RideScreen/components/DriverProfile.tsx` | Disables 10s auto-complete timer when `!LASO_SIMULATION_MODE`, updates `activeRide` via `onDestinationChange`, calls `GET /api/v1/rides/:id/call-relay` |
| In-Ride Messaging & Relay | `Screens/message-screen/index.tsx` | Loads `GET /api/v1/rides/:id/messages`, sends via `POST /api/v1/rides/:id/messages` with `clientMsgId`, checks `GET /api/v1/rides/:id/call-relay` |
| Ride Completion & Rating | `Screens/RideCompletedScreen/index.tsx` | Displays zone currency via `formatZoneMoney`, submits review via `POST /api/v1/consumer/review-ride` -> `/api/v1/rides/:id/review` |
| Wallet & Sandbox Top-up | `Screens/WalletScreen/index.tsx` | Loads `GET /api/v1/wallet`, initiates `POST /api/v1/wallet/topup/intent` (+ dev sandbox confirm / external checkout URL) |
| Parcel & Logistics | `Screens/ParcelLogisticsScreen/index.tsx` | Connects `GET /api/v1/parcels`, `GET /api/v1/parcels/:id`, `POST /api/v1/parcels`, `POST /api/v1/parcels/:id/cancel`, `POST /api/v1/parcels/:id/claims`; disables consumer status-spoofing buttons and auto-deliver timers |
| Localization | `locales/{en,hi,dz,ne,bn,te}.json` | Full 305-key parity verified across all 6 supported locales (`missing_vs_en = 0`) |
