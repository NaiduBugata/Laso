# LaSO MongoDB Collections & Indexing Reference

Database Engine: **MongoDB (Replica Set required for ACID multi-document transactions)**  
Default Database: `laso_dev` (configured via `MONGODB_DB_NAME`)  
Coordinate Standard: **GeoJSON `Point` / `Polygon` / `MultiPolygon` (`[longitude, latitude]`)** with `2dsphere` indexes.  
Monetary Standard: **Integer minor units** (`BTN` / `INR` * 100) — never floating-point.

## Complete Collection Inventory (**69** Synchronized Collections in `laso_dev`)

| Domain | Collections | Key Indexes & Strategies |
| :--- | :--- | :--- |
| **Auth & Users** | `users`, `user_devices`, `user_sessions`, `otp_challenges`, `user_consents`, `saved_places`, `recent_destinations`, `emergency_contacts` | Unique E.164 `phoneE164`, partial unique active `email`, TTL on `user_sessions` & `otp_challenges`, `2dsphere` on `saved_places` & `recent_destinations`, max 5 `emergency_contacts` enforced in app logic |
| **Fleet, Subscriptions & Geo** | `countries`, `geo_subdivisions`, `service_regions`, `vehicle_categories`, `vehicle_groups`, `vehicle_models`, `service_categories`, `drivers`, `driver_documents`, `vehicles`, `driver_locations`, `driver_location_history`, `subscription_plans`, `driver_subscriptions`, `outstation_ads` | `2dsphere` on `service_regions.boundary` (GeoJSON Polygon), `drivers.currentLocation`, `driver_locations.location` (1h TTL), `driver_location_history` (90d TTL); `drivers.dailyKycStatus` & `outstationKycStatus` scoped KYC gates; `geo_subdivisions` hierarchy |
| **Pricing & Promos** | `pricing_rules`, `fare_quotes`, `promo_codes`, `promo_redemptions`, `ride_pass_plans`, `ride_passes`, `referral_records`, `reward_transactions` | Versioned pricing rules, 5m TTL `fare_quotes` (extended 1h cleanup TTL + app-level expiry enforcement), unique `(promoCodeId, rideId)` partial index |
| **Rides, Outstation & Dispatch** | `rides`, `ride_dispatch_offers`, `ride_state_events`, `ride_reviews`, `outstation_requests`, `outstation_bids`, `test_generation_runs` | Unique `(userId, idempotencyKey)`, compound `(driverId, statusCode)`, unique `(rideId, sequenceNumber)` append-only event stream, `2dsphere` on pickup/destination, `isTestSynthetic`/`testRunId` isolation, atomic Outstation bid acceptance |
| **Parcel Logistics** | `parcel_orders`, `parcel_dispatch_offers`, `parcel_state_events`, `parcel_claims` | Unique `trackingCode`, unique `(userId, idempotencyKey)`, unique `(parcelId, sequenceNumber)`, `2dsphere` on pickup/destination |
| **Financial Ledger** | `wallets`, `ledger_accounts`, `ledger_journals`, `wallet_transactions`, `payments`, `refunds`, `driver_payouts`, `webhook_events` | Double-entry balanced `ledger_journals` (`debits === credits`), atomic `wallets` `$inc` with `availableBalanceMinor >= 0` precondition, unique `(gateway, eventId)` webhook deduplication |
| **Comms, Support, Safety & Admin** | `chat_messages`, `notifications`, `notification_preferences`, `support_reasons`, `support_tickets`, `support_messages`, `required_actions`, `required_action_completions`, `sos_incidents`, `trip_share_tokens`, `admin_users`, `app_configs`, `site_contents`, `email_templates`, `operational_logs`, `audit_logs`, `idempotency_keys`, `outbox_events`, `schema_migrations` | Unique `(rideId, clientMsgId)`, TTL on `trip_share_tokens` & `idempotency_keys`, `2dsphere` on `sos_incidents`, transactional `outbox_events`, sanitized `email_templates`, versioned `site_contents`, `operational_logs` |
