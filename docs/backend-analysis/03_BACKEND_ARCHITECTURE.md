# 03 — Proposed Production Backend Architecture

> **Classification**: Everything in this document is `PROPOSED` backend design directly motivated by the `VERIFIED` requirements, legacy Socket.IO/HTTP interfaces, and architectural gaps documented in Reports 01 & 02.

---

## 1. Architectural Recommendation: Unified Modular Monolith (Over Distributed Microservices Initially)

### 1.1 Why Consolidate Legacy Laravel + Node.js into One Modular Monolith
The inspected consumer codebase still carries split endpoints (`server: 0` Node.js vs `server: 1` Laravel in [apiConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiConfig.ts#L1-L28)), creating cross-database synchronization lag, inconsistent ID conventions (`_id` vs numeric IDs), and duplicated auth middleware.

For LaSO's current product stage (Bhutan & regional South Asia launch, Consumer + upcoming Driver + Admin portals), a **TypeScript Modular Monolith (Node.js 22 LTS + NestJS)** backed by **PostgreSQL 16 + PostGIS** and **Redis 7** provides:
1. **ACID Transactional Integrity**: Atomic row-level locking (`SELECT ... FOR UPDATE`) for driver ride acceptance, OTP verification, promo redemption, and double-entry wallet debits without distributed 2PC overhead.
2. **Unified Real-Time + REST Types**: Shares exact TypeScript DTOs, GeoJSON validators, and `RIDE_STATUS_CODES` across REST controllers, Socket.IO gateways, and BullMQ workers.
3. **Clear Extraction Boundaries**: All **12 domain modules** communicate through internal domain service interfaces and an internal event bus (BullMQ/Redis streams), allowing `realtime-telemetry` or `rides-dispatch` to be split into independent services later if city/fleet scale exceeds single-cluster throughput.

### 1.2 Architecture Comparison Matrix
| Criterion | Modular Monolith (Recommended) | Early Microservices (10+ Services) | Hybrid Legacy Split (Laravel + Node) |
| :--- | :--- | :--- | :--- |
| **Dispatch + Wallet Consistency** | Single ACID Postgres DB | Distributed sagas / eventual consistency | Cross-DB race conditions |
| **Operational Overhead** | 1 API deploy + 1 Worker + 1 WS cluster | Service mesh, tracing, 10 CI/CD pipelines | Two ecosystems (PHP + JS), split auth |
| **Latency (Ride Dispatch)** | Sub-15ms in-process + Redis GEO | Network hops across Auth/Pricing/Dispatch | HTTP roundtrips between Laravel & Node |
| **Future Scalability** | Horizontal stateless pods + Redis Adapter | High, unnecessary before >50k concurrent rides | Hard to maintain |

---

## 2. Recommended Technology Stack (`PROPOSED`)

| Layer | Technology Choice | Rationale & Codebase Alignment |
| :--- | :--- | :--- |
| **Runtime & API Framework** | Node.js 22 LTS + NestJS (Fastify adapter) + TypeScript 5 | Native compatibility with existing `socket.io-client` `^4.8.0` and H3 geospatial (`h3-js`) already in `package.json` |
| **Primary Relational + GIS DB** | PostgreSQL 16 + PostGIS 3.4 | Native `GEOGRAPHY(Point/Polygon, 4326)` spatial indexing, JSONB metadata, ACID wallet ledger |
| **In-Memory Cache, GEO & Locks** | Redis 7 (Cluster / Sentinel) | `GEOADD`/`GEOSEARCH` live driver tracking, OTP TTLs, rate limiting, `SET NX` idempotency, Socket.IO Redis Adapter |
| **Async Job Queue & Cron** | BullMQ (backed by Redis) | Dispatch wave timeouts, auto-expiry (`NO_DRIVER_AVAILABLE`), push notifications, PDF/HTML invoice emails (`email-templates/`), payout batches |
| **Real-Time Transport** | Socket.IO 4.x (`@socket.io/redis-adapter`) | Direct compatibility with [SocketService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/socket/SocketService.ts) & [EventProcessor.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/EventProcessor.ts) |
| **Object Storage** | AWS S3 / Cloudflare R2 (S3-compatible) | Pre-signed URLs for avatars, KYC docs, vehicle inspections, Parcel POD photos, receipts |
| **Maps & Routing Gateway** | Google Maps Platform (server-side proxy) + H3 | Protects API keys; proxies Places Autocomplete, Place Details, Directions, Distance Matrix & Geocoding with Redis cache |
| **Push & Messaging** | Firebase Cloud Messaging (FCM v1) + APNs + SMS Gateway (Twilio / Bhutan Telecom / TashiCell) + SMTP/SES | Powers OTP SMS, `email-templates/*.html`, background ride status fallback when WS is disconnected |
| **Validation & Docs** | Zod / `class-validator` + `@nestjs/swagger` (OpenAPI 3.1) | Strict E.164 (`libphonenumber-js`), coordinate order enforcement, auto-generated SDK docs |

---

## 3. High-Level System Architecture & Data Flow

```mermaid
flowchart LR
    Consumer["LaSO Consumer App (RN / Expo)"]
    Driver["Future LaSO Driver App"]
    Admin["Admin Web Portal"]

    Edge["Cloudflare / WAF + TLS Termination + Rate Limit"]
    API["API Pods (NestJS REST /api/v1)"]
    WS["Realtime Pods (Socket.IO + Redis Adapter)"]
    Workers["BullMQ Async Workers (Dispatch / Billing / Notify)"]

    PG[("PostgreSQL 16 + PostGIS")]
    Redis[("Redis 7 (GEO / OTP / Locks / Streams)")]
    S3[("S3 Object Storage")]
    Ext["External APIs (Google Maps, SMS, FCM, Payment Gateways)"]

    Consumer --> Edge
    Driver --> Edge
    Admin --> Edge

    Edge -->|"HTTPS REST"| API
    Edge -->|"WSS Socket.IO"| WS

    API --> PG
    API --> Redis
    API --> S3
    API --> Ext

    WS --> Redis
    WS --> PG
    WS -.->|"Queue Jobs"| Workers
    API -.->|"Queue Jobs"| Workers

    Workers --> PG
    Workers --> Redis
    Workers --> Ext
```

---

## 4. The 12 Core Backend Domain Modules (`PROPOSED`)

1. **`auth-identity`**: Phone OTP generation/hashing/throttling, JWT (RS256/EdDSA short-lived access + rotating refresh tokens), device fingerprint registry, session revocation, terms/privacy versioned consents.
2. **`users-profile`**: Consumer profiles, avatar S3 pre-signing, saved places (`Home`/`Work`/`Other`), recent destinations, emergency contacts, preferred locale (`en`, `dz`, `ne`, `hi`, `bn`, `te`), account deletion workflow.
3. **`drivers-fleet`**: Driver onboarding, KYC verification documents, vehicle registration & insurance expiry tracking, online/offline status, acceptance/cancellation rate scoring, shift state.
4. **`geo-zones-maps`**: Countries (`BT`, `IN`, `NP`, `BD`), PostGIS service region polygons, cross-border eligibility flags, H3 resolution-8 surge/demand grid, server-side Google Maps proxy (Places, Directions, Distance Matrix, Reverse Geocode) with Redis TTL cache.
5. **`pricing-promotions`**: Vehicle categories (`daily`, `pool`, `rental`, `outstation`, `parcel`, `tempo`, `corporate`), dynamic zone/currency tariffs (`BTN` / `INR`), fare locking (`fare_quote_token`), promo code rules/redemptions, Ride Pass subscriptions, rewards points.
6. **`rides-dispatch`**: Ride lifecycle state machine (`10..20`), idempotent booking, multi-wave dispatch matcher (PostGIS/Redis GEO + H3 + category filter + mutex lock), rider-driver 4-digit start OTP verification, dynamic destination change estimation/re-pricing, grace-period cancellation fees.
7. **`realtime-telemetry`**: Authenticated Socket.IO gateway (`user:{id}`, `driver:{id}`, `ride:{id}`), throttled GPS ingestion (every 3–5s while active/online), Redis GEO updates, H3 sampling, ETA refresh, FCM/APNs push fallback if socket absent.
8. **`parcel-logistics`**: 8-tier parcel quote & booking engine (`parcelVehicleConfig.ts` parity), volumetric/weight/cross-border surcharges, pickup/delivery OTP + mandatory POD photo evidence, parcel damage/loss claims workflow.
9. **`payments-wallet`**: Double-entry accounting ledger (`wallets` + immutable `wallet_transactions`), gateway payment intents & signed webhook handlers (RMA/BOBL/BNB/Razorpay/Stripe), cash reconciliation, automated refunds, driver earnings splits & payout batches, HTML/PDF invoices.
10. **`communications`**: Persistent per-ride chat history + Socket.IO relay (`sendChatMessage`/`receiveChatMessage`), masked phone calling relay (Twilio Proxy / SIP so raw phone numbers aren't leaked), transactional emails rendering `email-templates/*.html`, in-app notifications inbox.
11. **`support-safety`**: Dynamic support/cancel/review reason taxonomy (`support_reasons` types `1..8`), support ticket threads, SOS emergency trigger with real-time responder/admin escalation & live trip-share links.
12. **`admin-governance`**: Admin RBAC (`SUPER_ADMIN`, `OPS_DISPATCH`, `KYC_REVIEWER`, `FINANCE`, `SUPPORT`, `READ_ONLY`), feature flags & `social_media` policy URLs (`app_configs`), minimum forced app-version checks (`consumer/check-version` replacement), immutable `audit_logs`.

---

## 5. Real-Time Dispatch, Telemetry & Resilience Design

### 5.1 Dispatch Matching Pipeline
1. Rider calls `POST /api/v1/rides` with `Idempotency-Key` and `fare_quote_id`.
2. Backend verifies pickup/drop polygons in PostGIS (`geo-zones-maps`), locks quote price, places wallet authorization hold (if wallet payment), creates `rides` row in `REQUESTED` (`12`), and queues `dispatch.wave.start` job.
3. Dispatch worker queries Redis `GEOSEARCH` around pickup (`2km -> 5km -> 10km` expanding rings) cross-filtered by PostgreSQL `driver.online_status = 'ONLINE'`, `kyc_status = 'APPROVED'`, `active_ride_id IS NULL`, eligible vehicle category, and recent cooldown check.
4. Up to `N` (e.g. 3) candidate drivers receive an offer (`ride_dispatch_offers` row with 15s TTL) via Socket.IO `driver:ride_offer` + high-priority FCM push.
5. **First-Writer-Wins Locking**: When a driver taps Accept, `POST /api/v1/driver/rides/:id/accept` acquires a Redis short lock (`SET ride:lock:{id} {driverId} NX PX 5000`) and executes `UPDATE rides SET status = 14, driver_id = $1 WHERE id = $2 AND status IN (12, 13) RETURNING *` inside a DB transaction. Remaining offers are marked `SUPERSEDED` and canceled via socket.
6. If no driver accepts within total dispatch TTL (e.g., 90s), BullMQ timeout job transitions ride to `NO_DRIVER_AVAILABLE` (`20`), releases wallet hold, and notifies rider.

### 5.2 Real-Time Resilience & Push Fallback
- Every Socket.IO state transition is persisted to `ride_state_events` (append-only) and broadcasts with a monotonically increasing `sequence_number`.
- If `WS` detects the user room `user:{id}` has `0` active sockets (or ACK timeout > 3s), `realtime-telemetry` dispatches an FCM/APNs data notification so [NavigationListener.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/components/NavigationListener.tsx) and background OS tray stay synchronized.
- On client reconnect, consumer emits `ride:sync` or calls `GET /api/v1/rides/active` to reconcile missed events cleanly.

---

## 6. Deployment, Scaling & Environments (`PROPOSED`)
- **Environments**: `local` (Docker Compose: Postgres/PostGIS + Redis + MinIO), `staging` (isolated DB + sandbox SMS/payment gateways), `production` (Managed Postgres Multi-AZ + read replica for analytics/history, Managed Redis Cluster, containerized API/WS autoscaling pods behind Cloudflare WAF).
- **Performance Targets**: P95 REST read < 120ms, P95 ride create/accept < 250ms, Socket.IO driver-location fanout < 200ms, ingestion capacity >= 1,000 driver GPS pings/sec with Redis pipelining + sampled DB batch writes every 30s.
