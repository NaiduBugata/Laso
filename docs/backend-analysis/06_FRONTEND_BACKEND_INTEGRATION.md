# 06 — Frontend-to-Backend Integration & Screen Mapping

> **Purpose**: Maps every inspected screen, modal, bottom sheet, and local provider in `laso-consumer` to its exact future `/api/v1` backend contract, Socket.IO event, and required client code changes.

---

## 1. Complete Screen-to-Backend Mapping Table (`VERIFIED` Screens -> `PROPOSED` APIs)

| Screen (`Screens/*`) | User Action | Current Implementation (`VERIFIED`) | Required Backend Operation | Required Data | Completion Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SplashScreen` | App launch bootstrap | Reads persisted Redux `onboarding`/`auth`, routes stack | `GET /api/v1/config/bootstrap`, `POST /api/v1/auth/token/refresh`, `GET /api/v1/rides/active` | Min app version, user/session, active ride recovery | Partial (local gate only) |
| `Language` (Onboarding) & `LanguageSelectionScreen` | Select app language (`en, dz, ne, hi, bn, te`) | Sets Redux `languageSlice`; 186 keys missing in `dz,ne,bn,te` | `PATCH /api/v1/users/me` (`preferred_locale`) | Locale code; server localized push/emails | Partial (missing translations) |
| `GettingStartedScreen` | View onboarding slides | Static carousel -> navigates to `AcceptTermsScreen` | None (optional CMS remote slides in `app_configs`) | Static assets / versioned slide JSON | Complete (UI) |
| `AcceptTermsScreen` | View Terms/Privacy & accept | Checkbox sets local Redux flag; links show **unavailable alert** | `POST /api/v1/users/me/consents` + live HTTPS URLs from `config/bootstrap` | `document_type`, `document_version`, `accepted_at` | **Partial (broken links, no server audit)** |
| `PermissionsScreen` | Grant Location & Notifications | Requests OS permissions locally | `POST /api/v1/users/me/devices` once FCM token obtained | `fcm_token`, OS permission state | Partial |
| `LoginRegistrationScreen` | Enter country code & mobile (`BT +975` default) | `countryPhoneService` validates E.164 -> navigates | `POST /api/v1/auth/otp/send` | `phone_e164`, `country_code`, `purpose` | Partial (no real SMS dispatch) |
| `User-Registration` | Enter first/last name, email | Passes form fields forward; no uniqueness check | `POST /api/v1/auth/register` | `first_name`, `last_name`, `email?`, consents | Partial (no API) |
| `OtpVerificationScreen` | Enter/verify 4-digit OTP | Calls `LocalAuthenticationProvider.verify` (**accepts any non-empty code**, sets `demoMode: true`) | `POST /api/v1/auth/otp/verify` & `POST /api/v1/auth/otp/send` (resend) | `phone_e164`, `otp`, `device` -> returns JWT + refresh token | **Stub / Insecure** |
| `HomeScreen` | View dashboard, grids (`Daily`, `Outstation`, `Rental`, `Pool`, `Tempo`, `Corporate`, `Parcel`), Wallet, Saved/Recent | Reads Redux + `LocalSimulationService` wallet/history; Jaipur default center | `GET /api/v1/users/me`, `GET /api/v1/geo/regions`, `GET /api/v1/catalog/categories`, `GET /api/v1/wallet`, `GET /api/v1/rides/active` | Categories enabled per zone, currency, balance, recent places | **Partial (unwired explore tiles)** |
| `ServicesScreen` | Browse services & launch flow | `Outstation` & `Rental` open **`coming_soon` modal**; `Daily`/`Pool`/`Parcel` navigate | `GET /api/v1/catalog/categories?region_id=...` | Dynamic service availability & pricing flags | **Partial (coming_soon modals)** |
| `RideSearchScreen` | Search addresses, select Home/Work, pick rider | `LocalSimulationService.getPlaceSuggestions` (20 Bhutan POIs); **"Select Rider" `Skip`/`Continue` buttons have NO `onPress`** | `GET /api/v1/geo/places/autocomplete`, `GET /api/v1/geo/places/details`, `GET/PUT /api/v1/users/me/saved-places`, `GET /api/v1/users/me/recent-destinations` | Query text, GPS bias, `place_id`, saved places | **Partial (unwired rider sheet)** |
| `SelectOnMapScreen` | Pan map pin & confirm pickup/drop | `expo-location` on-device `reverseGeocodeAsync` | `GET /api/v1/geo/geocode/reverse` | `latitude`, `longitude` -> formatted address & zone check | Partial (device geocoder only) |
| `SelectContactScreen` | Pick contact for ride/emergency | Renders `expo-contacts`; **contact row `onPress` is empty stub** | `POST /api/v1/users/me/emergency-contacts` or pass rider contact to booking | Selected `name`, `phone_e164` | **Broken / Unwired** |
| `RequestRideScreen` | Pick category, vehicle, promo, payment & confirm | Calls sim `getnearbydrivers`, `get-vehicle-segment`, `checkCouponStatus` (`"LASO"` substring), `requestRide`; **line 1201 mislabels Rental/Outstation as `"Pool"`**; hardcoded `₹` | `GET /api/v1/geo/nearby-drivers`, `POST /api/v1/geo/routes/estimate`, `POST /api/v1/rides/quotes`, `POST /api/v1/promotions/validate`, `POST /api/v1/rides` | `fare_quote_token`, `payment_method`, `promo_code`, `Idempotency-Key` | **Simulated / Needs fixes** |
| `RideSearchWaitingScreen` | Wait for driver match / cancel search | Polls `ride/:id`; sim auto-assigns driver at **+15s** with `otp: "4826"`; cancel calls sim `cancelRide` | Socket `rideStatus` + fallback `GET /api/v1/rides/active`, `POST /api/v1/rides/:id/cancel` | `rideId`, `reason_code` | **Simulated (15s timer)** |
| `RideScreen` | Track driver, view OTP, edit destination, call/chat, cancel, SOS | Sim auto-completes trip **10s** after assign (`14->15->16->18`); `DriverProfile` call shows `"Contact unavailable"`; `onDestinationChange` is empty `// TODO` | Socket `rideStatus`, `driver_location`, `RideOtp`, `cancelRide`, `completeRide`; `POST /api/v1/rides/:id/cancel`, `POST /api/v1/rides/:id/sos` | Driver telemetry, live ETA, polyline, masked call | **Simulated / Partial** |
| `ChangeDestinationScreen` | Search new drop-off, estimate & confirm | Calls sim `estimateDestinationChange` & `destinationChange`; result ignored by `RideScreen` | `POST /api/v1/rides/:id/destination-change/estimate` & `.../destination-change` | New destination `[lng, lat]`, updated quote & route | **Partial (UI callback broken)** |
| `message-screen` | In-ride chat & call driver | Dispatches local Redux `chatSlice.addMessage` **only**; call shows `"Contact unavailable"` | `GET/POST /api/v1/rides/:id/messages` + Socket `sendChatMessage` / `receiveChatMessage` | `rideId`, `body`, `clientMsgId` | **Stub (no socket/API call)** |
| `RideCompletedScreen` | View trip summary & proceed to rate | Renders simulated totals (`₹` hardcoded) -> Rating | `GET /api/v1/rides/:id` (final settled receipt) + Socket `completeRide` | Settled fare breakdown, tax, promo, payment status | Simulated |
| `RatingScreen` | Submit 1–5 star review & feedback | Calls sim `review-ride` + navigates Home | `POST /api/v1/rides/:id/review`, `GET /api/v1/support/reasons?type=5` | `rating`, `tags`, `comment` | Simulated |
| `ParcelLogisticsScreen` | Estimate, book, track & claim parcels (`Nu.`) | Sim 8 vehicles + weight/volume formula + 10s auto-delivery + local claims | `POST /api/v1/parcels/quotes`, `POST /api/v1/parcels`, `GET /api/v1/parcels`, `GET /api/v1/parcels/:id`, `POST .../cancel`, `POST .../claims` | Package dims/kg, scope, recipient E.164, POD photo keys | Simulated (`BTN` logic intact) |
| `Ride history` & `ride-history-details` | View past rides & trip details | Calls sim `consumer/history` (`getReq`) | `GET /api/v1/rides?cursor=...`, `GET /api/v1/rides/:id` | Paginated trips, static route map, invoice PDF link | Simulated |
| `MyAccountScreen` | View menu, legal links, logout | Legal links hidden/inactive unless `appConfig.social_media` populated; `logout` clears Redux | `GET /api/v1/users/me`, `GET /api/v1/config/bootstrap`, `POST /api/v1/auth/logout` | User summary, `social_media` policy URLs | Partial |
| `EditProfileScreen` | Update name, email, avatar image | `expo-image-picker` local URI + sim `UPDATE_PROFILE` | `POST /api/v1/users/me/avatar/upload-url` -> S3 PUT -> `PATCH /api/v1/users/me` | Pre-signed S3 key, profile DTO | Partial |
| `ProfileFeatureScreen` | Manage Ride Pass, Saved Places, Emergency Contacts, Rewards | Client-mutated `LocalSimulationService` Ride Pass / Rewards / Wallet | `GET/POST /api/v1/ride-passes/*`, `saved-places`, `emergency-contacts`, `users/me` | Pass plans, places, contacts, reward ledger | Simulated |
| `WalletScreen` | View balance, transactions, top up (`₹`) | Client-mutated `LocalSimulationService` wallet balance & synthetic txns | `GET /api/v1/wallet`, `POST /api/v1/wallet/topup/intent` | Gateway checkout URL / token, ledger history | **Simulated (no gateway)** |
| `NotificationsScreen` | Read notification list | Local simulated notifications array | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read` | Notification items, deep-link metadata | Simulated |
| `SettingsScreen` | Theme (`light/dark`), logout, preferences | Redux `themeSlice` + local alerts for delete/privacy | `PATCH /api/v1/users/me`, `DELETE /api/v1/users/me`, `POST /api/v1/auth/logout-all` | User settings, session revocation | Partial |
| `SupportScreen`, `HelpAndSupportScreen`, `ReportIssueScreen`, `ContactSupportScreen` | Browse FAQs, report issue, submit ticket | Calls sim `get-support-reasons/:type` & `create-support-request` | `GET /api/v1/support/reasons`, `POST /api/v1/support/tickets`, `GET /api/v1/support/tickets` | `reason_id`, `ride_id?`, S3 screenshot keys | Simulated |
| `SafetyCenterScreen`, `EmergencyServicesScreen` | Manage SOS, share trip, view safety tips | Local Redux contacts & `tel:` intents | `GET/POST /api/v1/users/me/emergency-contacts`, `POST /api/v1/rides/:id/sos` | Emergency contacts, live share URL | Partial |
| `InviteScreen`, `AboutScreen` | Copy referral code, view app info | Static/simulated referral string & version info | `GET /api/v1/users/me` (referral stats), `GET /api/v1/config/bootstrap` | Referral link, share copy, changelog | Partial |

---

## 2. Local Provider Replacement Matrix

| Client File (`VERIFIED`) | Current Behavior | Required Production Change (`PROPOSED`) |
| :--- | :--- | :--- |
| [runtime.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/runtime.ts) | Sets `LASO_SIMULATION_MODE = true` | Drive from `EXPO_PUBLIC_LASO_SIMULATION_MODE === 'true'` **only in local dev**; force `false` in `staging`/`production` |
| [LocalAuthenticationProvider.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalAuthenticationProvider.ts) | Accepts any non-empty OTP; returns no token | Remove from production code path; call `POST /api/v1/auth/otp/verify` |
| [LocalSimulationService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalSimulationService.ts) | Emulates all 24 endpoints + 15s/10s timers | Bypass completely when `LASO_SIMULATION_MODE === false`; retain only for Storybook/UI previews |
| [apiConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiConfig.ts) & [apiClient.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiClient.ts) | Split Laravel/Node URLs (`baseURL = undefined`) | Point single `EXPO_PUBLIC_API_BASE_URL` to `/api/v1`; implement 401 refresh-token interceptor queue |
| [SocketConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/socket/SocketConfig.ts) & [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx) | `url: ''`; `SocketInitializer` unmounted | Configure `EXPO_PUBLIC_SOCKET_URL`; mount `SocketInitializer` when authenticated |
| [mmkvStorage.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/storage/mmkvStorage.ts) | Unencrypted MMKV for Redux & auth tokens | Store `access_token` & `refresh_token` in `expo-secure-store` (Android Keystore); encrypt MMKV |

---

## 3. Required Client-Side Fixes & Migration Strategy

### 3.1 Critical Frontend Bugs to Fix Alongside Backend Hookup (`VERIFIED`)
1. **Mount `SocketInitializer` & `InternetConnectionWrapper`** inside [App.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/App.tsx) when `!LASO_SIMULATION_MODE`.
2. **Fix `RideSearchScreen` (L1465–1484)** `Skip`/`Continue` missing `onPress`, **`SelectContactScreen` (L43–47)** empty row handler, and **`RideScreen` (L280–283)** `onDestinationChange` TODO stub.
3. **Fix `RequestRideScreen` (L1201)** category label ternary so `11 -> "Rental"` and `12 -> "Outstation"` instead of `"Pool"`.
4. **Standardize Currency Formatting**: Replace hardcoded `₹` in `FareEstimateSelector`, `RideConfirmationBottomSheet`, `RideSearchWaitingScreen`, `RideCompletedScreen`, `RideScreen`, `ChangeDestinationScreen`, and `WalletScreen` with `formatCurrency(amount, region.currency_code)` from `LocalizationContext`.
5. **Wire `message-screen` Chat & Calls**: Dispatch `ChatEventHandler.sendChatMessage` / `POST /rides/:id/messages` instead of Redux-only `addMessage`, and replace `"Contact unavailable"` alerts with masked call endpoints.
6. **Remove `demoMode` Bypass** in `RootNavigator.tsx` & `authSlice.tsx` for production builds.
7. **Complete Localization Files**: Fill **186 missing translation keys** in `dz.json`, `ne.json`, `bn.json`, `te.json` to match `en.json` (`305` keys).

### 3.2 Client State Migration Rules
- On upgrade from v15 simulation build -> production build (`v16+`): `freshInstallDetector` / migration thunk must **purge** `laso.simulation.v1`, legacy `demoMode: true` auth state, and stale `token: null` sessions so users cleanly re-authenticate via real SMS OTP.
