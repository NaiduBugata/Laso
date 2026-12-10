# 08 — Backend Implementation Roadmap & Delivery Plan

> **Goal**: Sequence the engineering build cleanly across **7 phases** from foundational schema & auth through Dispatch, Parcel Logistics, Payments, Driver/Admin APIs, and Production Cutover. Duration estimates assume 2–3 full-stack/backend engineers (`INFERRED`).

---

## 1. Phase Overview & Dependency Graph

```mermaid
flowchart LR
    P1["Phase 1: Core Infra, DB & Auth"] --> P2["Phase 2: Users, Geo Zones & Pricing"]
    P2 --> P3["Phase 3: Ride State Machine, Dispatch & Real-Time WS"]
    P3 --> P4["Phase 4: Parcel & Logistics Engine"]
    P2 --> P5["Phase 5: Double-Entry Wallet, Gateways & Promos"]
    P3 --> P5
    P3 --> P6["Phase 6: Driver APIs, Admin RBAC, Chat & SOS"]
    P4 --> P6
    P5 --> P6
    P6 --> P7["Phase 7: Consumer Cutover, Load Testing & Go-Live"]
```

---

## 2. Detailed 7-Phase Execution Plan

### Phase 1 — Infrastructure, Schema Foundation & Identity (`Weeks 1–2`)
- **Modules**: Repository bootstrap (NestJS + TypeScript + Fastify + Swagger), PostgreSQL 16 + PostGIS + Redis 7 Docker/cloud setup, S3/R2 bucket, `auth-identity`, `admin-governance` bootstrap.
- **Deliverables**:
  - Database migrations for core tables (`users`, `user_devices`, `user_sessions`, `otp_challenges`, `user_consents`, `app_configs`, `admin_users`, `audit_logs`).
  - SMS OTP service adapter (with sandbox test driver + real gateway), EdDSA JWT + rotating refresh tokens, rate-limiting middleware.
  - `GET /api/v1/config/bootstrap` & `POST /api/v1/auth/*` endpoints.
- **Exit Criteria**: Replay/reuse of refresh token revokes session family; OTP lockout verified at 5 failures; OpenAPI spec builds cleanly.

### Phase 2 — User Profiles, Geo Zones, Maps Proxy & Fare Engine (`Weeks 3–4`)
- **Modules**: `users-profile`, `geo-zones-maps`, `pricing-promotions`.
- **Deliverables**:
  - Migrations for `saved_places`, `recent_destinations`, `emergency_contacts`, `service_regions`, `vehicle_categories`, `pricing_rules`, `promo_codes`, `promo_redemptions`, `ride_passes`.
  - Seed initial Bhutan & regional polygons (`Thimphu`, `Paro`, `Phuentsholing`, plus test zone) with `BTN` currency & 8 vehicle categories.
  - Server-side Google Maps proxy (Places Autocomplete, Place Details, Directions, Reverse Geocoding) with Redis caching.
  - Signed fare quote generator (`POST /api/v1/rides/quotes`) & promo validator.
- **Exit Criteria**: PostGIS polygon lookup returns correct `currency_code` and serviceable flag in < 20ms; Maps API key completely off client for Directions/Places.

### Phase 3 — Ride Lifecycle, Atomic Dispatch & Real-Time Socket.IO (`Weeks 5–7`)
- **Modules**: `rides-dispatch`, `realtime-telemetry` (+ FCM/APNs worker).
- **Deliverables**:
  - Migrations for `drivers`, `vehicles`, `rides`, `ride_dispatch_offers`, `ride_state_events`, `driver_location_history`, `ride_reviews`.
  - Socket.IO gateway with Redis Adapter, JWT auth handshake, `user:{id}` / `driver:{id}` / `ride:{id}` rooms, and FCM fallback when socket disconnected.
  - Multi-wave BullMQ dispatch engine + atomic `FOR UPDATE` accept lock + 4-digit OTP start verification + dynamic destination-change re-pricing + grace-period cancel rules.
- **Exit Criteria**: Concurrency test with 20 simultaneous driver accept requests grants ride to exactly 1 driver; end-to-end ride (`12 -> 14 -> 15 -> 16 -> 18`) verified via Socket.IO + REST recovery.

### Phase 4 — Parcel & Logistics Engine (`Weeks 8–9`)
- **Modules**: `parcel-logistics`.
- **Deliverables**:
  - Migrations for `parcel_orders`, `parcel_claims`.
  - Exact 8-tier parcel pricing calculator (`parcelVehicleConfig.ts` parity in minor units), international/cross-border eligibility flags, pickup/delivery OTPs, S3 POD photo upload URLs, and damage/loss claim APIs.
- **Exit Criteria**: Weight/dimension validation rejects oversized parcels for selected vehicle; cross-border surcharge matches documented rules.

### Phase 5 — Double-Entry Wallet, Payment Gateways & Communications (`Weeks 10–11`)
- **Modules**: `payments-wallet`, `communications` (email templates, chat, masked calling).
- **Deliverables**:
  - Migrations for `wallets`, `wallet_transactions`, `payments`, `driver_payouts`, `chat_messages`, `notifications`.
  - Idempotent wallet holds on ride confirm, capture/refund on completion/cancel, driver commission splits (`platform_fee_minor`, `driver_cut_minor`).
  - Gateway integration + signed HMAC webhook receivers + HTML email worker rendering `email-templates/*.html` + persistent Socket.IO chat.
- **Exit Criteria**: Zero negative balance under concurrent debit stress tests; duplicate payment webhook is cleanly idempotent (`200 OK`, single credit).

### Phase 6 — Driver Operations, Support, Safety & Admin Portal APIs (`Weeks 12–13`)
- **Modules**: Driver & Admin endpoints inside `drivers-fleet`, `support-safety`, `admin-governance`.
- **Deliverables**:
  - Migrations for `driver_documents`, `support_reasons` (types `1..8`), `support_tickets`, `sos_incidents`.
  - Driver KYC document S3 upload & admin review endpoints, driver earnings/payout batch endpoints, live SOS trigger + share token endpoint.
- **Exit Criteria**: All 97 REST endpoints covered by integration tests; RBAC blocks non-finance admins from payout execution.

### Phase 7 — Consumer App Integration, Security Hardening & Go-Live (`Weeks 14–15`)
- **Scope**: Update `laso-consumer` (`LASO_SIMULATION_MODE=false`, fix Report 06 P0/P1 UI bugs, SecureStore tokens, complete `dz/ne/bn/te` locales, Sentry integration).
- **Verification**: Load test (k6: 1,000 GPS pings/sec + 200 bookings/min), penetration test (OTP brute force, IDOR, webhook replay), staged rollout with pilot drivers in Thimphu/Paro.

---

## 3. External & Business Blockers Requiring Early Stakeholder Decisions (`BLOCKED` until decided)
1. **Primary Payment Gateway Selection**: Exact Bhutan (`RMA Payment Gateway`, `BOBL mBoB`, `BNB`, `DK Bank`) and/or India (`Razorpay`/`Stripe`) merchant credentials.
2. **SMS & Masked Calling Provider**: Bhutan Telecom / TashiCell local DLT/SMS sender registration vs Twilio/MSG91 international delivery rates.
3. **Production Pricing & Tax Schedules**: Confirm launch currency (`BTN` vs multi-currency `BTN`+`INR`), GST/TDS/tax percentages, free wait times, and driver commission %.
4. **Rental, Outstation & Corporate Rules**: Confirm hourly package slabs, intercity driver allowance rules, and whether `Pool`/`Tempo`/`Corporate` are Day-1 or Phase-2 post-launch.
5. **KYC Legal Requirements**: Exact Bhutan RSTA / national ID / commercial taxi permit documents required per vehicle class (`Bike`, `Auto`, `Taxi/Sedan`, `Cargo/Truck`).
