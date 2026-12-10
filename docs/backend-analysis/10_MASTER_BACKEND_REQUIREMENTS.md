# 10 — Master Backend Engineering & Architecture Specification (LaSO Platform)

> **Standalone Agent Handoff Document**: This master specification consolidates all `VERIFIED` findings from the `laso-consumer` codebase alongside `PROPOSED` production backend architecture, database schema, REST/Socket contracts, security controls, frontend fixes, and delivery gates. A backend implementation agent can build the complete platform directly from this specification without prior conversation context.
>
> **Companion Reports (`docs/backend-analysis/`)**: [01 Source Analysis](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/01_APPLICATION_SOURCE_CODE_ANALYSIS.md) · [02 Functional](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/02_FUNCTIONAL_REQUIREMENTS.md) · [03 Architecture](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/03_BACKEND_ARCHITECTURE.md) · [04 Database & ERD](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/04_DATABASE_SCHEMA_AND_ERD.md) · [05 API Spec](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/05_API_ENDPOINT_SPECIFICATION.md) · [06 Integration](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/06_FRONTEND_BACKEND_INTEGRATION.md) · [07 Security](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/07_SECURITY_AND_PRODUCTION_READINESS.md) · [08 Roadmap](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/08_BACKEND_IMPLEMENTATION_ROADMAP.md) · [09 Admin & Driver](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/09_ADMIN_AND_DRIVER_REQUIREMENTS.md)

---

## 1. System Snapshot & Verified Codebase Baseline
- **Existing Client**: `laso-consumer` (React Native `0.79.6`, Expo `~53.0.27`, React `19.0.0`, v`15.0.0` / `versionCode: 15`, Android pkg `com.laso.consumer`).
- **Analyzed Scope (`VERIFIED`)**: `434` repository files (`213` app TS/JS source files outside `android/`, `assets/`, `docs/`, `patches/`, `release/`, `.expo/`), `36` `RootNavigator` `<Stack.Screen>` entries + `4` `BottomTabNavigator` tabs (`39` mounted routes + `5` unmounted constants in `ScreenRouteNames.tsx`), `14` Redux Persist slices backed by unencrypted MMKV, and **0** existing automated tests.
- **Current Runtime Mode**: `LASO_SIMULATION_MODE = true` ([runtime.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/runtime.ts)). `apiService.ts` intercepts all HTTP requests to `LocalSimulationService.ts`; `apiConfig.ts` `baseURL = undefined`; `SocketConfig.ts` `url = ''`; `SocketInitializer.tsx` is unmounted; `LocalAuthenticationProvider.ts` accepts any non-empty OTP string and starts `demoMode: true`.

---

## 2. Non-Negotiable Architectural & Engineering Guardrails
1. **Unify Split Backends**: Consolidate legacy `server: 0` (Node/Socket) and `server: 1` (Laravel) into one **TypeScript Modular Monolith** (`/api/v1` + Socket.IO 4.x).
2. **Coordinate Standard**: PostgreSQL PostGIS SRID 4326 and GeoJSON use **`[longitude, latitude]`** strictly. Structured JSON objects also expose explicit numeric `latitude` & `longitude` properties to eliminate ambiguity.
3. **Monetary Standard**: Store and compute all money in **`BIGINT` minor units** (`100` minor = `1` major unit) paired with ISO-4217 `currency_code` (`BTN` or `INR`), fixing `data.json` floats and UI `₹` vs `Nu.` conflicts.
4. **Phone Standard**: Normalize all mobile numbers via `libphonenumber-js` to E.164 (`+975...`, `+91...`, etc.), defaulting Bhutan (`BT`).
5. **Server Authority**: Never trust client-supplied fares, promo discounts, wallet balances, Ride Pass expiry, or ride state timestamps.

---

## 3. Target Technology Stack (`PROPOSED`)
- **Backend Framework**: Node.js 22 LTS + NestJS + Fastify + TypeScript 5 + Zod/`class-validator` + OpenAPI 3.1.
- **Database**: PostgreSQL 16 + PostGIS 3.4 (ACID row locks, `GIST` geography indexes, `JSONB`, partitioned telemetry).
- **Cache, GEO & Queues**: Redis 7 (driver `GEOADD`/`GEOSEARCH`, H3 demand/surge cache, OTP TTLs, rate limits, `SET NX` locks, Socket.IO Redis Adapter, BullMQ workers).
- **Real-Time & Push**: Socket.IO 4.x (`WSS`) + Firebase Cloud Messaging (FCM v1) & APNs fallback.
- **Storage & External Providers**: S3/R2 pre-signed uploads, Google Maps Platform server-side proxy (Places, Details, Directions, Distance Matrix, Reverse Geocode), SMS/OTP gateway (Bhutan Telecom/TashiCell/Twilio/MSG91), Masked Calling (Twilio Proxy/SIP), Payment Gateways (RMA/BOBL/BNB/Razorpay/Stripe), SMTP/SES for `email-templates/*.html`.

---

## 4. The 12 Backend Domain Modules
1. `auth-identity` — SMS OTP challenges, EdDSA JWT (`15m`), rotating refresh tokens (`30d`), devices, consents.
2. `users-profile` — Consumer profile, S3 avatars, saved places, recent destinations, emergency contacts, locale.
3. `drivers-fleet` — Driver onboarding, KYC documents, vehicles, shifts, ratings, online/offline availability.
4. `geo-zones-maps` — `service_regions` PostGIS polygons, H3 cells, cross-border eligibility, cached Google Maps proxy.
5. `pricing-promotions` — Vehicle categories, dynamic zone/time tariffs, signed `fare_quote_token`, promo codes, Ride Pass, rewards.
6. `rides-dispatch` — Ride state machine (`10..20`), multi-wave dispatch, atomic `FOR UPDATE` accept, OTP start verify, destination change, cancel rules.
7. `realtime-telemetry` — Socket.IO rooms (`user:{id}`, `driver:{id}`, `ride:{id}`), GPS ingestion, ETA calculation, FCM fallback.
8. `parcel-logistics` — 8-tier parcel pricing, volumetric/weight/scope validation, pickup/delivery OTP, POD photos, claims.
9. `payments-wallet` — Double-entry ledger (`wallets` + `wallet_transactions`), gateway intents & HMAC webhooks, cash settlement, driver payouts, invoices.
10. `communications` — Persistent in-ride chat, masked calling relay, `email-templates/*.html` renderer, notification inbox.
11. `support-safety` — Localized support reasons (`1..8`), tickets, SOS panic escalation, live share links.
12. `admin-governance` — 6-role RBAC, `app_configs` (`social_media` policy URLs, min versions), `audit_logs`.

---

## 5. Canonical Shared Enums & Wire Codes (`VERIFIED` + `PROPOSED`)
- **Ride Status Codes (`RIDE_STATUS_CODES`)**:
  `DEFAULT = -1`, `CANCELED_BY_USER = 10`, `CANCELED_BY_DRIVER = 11`, `REQUESTED = 12`, `ACCEPTED = 14`, `DRIVER_ARRIVED = 15`, `ONGOING = 16`, `COMPLETED = 18`, `NO_DRIVER_AVAILABLE = 20`.
- **Ride Categories (`RIDE_TYPE`)**:
  `DAILY = 10`, `RENTAL = 11`, `OUTSTATION = 12`, `POOL = 20` (+ `parcel` service line, future `tempo` charter & `corporate` B2B).
- **Support Reason Taxonomy (`AppConstants.ts`)**:
  `1` User Cancel, `2` Driver Cancel, `3` User Support, `4` Driver Support, `5` User Review, `6` Driver Review, `7` User Ticket, `8` Driver Ticket.
- **Locales (`locales/`)**: `en`, `hi` (305 keys complete), `dz`, `ne`, `bn`, `te` (currently 119 keys — **186 missing**).

---

## 6. Authentication, Sessions & Legal Consent Flows
- **Flow**: `POST /auth/otp/send` (3/10m limit per phone & IP, hashed 6-digit OTP in `otp_challenges`, 5m TTL) -> `POST /auth/otp/verify` (constant-time hash check, max 5 tries; returns EdDSA access JWT + opaque refresh token or `temp_onboarding_token` if new user) -> `POST /auth/register` (creates `users` + mandatory `user_consents` records).
- **Token Rotation**: `POST /auth/token/refresh` rotates refresh token hash in `user_sessions`; detecting reuse revokes the entire session family.

---

## 7. Complete Data Model (**36** PostgreSQL + PostGIS Tables)
- **Identity & User (`8`)**: `users`, `user_devices`, `user_sessions`, `otp_challenges`, `user_consents`, `saved_places`, `recent_destinations`, `emergency_contacts`.
- **Fleet (`4`)**: `drivers`, `driver_documents`, `vehicles`, `vehicle_categories`.
- **Geo & Pricing (`5`)**: `service_regions`, `pricing_rules`, `promo_codes`, `promo_redemptions`, `ride_passes`.
- **Rides & Telemetry (`5`)**: `rides`, `ride_dispatch_offers`, `ride_state_events`, `driver_location_history` (monthly partitioned), `ride_reviews`.
- **Parcel (`2`)**: `parcel_orders`, `parcel_claims`.
- **Financials (`4`)**: `wallets`, `wallet_transactions` (append-only ledger), `payments`, `driver_payouts`.
- **Comms, Safety & Admin (`8`)**: `chat_messages`, `notifications`, `support_reasons`, `support_tickets`, `sos_incidents`, `app_configs`, `admin_users`, `audit_logs`.

*(Full column types, `GIST`/unique/partial indexes, PII retention rules, and Mermaid ERD live in [Report 04](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/docs/backend-analysis/04_DATABASE_SCHEMA_AND_ERD.md).)*

---

## 8. Ride Lifecycle State Machine & Dispatch Replacement Rules
- **Replaces `LocalSimulationService`**: Eliminates the **15-second hardcoded match deadline** and **10-second auto-completion timer**.
- **Transitions**:
  - `12 (REQUESTED) -> 14 (ACCEPTED)`: Driver taps Accept; Redis mutex + `SELECT ... FROM rides WHERE id = $1 FOR UPDATE` guarantees single winner; server assigns random 4-digit `start_otp_hash`.
  - `14 -> 15 (DRIVER_ARRIVED)`: Driver triggers arrived inside pickup geofence (`<= 150m`).
  - `15 -> 16 (ONGOING)`: Driver submits rider's 4-digit OTP via `/driver/rides/:id/verify-otp` (max 5 tries).
  - `16 -> 18 (COMPLETED)`: Driver ends trip; backend computes actual distance/duration fare, updates wallet/payment & `driver_cut_minor`, emits `completeRide` + `rideStatus`, queues invoice email.
  - Pre-start cancellations: `12|14|15 -> 10 (CANCELED_BY_USER)` or `14|15 -> 11 (CANCELED_BY_DRIVER)`; timeout exhaustion -> `20 (NO_DRIVER_AVAILABLE)`.
- Every transition inserts an immutable row in `ride_state_events` with monotonic `sequence_number`.

---

## 9. Vehicle Categories, Pricing & Promotions
- **Fare Quotes (`POST /rides/quotes`)**: Reads active `service_regions`, `pricing_rules`, H3 demand/supply ratio, and Google Directions road distance/duration to mint a 5-minute HMAC-signed `fare_quote_token`.
- **Promos & Ride Pass**: Replaces hardcoded `"LASO"` string match with `promo_codes` + `FOR UPDATE` redemption counters (`promo_redemptions`).
- **Category Status Gaps**: `Daily` (`10`) & `Parcel` are simulation-complete; `Pool` (`20`), `Rental` (`11`), and `Outstation` (`12`) need dedicated server fare/matching logic; `SUV`, `Prime Sedan`, `Prime SUV`, `Tempo Traveller`, and `Corporate` lack pricing configs in simulation and must be seeded in `vehicle_categories` / `pricing_rules` per launch roadmap.

---

## 10. Parcel & Logistics Specification
- Preserves exact **8 vehicle tiers** (`bike`, `auto`, `mini_car`, `sedan`, `suv`, `cargo_van`, `mini_truck`, `truck`) and weight/volume caps from [parcelVehicleConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/parcelVehicleConfig.ts).
- Exact base formula (`BTN` minor units): `4500 + vehicleFixedMinor + km*perKmMinor + kg*500 + max(0, qty-1)*1000 + (volumeCm3/1000)*50 + scopeSurchargeMinor` (`local: 0`, `intercity: km*100`, `long_distance_domestic: km*200`, `international: 10000 + km*1200`).
- Adds mandatory server pickup/delivery OTPs, S3 POD photo keys, and audited `parcel_claims`.

---

## 11. Maps Proxy, Geo Zones & Localization
- Replace `expo-location`-only geocoding + Haversine `* 1.35` straight-line routes with cached backend proxies (`/geo/places/autocomplete`, `/geo/places/details`, `/geo/geocode/reverse`, `/geo/routes/estimate`) calling Google Maps Platform + seeded Bhutan POIs.
- Enforce pickup/dropoff containment inside active PostGIS `service_regions` polygons (cross-border checks for `international` parcels/outstation).
- Complete missing **186** i18n keys across `dz`, `ne`, `bn`, and `te` JSON bundles.

---

## 12. Double-Entry Wallet, Payments & Commission Ledger
- Ride confirmation with `payment_method = 'wallet'` moves funds from `available_balance_minor` to `held_balance_minor` atomically (`CHECK >= 0`).
- Completion captures fare into platform & driver accounts (`platform_fee_minor` + `driver_cut_minor`), records immutable `wallet_transactions`, and settles cash commissions.
- Payment gateways (`rma`, `bobl`, `bnb`, `razorpay`, `stripe`) settle asynchronously solely via HMAC/RSA-verified `POST /payments/webhooks/:gateway` with idempotency keys.

---

## 13. Real-Time Socket.IO & Push Fallback Contract
- Socket handshake validates JWT (`auth.token`); server joins `user:{id}` or `driver:{id}`. Client **never** trusts self-assigned room names.
- Core events preserved cleanly for client `EventProcessor`: `rideStatus`, `RideOtp`, `cancelRide`, `completeRide`, `driver_location`, `sendChatMessage`, `receiveChatMessage`, plus `getLiveRide`, `parcel:status`, and `sos:acknowledged`.
- Absence of active socket triggers FCM/APNs data payload delivery to wake consumer/driver apps.

---

## 14. Communications, Chat & Masked Calling
- Persist all in-ride chat messages in `chat_messages` (`UNIQUE(ride_id, client_msg_id)` deduplication) and enforce active-ride authorization.
- Render transactional emails (`otp-verification.html`, `welcome-greeting.html`, `ride-invoice.html`, `coupon-offer.html`) via BullMQ worker.
- Implement voice call relay (Twilio Proxy / SIP virtual numbers) so `DriverProfile` and `message-screen` never expose raw personal mobile numbers.

---

## 15. Support, Safety & SOS Workflows
- Serve localized `support_reasons` for types `1..8` from DB; store tickets with ride/parcel references and S3 screenshot attachments.
- `POST /rides/:rideId/sos` logs `sos_incidents`, triggers SMS/push alerts to `emergency_contacts`, opens a real-time Ops Admin alert, and issues a short-lived `share_token` URL for live trip monitoring.

---

## 16. Complete Platform API Surface Summary (**98** REST Endpoints)
- **Consumer & Shared Platform (`59` endpoints — Report 05)**: Auth (`7`), Users/Places/Contacts (`14`), Geo/Maps/Config (`7`), Catalog/Quotes/Promos/RidePass (`6`), Rides (`9`), Parcels (`6`), Wallet/Payments/Chat/Notifications/Support (`10`).
- **Driver App (`20` endpoints — Report 09 `#60..#79`)**: Auth (`2`), Onboarding/KYC/Vehicles (`4`), Profile/Status (`2`), Ride Accept/Reject/Arrive/OTP/Complete/Cancel/Review (`8`), Parcel POD (`1`), Earnings/Wallet/Payouts (`3`).
- **Admin Portal (`19` endpoints — Report 09 `#80..#98`)**: Auth MFA (`1`), Metrics (`1`), Users (`2`), Drivers/KYC (`2`), Rides/Intervention (`2`), Parcel Claims (`2`), Regions/Pricing/Promos (`3`), Wallet/Payouts (`2`), SOS (`2`), Configs/Audit (`2`).
- **Legacy `apiConfig.ts` (`24` routes)**: Explicitly mapped for deprecation/replacement in Report 05 Section 1.

---

## 17. Security Audit & Mandatory Production Hardening (`SEC-01`..`SEC-08`)
1. Eliminate `LocalAuthenticationProvider` any-OTP acceptance (`SEC-01`) and `demoMode` stack bypass (`SEC-02`).
2. Eliminate client-authoritative wallet/fares/promos/ride timers (`SEC-03`).
3. Rotate & restrict `EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY` in GCP (`com.laso.consumer` + release SHA-1) and move Places/Directions server-side (`SEC-04`).
4. Move JWT/refresh tokens to `expo-secure-store`, encrypt MMKV, and set `android:allowBackup="false"` (`SEC-05`).
5. Strip JWT/OTP logging and dev debug components from prod bundles (`SEC-06`), enforce release keystore + R8 (`SEC-07`), and publish Terms/Privacy URLs + masked calling (`SEC-08`).

---

## 18. Consumer Frontend Integration & Code Fix Checklist (For Mobile Sprint)
1. Toggle `LASO_SIMULATION_MODE` via env (`false` in staging/prod) and mount `SocketInitializer` + `InternetConnectionWrapper` in `App.tsx`.
2. Wire broken UI controls: `RideSearchScreen` Rider sheet (`Skip`/`Continue` `L1465-1484`), `SelectContactScreen` row press (`L43-47`), `RideScreen` `onDestinationChange` callback (`L280-283`), `message-screen` socket/REST chat send, and `AcceptTermsScreen` HTTPS links.
3. Fix `RequestRideScreen:1201` category name (`11 -> Rental`, `12 -> Outstation`), standardize hardcoded `₹` symbols to `LocalizationContext.formatCurrency(amount, region.currency_code)`, purge `laso.simulation.v1` on upgrade, and translate 186 missing i18n keys.

---

## 19. Phased Roadmap & Automated Verification Gates (`7` Phases, ~15 Weeks)
- **P1 (W1–2)**: Infra, DB migrations, SMS OTP, JWT/Refresh + Consent (`unit + integration tests`).
- **P2 (W3–4)**: Profile, PostGIS regions, Google Maps proxy, Quote engine.
- **P3 (W5–7)**: Ride state machine, Multi-wave dispatch, Concurrency accept lock, Socket.IO + FCM.
- **P4 (W8–9)**: Parcel 8-tier engine, POD photos, Claims.
- **P5 (W10–11)**: Double-entry wallet, Gateway webhooks, Emails, Persistent chat.
- **P6 (W12–13)**: Driver KYC/earnings/payouts, SOS, Admin RBAC & Audit.
- **P7 (W14–15)**: Consumer integration, k6 load testing (`>= 1,000 GPS pings/s`), pentest, pilot launch.

---

## 20. Acceptance Criteria & Unresolved Business Decisions
- **Backend Definition of Done**: Zero client-trusted financial/state inputs; 100% atomic ride acceptance under concurrent drivers; zero negative wallet drift under concurrent debits; signed webhook verification; Sentry + OpenTelemetry telemetry live; >= 85% automated unit/integration test pass rate.
- **Stakeholder Decisions Required Before Phase 5**: (1) Bhutan/India payment gateway merchant selection (`RMA`/`BOBL`/`BNB`/`Razorpay`), (2) SMS + masked voice carrier choice, (3) Launch currencies (`BTN` vs `BTN+INR`) & tax/commission rates, (4) Outstation/Rental/Pool/Tempo/Corporate launch scope, (5) Regulatory KYC document checklist per vehicle tier.
