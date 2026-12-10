# 02 — Functional Requirements, Workflows & Business Rules

> **Verification Legend**: `VERIFIED` = directly observed in code; `INFERRED` = deduced from UI/types/docs; `MISSING` = absent in current codebase; `PROPOSED` = required backend rule.

---

## 1. Authentication, Onboarding & User Management

### 1.1 Current Client Workflow (`VERIFIED`)
1. **Splash (`SplashScreen`)**: Reads Redux persisted onboarding & auth flags; routes unauthenticated users to onboarding or login.
2. **Language Selection (`Screens/Language/index.tsx`)**: Allows selecting among 6 languages (`en`, `dz` Dzongkha, `ne` Nepali, `hi` Hindi, `bn` Bengali, `te` Telugu). **Gap**: Only `en.json` and `hi.json` contain all **305** keys; `dz`, `ne`, `bn`, and `te` contain only **119** keys (**186 keys missing**, falling back or rendering raw keys).
3. **Getting Started & Terms (`GettingStartedScreen`, `AcceptTermsScreen`)**: Displays welcome carousel and Terms/Privacy consent checkboxes. Policy links in `AcceptTermsScreen` currently trigger a local Alert: `"The policy document is not available in the app right now."` (`VERIFIED`). No timestamped consent record is transmitted to a server.
4. **Permissions (`PermissionsScreen`)**: Requests foreground location and notification permissions (`ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`). Background location is explicitly disabled in `app.config.ts`.
5. **Login / Registration (`LoginRegistrationScreen`, `User-Registration.tsx`)**:
   - Uses [countryPhoneService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/phone/countryPhoneService.ts#L1-L281) powered by `libphonenumber-js/max`.
   - Defaults to **Bhutan (`BT`, `+975`)** and pins regional neighbors (`BT`, `IN`, `NP`, `BD`) at the top of the country picker, normalizing valid inputs to E.164 (`normalizedE164`, `countryCode`, `callingCode`, `nationalNumber`).
   - Collects optional user details (`fullName`, `email`) during registration.
6. **OTP Verification (`OtpVerificationScreen`)**:
   - Accepts a 4-digit OTP input. Even though `config/apiConfig.ts` defines `consumer/send_otp` and `consumer/login`, `OtpVerificationScreen` calls [LocalAuthenticationProvider.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalAuthenticationProvider.ts#L15-L40), which **accepts ANY non-empty verification string**, checks zero backend OTP state, issues **no JWT**, and dispatches `authSlice.startDemoSession` (`token: null, demoMode: true`).

### 1.2 Required Production Authentication & Profile Rules (`PROPOSED`)
- **FR-AUTH-01**: Enforce server-side 6-digit (or policy-defined 4/6-digit) cryptographic OTP challenge stored hashed in Redis/PostgreSQL with 5-minute TTL, max 5 failed attempts (lockout), max 3 resends per 10-minute window, and SMS/gateway delivery receipt tracking.
- **FR-AUTH-02**: Enforce unique E.164 phone numbers (`country_code` + `phone_e164`) per user role (`consumer`). Email must be optional or unique-verified if supplied.
- **FR-AUTH-03**: Issue short-lived JWT access token (15 min) + opaque cryptographically random rotating refresh token (30 days) bound to `device_id`, OS, and app version. Eliminate `demoMode` bypass in production builds.
- **FR-AUTH-04**: Persist immutable **Consent & Legal Acceptance** records (`terms_version`, `privacy_version`, `accepted_at`, `ip_address`, `device_id`) and host live HTTPS policy documents to replace alert stubs.
- **FR-AUTH-05**: Support full profile CRUD (`first_name`, `last_name`, `email`, `avatar_url` via S3 pre-signed upload), preferred locale, emergency contacts sync/CRUD, saved places (`Home`, `Work`, `Other`), multi-device logout (`logout_all`), and GDPR/self-service account deletion/anonymization (grace period + active-ride block).

---

## 2. End-to-End Ride Booking Workflow & Simulation Trace

### 2.1 Verified Code Execution Path
1. **Home / Search (`HomeScreen` -> `RideSearchScreen`)**:
   - Reads current GPS via `useLocation` / `robustLocationManager`, saved places, and recent destinations from Redux + `LocalSimulationService`.
   - Allows manual text search against `LocalSimulationService.getPlaceSuggestions` (includes 20 Bhutan presets in `defaultBhutanLocations.ts`) or map pin drop via `SelectOnMapScreen` (`expo-location` reverse geocoding).
   - **Verified Bug**: "Select Rider" bottom sheet in `RideSearchScreen` renders `Skip` and `Continue` buttons with **no `onPress` handlers**, and `SelectContactScreen` row press is an empty stub.
2. **Vehicle & Fare Selection (`RequestRideScreen`)**:
   - Fetches nearby simulated drivers (`ride/getnearbydrivers`) and vehicle quotes (`consumer/get-vehicle-segment`) via `postReq`/`getReq`.
   - Distance in simulation (`LocalSimulationService.ts`): `Math.max(1.2, haversineKm(source, destination) * 1.35)` with straight-line polyline fallback in `routingService.ts` unless HTTPS proxy is configured.
   - Fare formula (`LocalSimulationService.ts`): `Math.round(baseFare + distanceKm * perKm)` across 4 simulated vehicles (`laso-bike`, `laso-auto`, `laso-mini`, `laso-sedan`).
   - **Verified Label Bug**: `RequestRideScreen/index.tsx:1201` passes `rideTypeName={selectedRideCategory === 10 ? "Daily" : "Pool"}`, mislabeling Rental (`11`) and Outstation (`12`) categories as `"Pool"`.
   - Supports Promo Code check (`ride/checkCouponStatus` -> currently accepts any code containing `"LASO"` or seeded coupons) and Payment method selector (`cash`, `wallet`, `card`/`upi` UI).
3. **Ride Request & Accelerated Dispatch (`RideSearchWaitingScreen` -> `LocalSimulationService`)**:
   - Calls `ride/requestRide` (`postReq`).
   - `LocalSimulationService` creates ride in status `12` (`REQUESTED`), assigns `otp: "4826"`, and sets **`driverAssignmentDeadlineAt = createdAt + 15000` (15 seconds)**.
   - Polling (`ride/{id}` / `RideSearchWaitingScreen`) invokes `LocalSimulationService.readState()`, which checks `Date.now() >= driverAssignmentDeadlineAt` and automatically promotes the ride to **`14` (`ACCEPTED`)**, attaching a synthetic driver (`assignedAt = Date.now()`).
4. **Active Ride Progression (`RideScreen` -> `LocalSimulationService`)**:
   - Passive state reads trigger timed promotions without any driver interaction:
     - `now - assignedAt >= 5000` ms -> **`15` (`DRIVER_ARRIVED`)** / **`16` (`ONGOING`)** progression in simulation (`readState` / `currentRide`).
     - `now - assignedAt >= 10000` ms (**10 seconds** after assignment) -> automatically sets status **`18` (`COMPLETED`)**!
   - `ChangeDestinationScreen` calls `ride/estimateDestinationChange` and `ride/destinationChange`, updating simulation fare/destination, **but `RideScreen/index.tsx:280-283` passes an empty `// TODO` `onDestinationChange` callback**, ignoring live UI updates.
   - Chat (`message-screen/index.tsx`) dispatches `chatSlice.addMessage` locally only and **does not invoke socket events**; Call buttons in `DriverProfile` and `message-screen` trigger `"Contact unavailable"` alerts.
5. **Completion, Rating & History (`RideCompletedScreen`, `RatingScreen`, `Ride history`)**:
   - Displays hardcoded/simulated fare breakdown, transitions to 5-star review + reason chips (`consumer/review-ride`), and reads completed records from `consumer/history`.

### 2.2 Required Ride Lifecycle State Machine (`PROPOSED`)
Existing status integers from [utilityFunctions.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/utilities/utilityFunctions.tsx) must remain mapped on the wire (`status_code`) alongside canonical string state enums (`status`):

```mermaid
stateDiagram-v2
    [*] --> REQUESTED: Rider confirms booking (12)
    REQUESTED --> SEARCHING: Dispatch worker queues wave
    SEARCHING --> ACCEPTED: Driver accepts atomically (14)
    SEARCHING --> NO_DRIVER_AVAILABLE: All waves exhausted / TTL expired (20)
    SEARCHING --> CANCELED_BY_USER: Rider cancels pre-match (10)
    ACCEPTED --> DRIVER_ARRIVED: Driver geofence arrival (15)
    ACCEPTED --> CANCELED_BY_USER: Rider cancels (fee check) (10)
    ACCEPTED --> CANCELED_BY_DRIVER: Driver cancels -> optional re-dispatch (11)
    DRIVER_ARRIVED --> ONGOING: Driver verifies 4-digit start OTP (16)
    DRIVER_ARRIVED --> CANCELED_BY_USER: Rider cancels / wait fee (10)
    DRIVER_ARRIVED --> CANCELED_BY_DRIVER: Driver cancels / no-show timer (11)
    ONGOING --> COMPLETED: Driver ends trip + server settles fare (18)
    NO_DRIVER_AVAILABLE --> [*]
    CANCELED_BY_USER --> [*]
    CANCELED_BY_DRIVER --> [*]
    COMPLETED --> [*]
```

| State (`Code`) | Allowed Actors | Transition Conditions & Rules | Real-Time Events Emitted |
| :--- | :--- | :--- | :--- |
| `REQUESTED` (`12`) | Consumer, Dispatch | Created with idempotency key, zone check, fare lock & wallet hold (if wallet) | `ride:created`, `rideStatus` |
| `ACCEPTED` (`14`) | Driver | First valid driver locking row via `FOR UPDATE` + Redis lock; generates 4-digit random OTP | `ride:accepted`, `rideStatus` |
| `DRIVER_ARRIVED` (`15`) | Driver / System | Driver within pickup geofence (<= 150m) triggers arrival; starts free-wait countdown | `ride:driver_arrived`, `rideStatus` |
| `ONGOING` (`16`) | Driver | Driver submits rider OTP matching hashed OTP on ride (max 5 tries); starts trip meter | `ride:started`, `RideOtp`, `rideStatus` |
| `COMPLETED` (`18`) | Driver / System | Ends trip at destination, calculates actual distance/wait/toll fare, settles ledger | `ride:completed`, `completeRide`, `rideStatus` |
| `CANCELED_BY_USER` (`10`) | Consumer | Allowed in `12`, `14`, `15`; blocked in `16`; applies grace-period cancellation fee rules | `ride:canceled`, `cancelRide`, `rideStatus` |
| `CANCELED_BY_DRIVER` (`11`) | Driver / Admin | Allowed in `14`, `15`; increments driver cancel metric & triggers optional re-match | `ride:canceled_by_driver`, `rideStatus` |
| `NO_DRIVER_AVAILABLE` (`20`) | System | Dispatch TTL (e.g. 90–120s) expires without driver acceptance; releases wallet hold | `ride:expired`, `rideStatus` |

---

## 3. Ride & Vehicle Categories Matrix (`VERIFIED` vs `MISSING`)

**Crucial Finding**: Visible icons on `HomeScreen` do **not** reflect implemented booking flows. Verified status across `HomeScreen`, `ServicesScreen`, `RequestRideScreen`, `LocalSimulationService.ts`, and `parcelVehicleConfig.ts`:

| Category | Code / ID | UI Presence | Sim Logic (`LocalSimulationService`) | Pricing & Capacity Rules | Current Status & Backend Requirement |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Daily Ride** | `10` (`daily`) | `HomeScreen`, `ServicesScreen`, `RequestRideScreen` | Full quote + booking across `laso-bike`, `laso-auto`, `laso-mini`, `laso-sedan` | `baseFare + km * perKm` (30/8, 45/12, 65/15, 90/19) | `VERIFIED` (Sim only) -> Needs zone/time tariff engine |
| **Pool** | `20` (`pool`) | `HomeScreen`, `ServicesScreen`, `RequestRideScreen`, `pool-rides.tsx` | Quotes `laso-bike`, `laso-auto` (note: UI maps Pool cleanly, sim allows `[10, 20]`) | Seat-based sharing discount (UI shows `1.1x` strikethrough) | **Partial** -> Needs real multi-rider route-matching & shared fare split |
| **Rental** | `11` (`rental`) | `HomeScreen`, `ServicesScreen` (**"coming_soon"** modal), `RideTypeSelector` | Simulated vehicles `laso-mini`, `laso-sedan` have type `11`, no hourly package UI | Requires hourly/km package tiers (`2h/20km`, `4h/40km`, extra hr/km) | **Partial / Coming Soon** -> Needs hourly package pricing & overtime billing |
| **Outstation** | `12` (`outstation`) | `HomeScreen`, `ServicesScreen` (**"coming_soon"** modal), `RideTypeSelector` | `laso-mini`, `laso-sedan` include type `12`, no round-trip/driver-allowance UI | Needs intercity zones, min km/day, driver batta/night charge, one-way vs round-trip | **Partial / Coming Soon** -> Needs intercity zone matrix & round-trip flows |
| **One-Way** | `INFERRED` | Mentioned conceptually with Outstation | Not distinctly modeled | Intercity one-way return surcharge | `MISSING` -> Model as `outstation_one_way` trip subtype |
| **Bike** | `laso-bike` | Vehicle option in `RequestRideScreen` & `ParcelLogisticsScreen` | `base 30`, `8/km`, `types: [10,20]`; parcel `0 fixed, 13/km, 20kg max` | Ride: 1 pax; Parcel: <=20 kg (`35x30x25 cm`) | `VERIFIED` (Sim) -> Needs vehicle class eligibility |
| **Auto** | `laso-auto` | Vehicle option in `RequestRideScreen` & `ParcelLogisticsScreen` | `base 45`, `12/km`, `types: [10,20]`; parcel `15 fixed, 16/km, 60kg max` | Ride: 3 pax; Parcel: <=60 kg (`60x50x50 cm`) | `VERIFIED` (Sim) -> Needs regional auto availability |
| **Mini** | `laso-mini` | Vehicle option in `RequestRideScreen` & `ParcelLogisticsScreen` (`mini_car`) | `base 65`, `15/km`, `types: [10,11,12]`; parcel `25 fixed, 18/km, 80kg` | Ride: 4 pax; Parcel: <=80 kg (`80x60x50 cm`) | `VERIFIED` (Sim) -> Standard hatchback tariff |
| **Sedan** | `laso-sedan` | Vehicle option in `RequestRideScreen` & `ParcelLogisticsScreen` | `base 90`, `19/km`, `types: [10,11,12]`; parcel `35 fixed, 20/km, 100kg` | Ride: 4 pax; Parcel: <=100 kg (`90x65x55 cm`) | `VERIFIED` (Sim) -> Sedan tariff |
| **SUV / Prime Sedan / Prime SUV** | `MISSING` (`parcel` has `suv`) | Asset keys exist in `vehicleCategoryAssets.ts`; `suv` in parcel config only | **Not present** in ride `VEHICLES` array | Need 6-pax capacity (`SUV`) & premium/comfort tier multipliers | **Partial (Assets/Parcel only)** -> Seed in `vehicle_categories` table |
| **Tempo Traveller** | UI tile only | `HomeScreen` Explore grid (`tempo`) | Routes to search or fallback; **no dedicated vehicle/fare config** | Needs 12–17 pax capacity & charter/outstation tariff | **UI Only / MISSING Logic** -> Group charter category |
| **Corporate** | UI tile only | `HomeScreen` Explore grid (`corporate`) | **No corporate account, billing code, or approval workflow exists** | Needs org accounts, monthly invoicing, ride policies, cost centers | **UI Only / MISSING Logic** -> Phase 6+ B2B module |
| **Parcel & Logistics** | `parcel` | `HomeScreen`, `ServicesScreen`, `ParcelLogisticsScreen` | **8 vehicles** (`bike`, `auto`, `mini_car`, `sedan`, `suv`, `cargo_van`, `mini_truck`, `truck`) | Detailed weight/volume/scope formula (`Nu.`), POD & claims | `VERIFIED` (Sim) -> Needs dedicated logistics dispatch & POD |

---

## 4. Parcel & Logistics Business Rules (`VERIFIED`)

From [parcelVehicleConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/parcelVehicleConfig.ts#L1-L139) and `LocalSimulationService.ts:241-307`:
- **8 Vehicle Tiers**: `bike` (20kg), `auto` (60kg), `mini_car` (80kg), `sedan` (100kg), `suv` (180kg), `cargo_van` (600kg), `mini_truck` (1,500kg), `truck` (5,000kg).
- **Exact Simulated Pricing Formula (`BTN` / `Nu.`)**:
  - `baseCharge = 45`
  - `vehicleCharge = fixedBase + distanceKm * perKm` (`bike: 0 + 13/km` up to `truck: 150 + 40/km`)
  - `weightCharge = totalWeightKg * 5`
  - `additionalItemCharge = Math.max(0, quantity - 1) * 10`
  - `volumeCharge = (totalVolumeCm3 / 1000) * 0.5`
  - `distanceScopeSurcharge`: `local = 0`, `intercity = distanceKm * 1`, `long_distance_domestic = distanceKm * 2`, `international = 100 + distanceKm * 12` (cross-border Bhutan/India/Nepal/Bangladesh support!).
- **Order & Claims Workflows**: `ParcelLogisticsScreen` implements dimension/weight checks, fragile flag, recipient name/phone, local status progression (`created -> matched -> in_transit -> delivered` auto-advancing after 10s), and damage/loss claim filing (`parcel_claims`). **Missing on backend**: customs/border eligibility verification, delivery/pickup PIN/OTP verification, mandatory Proof-of-Delivery (POD) photos, and weight/dimension audit adjustment.

---

## 5. Maps, Geo-Location & Spatial Rules (`VERIFIED`)

- **SDK & Rendering**: `react-native-maps` (`PROVIDER_GOOGLE`) in [RealMapView.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/components/RealMapView.tsx#L1-L406).
- **Geocoding & Search**: Uses on-device `expo-location` (`reverseGeocodeAsync` / `geocodeAsync`) + 20 hardcoded Bhutan POIs in [defaultBhutanLocations.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/maps/defaultBhutanLocations.ts#L1-L224). **No Google Places Autocomplete or Place Details API is active** (`consumer/get-geocode` returns simulated/static matches).
- **Routing & ETA**: [routingService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/maps/routingService.ts#L1-L69) checks optional HTTPS `EXPO_PUBLIC_LASO_MAP_ROUTING_PROXY_URL` + `EXPO_PUBLIC_LASO_ENABLE_REAL_ROUTING`; both are disabled by default, so all distances and polylines use **Haversine straight-line calculation (`createApproximateRoute`)** with `* 1.35` road-factor estimation for fares.
- **Geofencing**: [geofencingUtils.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/utilities/geofencingUtils.ts) imports `h3-js` and ray-casting polygon checks against Redux `ActiveRegions`, which must be hydrated from a PostGIS/H3 backend.

---

## 6. Prioritized Functional & Architectural Gaps (`P0`–`P3`)

| Priority | Gap / Defect | Evidence in Codebase | Production Backend / App Fix Required |
| :--- | :--- | :--- | :--- |
| **P0 (Blocker)** | Any OTP accepted; `demoMode` bypasses login | `LocalAuthenticationProvider.ts`, `RootNavigator.tsx` | Server-side SMS OTP challenge, JWT+refresh tokens, remove `demoMode` |
| **P0 (Blocker)** | Simulation intercepts all HTTP & auto-completes rides in 10s | `apiService.ts`, `LocalSimulationService.ts` | Disable simulation mode in prod builds; real REST + Socket.IO dispatch |
| **P0 (Blocker)** | Client-authoritative wallet balance, fares, promos, Ride Pass | `LocalSimulationService.ts`, `WalletScreen`, `ProfileFeatureScreen` | Server-side double-entry ledger, fare calculation, payment webhooks |
| **P0 (Blocker)** | Currency (`Nu.` vs `₹`) & region (Jaipur vs Bhutan) conflict | `ParcelLogisticsScreen`, `RequestRideScreen`, `LocalSimulationService.ts` | Zone-driven currency metadata (`BTN`/`INR`) + real Bhutan/regional GIS |
| **P1 (High)** | Unwired UI controls: Rider sheet, Contacts, Chat socket, Calls, Terms | `RideSearchScreen:1465`, `SelectContactScreen:43`, `message-screen`, `AcceptTermsScreen` | Wire navigation/API calls, Socket.IO chat persistence, masked VoIP/tel, live policy URLs |
| **P1 (High)** | `ChangeDestinationScreen` result ignored by `RideScreen` | `RideScreen/index.tsx:280-283` (`// TODO`) | Implement live destination-change recalculation, driver approval, and UI update |
| **P1 (High)** | Coordinate order conflict (`[lat,lng]` vs `[lng,lat]`) & `RequestRideScreen:1201` label bug | `LocalSimulationService.ts`, `types/ride.ts`, `RequestRideScreen:1201` | Standardize API v1 GeoJSON `[lng,lat]` + typed `{lat,lng}` DTO; fix category label |
| **P1 (High)** | `SocketInitializer` unmounted; `EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY` in `.env.development` | `App.tsx`, `.env.development` | Mount `SocketInitializer` for real builds; restrict/rotate keys & use Maps backend proxy |
| **P2 (Medium)** | Incomplete service categories (`Outstation`, `Rental`, `Pool`, `Tempo`, `Corporate`, `SUV`) | `ServicesScreen` (`coming_soon`), `HomeScreen`, `LocalSimulationService` | Implement dynamic zone-aware `vehicle_categories` & category-specific fare engines |
| **P2 (Medium)** | 186 localization keys missing across `dz`, `ne`, `bn`, `te` vs `en`/`hi` | `locales/*.json` (`305` vs `119` keys) | Complete translations and support OTA localization bundles or server-localized messages |
| **P3 (Low)** | Zero automated tests; legacy debug components bundled in screens | `ChatDebugComponent.tsx`, `SocketConnectionDebugger.tsx`, no `*.test.*` | Guard debuggers behind `__DEV__` flags; add backend + client contract tests |
