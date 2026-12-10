# 04 — Proposed PostgreSQL + PostGIS Database Schema & ERD

> **Classification**: `PROPOSED` relational + spatial schema derived from `VERIFIED` client data models (`redux/slice/*`, `types/*`, `LocalSimulationService.ts`, `parcelVehicleConfig.ts`, `Ride_API_Documentation.md`).

---

## 1. Design Conventions & Global Rules
- **Engine**: PostgreSQL 16 with `pgcrypto` (or UUIDv7 extension), `postgis` 3.4, and `pg_trgm`.
- **Primary Keys**: `UUID` (`id`) generated application-side (UUIDv7 for time-ordered B-tree locality).
- **Spatial Coordinates**: Standard **SRID 4326 (`GEOGRAPHY(Point, 4326)`)** using GeoJSON **`[longitude, latitude]`** order everywhere in DB/API (resolving the current `[lat, lng]` vs `[lng, lat]` conflict in `LocalSimulationService.ts`).
- **Monetary Values**: Stored as `BIGINT` minor units (`fare_minor`, e.g., Chetrum/Paise = 1/100th of `BTN`/`INR`) + explicit ISO-4217 `currency_code CHAR(3)` (`'BTN'`, `'INR'`, etc.) to avoid floating-point rounding bugs (`data.json` float fares).
- **Timestamps**: `TIMESTAMPTZ` everywhere (`created_at`, `updated_at`, `deleted_at` for soft-deletes).

---

## 2. Entity Inventory (**36 Tables**)

### 2.1 Identity, Auth & User Profile (`8` Tables)
1. **`users`**:
   - Columns: `id` (PK), `phone_e164` (`VARCHAR(20) UNIQUE NOT NULL`), `country_code` (`CHAR(2)`), `calling_code` (`VARCHAR(6)`), `national_number` (`VARCHAR(15)`), `first_name` (`VARCHAR(80)`), `last_name` (`VARCHAR(80)`), `email` (`VARCHAR(255) UNIQUE NULL`), `avatar_url`, `preferred_locale` (`VARCHAR(10) DEFAULT 'en'`), `referral_code` (`VARCHAR(16) UNIQUE`), `referred_by_user_id` (FK -> `users.id`), `reward_points` (`INT DEFAULT 0`), `status` (`ENUM: active, suspended, deletion_pending, deleted`), `created_at`, `updated_at`, `deleted_at`.
   - Indexes: `UNIQUE(phone_e164) WHERE deleted_at IS NULL`, `UNIQUE(email) WHERE email IS NOT NULL AND deleted_at IS NULL`.
   - PII / Retention: High PII; anonymize on GDPR/deletion completion after statutory financial hold.
2. **`user_devices`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `device_uuid` (`VARCHAR(128)`), `platform` (`android|ios|web`), `os_version`, `app_version`, `fcm_token`, `apns_token`, `last_seen_at`, `is_active` (`BOOLEAN`).
   - Indexes: `UNIQUE(user_id, device_uuid)`, `INDEX(fcm_token)`.
3. **`user_sessions`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `device_id` (FK -> `user_devices.id`), `refresh_token_hash` (`CHAR(64) UNIQUE`), `ip_address` (`INET`), `expires_at`, `revoked_at`, `revoke_reason`, `created_at`.
   - Indexes: `INDEX(user_id, revoked_at)`, `INDEX(expires_at)`.
4. **`otp_challenges`**:
   - Columns: `id` (PK), `phone_e164`, `purpose` (`login|register|phone_change|delete_account`), `otp_hash` (`CHAR(64)`), `attempts` (`SMALLINT DEFAULT 0`), `max_attempts` (`SMALLINT DEFAULT 5`), `resend_count` (`SMALLINT DEFAULT 0`), `expires_at`, `consumed_at`, `ip_address` (`INET`), `created_at`.
   - Indexes: `INDEX(phone_e164, created_at DESC)`. Retention: Purge after 30 days.
5. **`user_consents`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `document_type` (`terms|privacy|data_safety|marketing`), `document_version` (`VARCHAR(32)`), `accepted` (`BOOLEAN`), `ip_address` (`INET`), `device_id` (FK -> `user_devices.id`), `accepted_at`.
   - Retention: Immutable append-only legal audit record (retain 7 years).
6. **`saved_places`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `label` (`home|work|custom`), `custom_name` (`VARCHAR(64)`), `address_text`, `location` (`GEOGRAPHY(Point, 4326)`), `place_id` (`VARCHAR(128)`), `created_at`, `updated_at`.
   - Indexes: `UNIQUE(user_id, label) WHERE label IN ('home', 'work')`, `GIST(location)`.
7. **`recent_destinations`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `name`, `address_text`, `location` (`GEOGRAPHY(Point, 4326)`), `place_id`, `search_count` (`INT DEFAULT 1`), `last_used_at`.
   - Indexes: `INDEX(user_id, last_used_at DESC)`.
8. **`emergency_contacts`**:
   - Columns: `id` (PK), `user_id` (FK -> `users.id`), `name` (`VARCHAR(100)`), `phone_e164` (`VARCHAR(20)`), `relationship` (`VARCHAR(50)`), `notify_on_sos` (`BOOLEAN DEFAULT true`), `created_at`.
   - Indexes: `UNIQUE(user_id, phone_e164)`.

### 2.2 Drivers, Vehicles & Fleet (`4` Tables)
9. **`drivers`**:
   - Columns: `id` (PK), `phone_e164` (`UNIQUE`), `first_name`, `last_name`, `email`, `avatar_url`, `languages` (`TEXT[]`), `kyc_status` (`pending|in_review|approved|rejected|suspended`), `online_status` (`offline|online|on_trip`), `current_location` (`GEOGRAPHY(Point, 4326)`), `current_heading` (`SMALLINT`), `location_updated_at`, `rating_avg` (`NUMERIC(3,2) DEFAULT 5.00`), `total_trips` (`INT DEFAULT 0`), `active_vehicle_id` (FK -> `vehicles.id`), `service_region_id` (FK -> `service_regions.id`), `created_at`, `updated_at`.
   - Indexes: `GIST(current_location)`, `INDEX(online_status, kyc_status, service_region_id)`.
10. **`driver_documents`**:
    - Columns: `id` (PK), `driver_id` (FK -> `drivers.id`), `doc_type` (`license|national_id|police_clearance|bank_passbook`), `document_number_enc` (`BYTEA`), `file_key` (S3 key), `expiry_date`, `verification_status` (`pending|approved|rejected`), `rejection_reason`, `reviewed_by_admin_id` (FK -> `admin_users.id`), `reviewed_at`, `created_at`.
11. **`vehicles`**:
    - Columns: `id` (PK), `driver_id` (FK -> `drivers.id`), `category_id` (FK -> `vehicle_categories.id`), `plate_number` (`VARCHAR(24) UNIQUE`), `make_model` (`VARCHAR(80)`), `color` (`VARCHAR(32)`), `year` (`SMALLINT`), `seat_capacity` (`SMALLINT`), `max_cargo_kg` (`INT`), `insurance_expiry`, `registration_expiry`, `inspection_status` (`pending|approved|expired`), `created_at`, `updated_at`.
12. **`vehicle_categories`**:
    - Columns: `id` (PK), `slug` (`VARCHAR(32) UNIQUE` e.g. `laso-bike`, `laso-auto`, `laso-mini`, `laso-sedan`, `laso-suv`, `cargo_van`, `mini_truck`, `truck`), `display_name`, `service_line` (`ride|parcel|both`), `supported_ride_types` (`SMALLINT[]` `[10,11,12,20]`), `passenger_capacity` (`SMALLINT`), `max_weight_kg` (`NUMERIC(8,2)`), `max_dimensions_cm` (`JSONB`), `icon_key`, `sort_order` (`SMALLINT`), `is_active` (`BOOLEAN DEFAULT true`).

### 2.3 Regions, Pricing & Promotions (`5` Tables)
13. **`service_regions`**:
    - Columns: `id` (PK), `name` (`VARCHAR(80)` e.g. `Thimphu`, `Paro`, `Phuentsholing`, `Jaipur`), `country_code` (`CHAR(2)`), `currency_code` (`CHAR(3)`), `timezone` (`VARCHAR(64)`), `boundary` (`GEOGRAPHY(MultiPolygon, 4326)`), `cross_border_allowed` (`BOOLEAN DEFAULT false`), `enabled_ride_types` (`SMALLINT[]`), `parcel_enabled` (`BOOLEAN DEFAULT true`), `is_active` (`BOOLEAN`), `created_at`, `updated_at`.
    - Indexes: `GIST(boundary)`.
14. **`pricing_rules`**:
    - Columns: `id` (PK), `service_region_id` (FK -> `service_regions.id`), `vehicle_category_id` (FK -> `vehicle_categories.id`), `ride_type` (`SMALLINT`: `10|11|12|20` or `0` for parcel), `currency_code` (`CHAR(3)`), `base_fare_minor` (`BIGINT`), `per_km_minor` (`BIGINT`), `per_min_minor` (`BIGINT`), `minimum_fare_minor` (`BIGINT`), `cancellation_fee_minor` (`BIGINT`), `free_cancel_seconds` (`INT DEFAULT 180`), `platform_fee_bps` (`INT` e.g. `1500` = 15%), `surge_multiplier_cap` (`NUMERIC(3,2) DEFAULT 2.50`), `parcel_formula_json` (`JSONB`), `effective_from`, `effective_to`, `is_active`.
    - Indexes: `INDEX(service_region_id, vehicle_category_id, ride_type, is_active)`.
15. **`promo_codes`**:
    - Columns: `id` (PK), `code` (`VARCHAR(32) UNIQUE`), `title`, `description`, `discount_type` (`flat|percentage`), `discount_value` (`BIGINT`), `max_discount_minor` (`BIGINT`), `min_fare_minor` (`BIGINT`), `currency_code` (`CHAR(3)`), `service_region_id` (FK nullable), `valid_from`, `valid_until`, `global_max_uses` (`INT`), `per_user_max_uses` (`INT DEFAULT 1`), `current_uses` (`INT DEFAULT 0`), `is_active`.
16. **`promo_redemptions`**:
    - Columns: `id` (PK), `promo_code_id` (FK -> `promo_codes.id`), `user_id` (FK -> `users.id`), `ride_id` (FK -> `rides.id` NULL), `parcel_order_id` (FK -> `parcel_orders.id` NULL), `discount_applied_minor` (`BIGINT`), `status` (`reserved|applied|released`), `created_at`.
    - Indexes: `UNIQUE(promo_code_id, ride_id)`, `INDEX(promo_code_id, user_id)`.
17. **`ride_passes`**:
    - Columns: `id` (PK), `user_id` (FK -> `users.id`), `plan_code` (`VARCHAR(32)`), `service_region_id` (FK -> `service_regions.id`), `discount_pct` (`SMALLINT`), `max_rides` (`INT`), `remaining_rides` (`INT`), `price_paid_minor` (`BIGINT`), `currency_code` (`CHAR(3)`), `payment_id` (FK -> `payments.id`), `starts_at`, `expires_at`, `status` (`active|expired|canceled`), `created_at`.

### 2.4 Core Rides, Dispatch & Telemetry (`5` Tables)
18. **`rides`**:
    - Columns: `id` (PK), `ride_number` (`VARCHAR(24) UNIQUE`), `user_id` (FK -> `users.id`), `driver_id` (FK -> `drivers.id` NULL), `vehicle_id` (FK -> `vehicles.id` NULL), `vehicle_category_id` (FK -> `vehicle_categories.id`), `service_region_id` (FK -> `service_regions.id`), `ride_type` (`SMALLINT`: `10|11|12|20`), `status_code` (`SMALLINT`: `10|11|12|14|15|16|18|20`), `pickup_location` (`GEOGRAPHY(Point, 4326)`), `pickup_address`, `destination_location` (`GEOGRAPHY(Point, 4326)`), `destination_address`, `encoded_polyline` (`TEXT`), `estimated_distance_m` (`INT`), `estimated_duration_s` (`INT`), `actual_distance_m` (`INT`), `actual_duration_s` (`INT`), `currency_code` (`CHAR(3)`), `quoted_fare_minor` (`BIGINT`), `discount_minor` (`BIGINT DEFAULT 0`), `final_fare_minor` (`BIGINT`), `platform_fee_minor` (`BIGINT`), `driver_cut_minor` (`BIGINT`), `payment_method` (`cash|wallet|card|upi`), `payment_status` (`pending|authorized|paid|failed|refunded`), `start_otp_hash` (`CHAR(64)`), `start_otp_attempts` (`SMALLINT DEFAULT 0`), `cancel_reason_code`, `canceled_by` (`user|driver|system`), `idempotency_key` (`VARCHAR(64) UNIQUE`), `requested_at`, `accepted_at`, `arrived_at`, `started_at`, `completed_at`, `canceled_at`.
    - Indexes: `INDEX(user_id, requested_at DESC)`, `INDEX(driver_id, status_code)`, `INDEX(status_code) WHERE status_code IN (12, 14, 15, 16)`.
19. **`ride_dispatch_offers`**:
    - Columns: `id` (PK), `ride_id` (FK -> `rides.id`), `driver_id` (FK -> `drivers.id`), `wave_number` (`SMALLINT`), `distance_to_pickup_m` (`INT`), `offer_status` (`sent|accepted|rejected|expired|superseded`), `expires_at`, `responded_at`, `created_at`.
    - Indexes: `UNIQUE(ride_id, driver_id, wave_number)`, `INDEX(driver_id, offer_status, expires_at)`.
20. **`ride_state_events`**:
    - Columns: `id` (PK), `ride_id` (FK -> `rides.id`), `from_status` (`SMALLINT`), `to_status` (`SMALLINT`), `actor_type` (`user|driver|system|admin`), `actor_id` (`UUID`), `location` (`GEOGRAPHY(Point, 4326)`), `metadata_json` (`JSONB`), `sequence_number` (`INT`), `created_at`.
    - Indexes: `UNIQUE(ride_id, sequence_number)`. Append-only audit log of every ride transition.
21. **`driver_location_history`**:
    - Columns: `id` (`BIGSERIAL`), `driver_id` (`UUID`), `ride_id` (`UUID NULL`), `location` (`GEOGRAPHY(Point, 4326)`), `heading` (`SMALLINT`), `speed_mps` (`REAL`), `h3_index` (`VARCHAR(16)`), `recorded_at` (`TIMESTAMPTZ`).
    - Partitioned monthly by `recorded_at`; retain 90 days (30 days hot, archive older).
22. **`ride_reviews`**:
    - Columns: `id` (PK), `ride_id` (FK -> `rides.id`), `reviewer_role` (`user|driver`), `reviewer_id` (`UUID`), `reviewee_id` (`UUID`), `rating` (`SMALLINT CHECK (rating BETWEEN 1 AND 5)`), `tags` (`TEXT[]`), `comment` (`TEXT`), `created_at`.
    - Indexes: `UNIQUE(ride_id, reviewer_role)`.

### 2.5 Parcel & Logistics (`2` Tables)
23. **`parcel_orders`**:
    - Columns: `id` (PK), `tracking_code` (`VARCHAR(24) UNIQUE`), `user_id` (FK -> `users.id`), `driver_id` (FK -> `drivers.id` NULL), `vehicle_category_id` (FK -> `vehicle_categories.id`), `service_region_id` (FK -> `service_regions.id`), `distance_scope` (`local|intercity|long_distance_domestic|international`), `status` (`created|searching|matched|picked_up|in_transit|delivered|canceled|failed`), `pickup_location` (`GEOGRAPHY(Point, 4326)`), `pickup_address`, `dropoff_location` (`GEOGRAPHY(Point, 4326)`), `dropoff_address`, `sender_name`, `sender_phone_e164`, `recipient_name`, `recipient_phone_e164`, `package_description`, `package_category`, `quantity` (`SMALLINT`), `total_weight_kg` (`NUMERIC(8,2)`), `dimensions_cm` (`JSONB`), `is_fragile` (`BOOLEAN`), `declared_value_minor` (`BIGINT`), `currency_code` (`CHAR(3)`), `fare_breakdown_json` (`JSONB`), `total_fare_minor` (`BIGINT`), `pickup_otp_hash`, `delivery_otp_hash`, `pod_photo_keys` (`TEXT[]`), `payment_method`, `payment_status`, `idempotency_key` (`UNIQUE`), `created_at`, `matched_at`, `picked_up_at`, `delivered_at`, `canceled_at`.
24. **`parcel_claims`**:
    - Columns: `id` (PK), `parcel_order_id` (FK -> `parcel_orders.id`), `user_id` (FK -> `users.id`), `claim_type` (`damage|loss|delay|overcharge`), `description`, `evidence_photo_keys` (`TEXT[]`), `claimed_amount_minor` (`BIGINT`), `approved_amount_minor` (`BIGINT`), `status` (`submitted|under_review|approved|rejected|paid`), `resolution_notes`, `reviewed_by_admin_id` (FK -> `admin_users.id`), `created_at`, `resolved_at`.

### 2.6 Payments, Double-Entry Wallet & Payouts (`4` Tables)
25. **`wallets`**:
    - Columns: `id` (PK), `owner_type` (`user|driver|platform`), `owner_id` (`UUID`), `currency_code` (`CHAR(3)`), `available_balance_minor` (`BIGINT NOT NULL DEFAULT 0 CHECK (available_balance_minor >= 0)`), `held_balance_minor` (`BIGINT NOT NULL DEFAULT 0 CHECK (held_balance_minor >= 0)`), `version` (`INT NOT NULL DEFAULT 0`), `updated_at`.
    - Indexes: `UNIQUE(owner_type, owner_id, currency_code)`.
26. **`wallet_transactions`**:
    - Columns: `id` (PK), `wallet_id` (FK -> `wallets.id`), `entry_type` (`credit|debit|hold|release`), `category` (`topup|ride_fare|ride_refund|cancel_fee|parcel_fare|driver_earning|payout|promo_bonus|referral_bonus|admin_adjustment`), `amount_minor` (`BIGINT CHECK (amount_minor > 0)`), `balance_after_minor` (`BIGINT`), `reference_type` (`ride|parcel|payment|payout|promo`), `reference_id` (`UUID`), `idempotency_key` (`VARCHAR(80) UNIQUE`), `description`, `created_at`.
    - Retention: Immutable append-only financial ledger (retain >= 7 years).
27. **`payments`**:
    - Columns: `id` (PK), `user_id` (FK -> `users.id`), `entity_type` (`ride|parcel|wallet_topup|ride_pass`), `entity_id` (`UUID`), `gateway` (`cash|wallet|rma|bobl|bnb|razorpay|stripe`), `gateway_order_id`, `gateway_payment_id` (`UNIQUE NULL`), `amount_minor` (`BIGINT`), `currency_code` (`CHAR(3)`), `status` (`initiated|authorized|captured|failed|refunded`), `webhook_payload_json` (`JSONB`), `idempotency_key` (`UNIQUE`), `created_at`, `updated_at`.
28. **`driver_payouts`**:
    - Columns: `id` (PK), `driver_id` (FK -> `drivers.id`), `wallet_id` (FK -> `wallets.id`), `amount_minor` (`BIGINT`), `currency_code` (`CHAR(3)`), `bank_account_last4`, `transfer_reference`, `status` (`queued|processing|completed|failed`), `processed_by_admin_id` (FK -> `admin_users.id`), `created_at`, `completed_at`.

### 2.7 Communications, Support, Safety & Admin (`8` Tables)
29. **`chat_messages`**:
    - Columns: `id` (PK), `ride_id` (FK -> `rides.id`), `sender_role` (`user|driver`), `sender_id` (`UUID`), `message_type` (`text|quick_reply|location`), `body` (`TEXT`), `client_msg_id` (`VARCHAR(64)`), `read_at`, `created_at`.
    - Indexes: `UNIQUE(ride_id, client_msg_id)`, `INDEX(ride_id, created_at ASC)`.
30. **`notifications`**:
    - Columns: `id` (PK), `recipient_role` (`user|driver`), `recipient_id` (`UUID`), `category` (`ride|parcel|promo|wallet|system|safety`), `title`, `body`, `data_json` (`JSONB`), `read_at`, `push_sent_at`, `created_at`.
    - Indexes: `INDEX(recipient_role, recipient_id, created_at DESC)`.
31. **`support_reasons`**:
    - Columns: `id` (PK), `reason_type` (`SMALLINT`: `1..8` matching `AppConstants.ts`), `code` (`VARCHAR(40)`), `labels_i18n` (`JSONB`), `requires_comment` (`BOOLEAN`), `sort_order` (`SMALLINT`), `is_active` (`BOOLEAN`).
32. **`support_tickets`**:
    - Columns: `id` (PK), `ticket_number` (`VARCHAR(24) UNIQUE`), `reporter_role` (`user|driver`), `reporter_id` (`UUID`), `ride_id` (FK NULL), `parcel_order_id` (FK NULL), `reason_id` (FK -> `support_reasons.id`), `category`, `subject`, `description`, `attachment_keys` (`TEXT[]`), `status` (`open|in_progress|waiting_user|resolved|closed`), `assigned_admin_id` (FK -> `admin_users.id`), `resolution_notes`, `created_at`, `updated_at`, `resolved_at`.
33. **`sos_incidents`**:
    - Columns: `id` (PK), `ride_id` (FK -> `rides.id`), `triggered_by_role` (`user|driver`), `triggered_by_id` (`UUID`), `location` (`GEOGRAPHY(Point, 4326)`), `share_token` (`VARCHAR(64) UNIQUE`), `contacts_notified` (`BOOLEAN`), `status` (`active|acknowledged|resolved|false_alarm`), `acknowledged_by_admin_id` (FK -> `admin_users.id`), `created_at`, `resolved_at`.
34. **`app_configs`**:
    - Columns: `id` (PK), `key` (`VARCHAR(64) UNIQUE`), `value_json` (`JSONB`: policy URLs, min Android/iOS versions, support contacts, maintenance banner), `updated_by_admin_id` (FK -> `admin_users.id`), `updated_at`.
35. **`admin_users`**:
    - Columns: `id` (PK), `email` (`UNIQUE`), `password_hash`, `mfa_secret_enc` (`BYTEA`), `full_name`, `role` (`super_admin|ops_dispatch|kyc_reviewer|finance|support|read_only`), `is_active`, `last_login_at`, `created_at`.
36. **`audit_logs`**:
    - Columns: `id` (`BIGSERIAL PK`), `actor_type` (`admin|system|user|driver`), `actor_id` (`UUID`), `action` (`VARCHAR(80)`), `resource_type` (`VARCHAR(64)`), `resource_id` (`UUID`), `diff_json` (`JSONB`), `ip_address` (`INET`), `created_at`.

---

## 3. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ user_devices : owns
    users ||--o{ user_sessions : authenticates
    users ||--o{ user_consents : accepts
    users ||--o{ saved_places : saves
    users ||--o{ recent_destinations : searches
    users ||--o{ emergency_contacts : designates
    users ||--o{ rides : books
    users ||--o{ parcel_orders : ships
    users ||--o{ ride_passes : subscribes
    users ||--o{ support_tickets : submits

    drivers ||--o{ driver_documents : uploads
    drivers ||--o{ vehicles : owns
    drivers ||--o{ rides : fulfills
    drivers ||--o{ parcel_orders : delivers
    drivers ||--o{ ride_dispatch_offers : receives
    drivers ||--o{ driver_payouts : withdraws

    service_regions ||--o{ pricing_rules : governs
    service_regions ||--o{ drivers : bases
    service_regions ||--o{ rides : scopes
    service_regions ||--o{ parcel_orders : scopes

    vehicle_categories ||--o{ vehicles : classifies
    vehicle_categories ||--o{ pricing_rules : prices
    vehicle_categories ||--o{ rides : selects
    vehicle_categories ||--o{ parcel_orders : selects

    rides ||--o{ ride_dispatch_offers : dispatches
    rides ||--o{ ride_state_events : logs
    rides ||--o{ chat_messages : contains
    rides ||--o{ ride_reviews : receives
    rides ||--o{ sos_incidents : triggers

    parcel_orders ||--o{ parcel_claims : disputes

    wallets ||--o{ wallet_transactions : records
    wallets ||--o{ driver_payouts : settles
    promo_codes ||--o{ promo_redemptions : tracks
    support_reasons ||--o{ support_tickets : categorizes
    admin_users ||--o{ audit_logs : emits
```

---

## 4. Transactional Concurrency & Data Integrity Strategy

1. **Atomic Driver Ride Accept**: Uses `BEGIN; SELECT * FROM rides WHERE id = $1 FOR UPDATE;` verifying `status_code IN (12)` before setting `driver_id` & `status_code = 14`, plus marking peer offers `superseded`.
2. **Wallet Double-Entry & Optimistic Concurrency**: Every wallet update locks `SELECT available_balance_minor, held_balance_minor FROM wallets WHERE id = $1 FOR UPDATE`, inserts an immutable `wallet_transactions` row, and enforces `CHECK (available_balance_minor >= 0)` at DB level. Duplicate network retries hit `UNIQUE(idempotency_key)`.
3. **Promo Redemption Cap Safety**: Promo usage acquires row lock on `promo_codes` (`FOR UPDATE`), checks `current_uses < global_max_uses` and per-user count, and inserts `promo_redemptions` atomically with ride creation.
