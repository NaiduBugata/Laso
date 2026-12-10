# 05 — API Endpoint & Real-Time Event Specification

> **Verification Legend**: Legacy endpoints in Section 1 are `VERIFIED` from [apiConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiConfig.ts#L1-L28) and [LocalSimulationService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalSimulationService.ts). The unified `/api/v1` specification in Section 2 and WebSocket catalog in Section 4 are `PROPOSED`.

---

## 1. Complete Inventory of Existing / Legacy Endpoints (`VERIFIED`)

`apiConfig.ts` defines **23** `ENDPOINTS` constants (plus `consumer/check-version` handled in `LocalSimulationService`, making **24** referenced legacy paths; `GET_ADDRESS_SUGGESTIONS` and `GEOCODE` share `"consumer/get-geocode"`, and `GET_PROFILE`/`UPDATE_PROFILE` share `"consumer/profile"`):

| Legacy Constant (`ENDPOINTS.*`) | Method & Path | Legacy Server | Current Runtime Handling |
| :--- | :--- | :--- | :--- |
| `SEND_OTP` | `POST consumer/send_otp` | Laravel (`server: 1`) | Bypassed in `OtpVerificationScreen`; throws if HTTPS URL unset |
| `LOGIN` | `POST consumer/login` | Laravel (`server: 1`) | Bypassed by `LocalAuthenticationProvider.verify` (`demoMode`) |
| `GET_PROFILE` | `GET consumer/profile` | Laravel (`server: 1`) | Intercepted -> `LocalSimulationService` |
| `UPDATE_PROFILE` | `POST/PUT consumer/profile` | Laravel (`server: 1`) | Intercepted -> `LocalSimulationService` |
| `GET_USER_RIDE_HISTORY` | `GET consumer/history` | Laravel (`server: 1`) | Intercepted -> `LocalSimulationService` |
| `GET_SUPPORT_REASONS` | `GET consumer/get-support-reasons/:type` | Laravel (`server: 1`) | Intercepted -> seeded static reasons (`1..8`) |
| `GET_VEHICLE_SEGMENTS` | `POST consumer/get-vehicle-segment` | Laravel (`server: 1`) | Intercepted -> 4 hardcoded vehicles + Haversine fare |
| `ACTIVE_REGIONS` | `GET consumer/active-region` | Laravel (`server: 1`) | Intercepted -> `LocalSimulationService` |
| `SUBMIT_REVIEW` | `POST consumer/review-ride` | Laravel (`server: 1`) | Intercepted -> `LocalSimulationService` |
| `CREATE_SUPPORT_REQUEST` | `POST consumer/create-support-request` | Laravel (`server: 1`) | Intercepted -> local ticket creation |
| `GET_PROMOCODE` | `GET consumer/get-promocode` | Laravel (`server: 1`) | Intercepted -> simulated promos |
| `GET_ADDRESS_SUGGESTIONS` / `GEOCODE` | `GET/POST consumer/get-geocode` | Laravel (`server: 1`) | Intercepted -> 20 Bhutan POIs / Haversine match |
| `GET_REQUEST_TYPE` | `GET provider/vehicles/get-request-type` | Laravel (`server: 1`) | Intercepted -> ride types (`10, 11, 12, 20`) |
| *(inline)* | `POST consumer/check-version` | Laravel (`server: 1`) | Explicitly throws "removed" error in `LocalSimulationService` |
| `GET_NEARBY_DRIVERS` | `POST ride/getnearbydrivers` | Node (`server: 0`) | Intercepted -> synthetic drivers near user |
| `REQUEST_RIDE_API` | `POST ride/requestRide` | Node (`server: 0`) | Intercepted -> creates ride `12`, 15s deadline, OTP `"4826"` |
| `RIDE_STATUS_API` | `GET ride/:id` | Node (`server: 0`) | Intercepted -> triggers 15s match & 10s auto-complete |
| `CANCEL_RIDE` | `POST ride/cancelRide` | Node (`server: 0`) | Intercepted -> sets status `10` |
| `ESTIMATE_DESTINATION_CHANGE` | `POST ride/estimateDestinationChange` | Node (`server: 0`) | Intercepted -> Haversine delta fare |
| `DESTINATION_CHANGE` | `POST ride/destinationChange` | Node (`server: 0`) | Intercepted -> updates ride destination (ignored by `RideScreen`) |
| `CHECK_COUPON_STATUS` | `POST ride/checkCouponStatus` | Node (`server: 0`) | Intercepted -> accepts any code containing `"LASO"` |
| `UPDATE_DRIVER_STATUS` | `POST driver/updateonlinestatus` | Node (`server: 0`) | Defined in `apiConfig.ts` (driver-side, unused by consumer) |
| `RIDE_OTP_VERIFY` | `POST driver/ride-otp-verify` | Node (`server: 0`) | Defined in `apiConfig.ts` (driver-side, unused by consumer) |

---

## 2. Unified `/api/v1` REST API Specification (`PROPOSED` — 59 Consumer & Platform Endpoints)

> **Global Conventions**:
> - Base URL: `https://api.<domain>/api/v1` (TLS 1.3 required)
> - Auth Header: `Authorization: Bearer <jwt_access_token>`
> - Idempotency Header (required on state mutations): `Idempotency-Key: <uuid-v4>`
> - Standard Success Envelope: `{ "success": true, "data": { ... }, "meta": { "requestId": "...", "timestamp": "..." } }`
> - Standard Error Envelope: `{ "success": false, "error": { "code": "AUTH_OTP_EXPIRED", "message": "...", "details": {...} }, "meta": { "requestId": "..." } }`
> - Coordinates Standard: GeoJSON `{ "type": "Point", "coordinates": [longitude, latitude] }` and explicit `{ "latitude": number, "longitude": number }`.

### 2.1 Authentication & Sessions (`7` Endpoints)
| # | Method & Path | Auth | Purpose & Key Payload / Validation |
| :--- | :--- | :--- | :--- |
| 1 | `POST /api/v1/auth/otp/send` | Public + RateLimit | Send SMS OTP. Body: `{ phone_e164, country_code, purpose }`. Rate limit: 3/10min per phone & IP. |
| 2 | `POST /api/v1/auth/otp/verify` | Public + RateLimit | Verify OTP & issue tokens (or `requires_registration: true` temp token). Body: `{ phone_e164, otp, device }`. |
| 3 | `POST /api/v1/auth/register` | Onboarding Token | Complete user registration + consents. Body: `{ first_name, last_name, email?, preferred_locale, accepted_terms_version, accepted_privacy_version }`. |
| 4 | `POST /api/v1/auth/token/refresh` | Refresh Token | Rotate refresh token & issue new 15m JWT access token (`refresh_token` reuse revokes session family). |
| 5 | `POST /api/v1/auth/logout` | Bearer | Revoke current device refresh session & deactivate FCM token. |
| 6 | `POST /api/v1/auth/logout-all` | Bearer | Revoke all active sessions for `user_id` across devices. |
| 7 | `GET /api/v1/auth/sessions` | Bearer | List active signed-in devices & last-seen metadata. |

### 2.2 User Profile, Preferences, Places & Emergency Contacts (`14` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 8 | `GET /api/v1/users/me` | Bearer | Fetch user profile, active ride pass, reward points, wallet summary, referral code. |
| 9 | `PATCH /api/v1/users/me` | Bearer | Update `first_name`, `last_name`, `email`, `preferred_locale`, `avatar_key`. |
| 10 | `DELETE /api/v1/users/me` | Bearer + Re-OTP | Request account deletion/anonymization (blocked while active ride/parcel/unsettled debt exists). |
| 11 | `POST /api/v1/users/me/avatar/upload-url` | Bearer | Mint S3 pre-signed PUT URL (`image/jpeg|png|webp`, max 5MB). |
| 12 | `POST /api/v1/users/me/devices` | Bearer | Register/update `fcm_token`, `apns_token`, `app_version`, OS metadata. |
| 13 | `POST /api/v1/users/me/consents` | Bearer | Record timestamped consent acceptance (`terms`, `privacy`, `data_safety`). |
| 14 | `GET /api/v1/users/me/saved-places` | Bearer | List saved `home`, `work`, `custom` places. |
| 15 | `PUT /api/v1/users/me/saved-places` | Bearer | Upsert Home/Work or add custom saved place with validated coordinates. |
| 16 | `DELETE /api/v1/users/me/saved-places/:placeId` | Bearer | Delete a saved place. |
| 17 | `GET /api/v1/users/me/recent-destinations` | Bearer | Fetch server-synced recent destinations (ordered by `last_used_at DESC`). |
| 18 | `DELETE /api/v1/users/me/recent-destinations/:id` | Bearer | Remove a recent destination item. |
| 19 | `GET /api/v1/users/me/emergency-contacts` | Bearer | List safety emergency contacts (`max 5`). |
| 20 | `POST /api/v1/users/me/emergency-contacts` | Bearer | Add/sync emergency contacts (`name`, `phone_e164`, `relationship`). |
| 21 | `DELETE /api/v1/users/me/emergency-contacts/:id` | Bearer | Remove emergency contact. |

### 2.3 Geo Zones, Maps Proxy & Config (`7` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 22 | `GET /api/v1/config/bootstrap` | Public / Optional | App minimum versions (`force_update`), legal URLs (`social_media`), enabled features, support contacts. |
| 23 | `GET /api/v1/geo/regions` | Bearer | Fetch serviceable PostGIS/H3 polygons, currency (`BTN`/`INR`), enabled ride types & parcel rules. |
| 24 | `GET /api/v1/geo/places/autocomplete` | Bearer | Server-side Google Places + Bhutan/local POI search proxy (`query`, `lat`, `lng`, `locale`). |
| 25 | `GET /api/v1/geo/places/details` | Bearer | Resolve Google `place_id` -> canonical coordinates + formatted address. |
| 26 | `GET /api/v1/geo/geocode/reverse` | Bearer | Reverse geocode `[longitude, latitude]` via cached Google Geocoding proxy. |
| 27 | `POST /api/v1/geo/routes/estimate` | Bearer | Compute Google Directions polyline, road distance (meters), duration (seconds) & check zone serviceability. |
| 28 | `GET /api/v1/geo/nearby-drivers` | Bearer | Query Redis GEO for anonymized nearby online driver pins (`lat`, `lng`, `category_slug`). |

### 2.4 Pricing, Categories, Promos & Ride Pass (`6` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 29 | `GET /api/v1/catalog/categories` | Bearer | Fetch ride & parcel vehicle categories, capacities, icons, and regional eligibility. |
| 30 | `POST /api/v1/rides/quotes` | Bearer | Compute zone/time/surge fares across available categories, returning signed `fare_quote_token` (5m TTL). |
| 31 | `GET /api/v1/promotions` | Bearer | List eligible active promo codes for user's region. |
| 32 | `POST /api/v1/promotions/validate` | Bearer | Validate promo code against quoted fare, category, region, and per-user limits. |
| 33 | `GET /api/v1/ride-passes/plans` | Bearer | List purchasable Ride Pass bundles (`region`, `discount_pct`, `max_rides`, `validity_days`). |
| 34 | `POST /api/v1/ride-passes/subscribe` | Bearer + Idem | Purchase Ride Pass via Wallet/Payment Gateway. |

### 2.5 Consumer Rides & Lifecycle (`9` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 35 | `POST /api/v1/rides` | Bearer + Idem | Confirm booking from `fare_quote_token`, lock wallet hold if needed, return ride (`status_code: 12`) & start dispatch. |
| 36 | `GET /api/v1/rides/active` | Bearer | Fetch user's current non-terminal ride (`12, 14, 15, 16`) + start OTP (only for rider!) + driver details. |
| 37 | `GET /api/v1/rides` | Bearer | Paginated ride history (`cursor`, `status`, `ride_type`). |
| 38 | `GET /api/v1/rides/:rideId` | Bearer | Full trip receipt, fare breakdown, driver card, route polyline, timeline events. |
| 39 | `POST /api/v1/rides/:rideId/cancel` | Bearer + Idem | Rider cancel with `reason_code`; computes/applies grace-period cancel fee server-side. |
| 40 | `POST /api/v1/rides/:rideId/destination-change/estimate` | Bearer | Estimate additional road distance/fare for mid-trip destination change. |
| 41 | `POST /api/v1/rides/:rideId/destination-change` | Bearer + Idem | Commit destination update (`14, 15, 16`), recalculate fare, notify driver via Socket.IO. |
| 42 | `POST /api/v1/rides/:rideId/review` | Bearer + Idem | Submit 1–5 star rating, tag chips, and optional tip/comment (`status_code: 18` required). |
| 43 | `POST /api/v1/rides/:rideId/sos` | Bearer | Trigger SOS panic alert (`location`), notify emergency contacts & ops safety dashboard, return live `share_token`. |

### 2.6 Parcel & Logistics (`6` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 44 | `POST /api/v1/parcels/quotes` | Bearer | Calculate exact 8-tier parcel quote (weight, dimensions/volume, distance, `distance_scope`, cross-border eligibility). |
| 45 | `POST /api/v1/parcels` | Bearer + Idem | Book parcel shipment, validate sender/recipient phones, generate pickup/delivery OTPs & tracking code. |
| 46 | `GET /api/v1/parcels` | Bearer | List user's parcel shipments (`status` filter, pagination). |
| 47 | `GET /api/v1/parcels/:parcelId` | Bearer | Shipment details, POD photo URLs, live driver telemetry, itemized charges. |
| 48 | `POST /api/v1/parcels/:parcelId/cancel` | Bearer + Idem | Cancel parcel pre-pickup (subject to fee rules). |
| 49 | `POST /api/v1/parcels/:parcelId/claims` | Bearer + Idem | Submit damage/loss/delay claim with S3 evidence photo keys. |

### 2.7 Wallet, Payments, Chat, Notifications & Support (`10` Endpoints)
| # | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| 50 | `GET /api/v1/wallet` | Bearer | Fetch wallet `available_balance_minor`, `held_balance_minor`, currency, and paginated `wallet_transactions`. |
| 51 | `POST /api/v1/wallet/topup/intent` | Bearer + Idem | Create gateway payment intent (`rma`, `bobl`, `bnb`, `razorpay`, `stripe`) for wallet top-up. |
| 52 | `POST /api/v1/payments/webhooks/:gateway` | HMAC Signature | Authoritative async payment confirmation webhook (verifies signature, credits wallet/settles ride idempotently). |
| 53 | `GET /api/v1/rides/:rideId/messages` | Bearer | Fetch persisted chat messages (`before` cursor pagination) & mark unread as read. |
| 54 | `POST /api/v1/rides/:rideId/messages` | Bearer + Idem | Fallback REST send for in-ride chat (mirrors `sendChatMessage` socket event). |
| 55 | `GET /api/v1/notifications` | Bearer | Fetch user notifications inbox (paginated, unread badge count). |
| 56 | `PATCH /api/v1/notifications/:id/read` | Bearer | Mark notification item as read. |
| 57 | `GET /api/v1/support/reasons` | Bearer | Fetch taxonomy by type (`1..8` per `AppConstants.ts`) localized by `Accept-Language`. |
| 58 | `POST /api/v1/support/tickets` | Bearer + Idem | Submit support ticket with optional ride/parcel ID & S3 attachments. |
| 59 | `GET /api/v1/support/tickets` | Bearer | List user's submitted support tickets & status history. |

*(Driver & Admin specific endpoints — `20` Driver + `19` Admin = **39 additional endpoints**, bringing the full platform REST total to **98 endpoints** — are specified in Report 09.)*

---

## 3. Sample Request & Response Contracts

### 3.1 `POST /api/v1/rides`
**Request (`Authorization: Bearer <jwt>`, `Idempotency-Key: 9b1deb4d-...`)**:
```json
{
  "fare_quote_token": "qt_01J9X...",
  "vehicle_category_slug": "laso-sedan",
  "ride_type": 10,
  "pickup": {
    "latitude": 27.4728,
    "longitude": 89.6393,
    "address": "Clock Tower Square, Thimphu"
  },
  "destination": {
    "latitude": 27.4193,
    "longitude": 89.4235,
    "address": "Paro International Airport"
  },
  "payment_method": "wallet",
  "promo_code": "LASO50",
  "rider_contact": {
    "is_self": true
  }
}
```
**Response (`201 Created`)**:
```json
{
  "success": true,
  "data": {
    "id": "01936a2c-91f2-7b1a-b9a1-8e2f4b1a0001",
    "ride_number": "LASO-2026-004812",
    "status": "REQUESTED",
    "status_code": 12,
    "ride_type": 10,
    "currency_code": "BTN",
    "quoted_fare_minor": 145000,
    "discount_minor": 5000,
    "estimated_distance_m": 51200,
    "estimated_duration_s": 4380,
    "start_otp": "7391",
    "driver": null,
    "requested_at": "2026-12-08T15:30:00Z"
  },
  "meta": { "requestId": "req_8a91c", "timestamp": "2026-12-08T15:30:00Z" }
}
```

---

## 4. Real-Time Socket.IO Event Specification (`PROPOSED`)

Compatible with existing handlers ([RideEventHandler.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/handlers/RideEventHandler.ts), [LocationEventHandler.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/handlers/LocationEventHandler.ts), [ChatEventHandler.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/handlers/ChatEventHandler.ts)):

| Direction | Event Name | Payload Key Fields | Consumer Action / Purpose |
| :--- | :--- | :--- | :--- |
| Handshake | `connection` (`auth.token`) | Validated JWT (`userId`, `role`) | Server joins socket to `user:{userId}` & active `ride:{rideId}` rooms; rejects unauth sockets |
| Client -> Server | `getLiveRide` | `{}` | Requests snapshot of active ride on connect/foreground |
| Client -> Server | `ride:subscribe` | `{ rideId }` | Subscribes after verifying ownership |
| Server -> Client | `rideStatus` | `{ rideId, status_code, status, sequence_number, driver?, vehicle?, otp?, finalFareMinor? }` | Unified lifecycle push (`12->14->15->16->18`, `10`, `11`, `20`) |
| Server -> Client | `RideOtp` | `{ rideId, status_code: 16, started_at }` | Emitted upon valid driver OTP verification |
| Server -> Client | `cancelRide` | `{ rideId, status_code: 10|11, canceled_by, reason, fee_minor }` | Cancellation confirmation / driver cancel alert |
| Server -> Client | `completeRide` | `{ rideId, status_code: 18, fare_breakdown, payment_status }` | Trip completion + receipt summary |
| Server -> Client | `driver_location` | `{ rideId, latitude, longitude, heading, speed_mps, eta_seconds, recorded_at }` | Updates `driverLocationSlice` smooth marker interpolation |
| Client <-> Server | `sendChatMessage` / `receiveChatMessage` | `{ rideId, messageId, clientMsgId, senderRole, body, createdAt }` | Real-time persistent chat delivery + ACK |
| Server -> Client | `parcel:status` | `{ parcelId, status, tracking_code, driver?, location? }` | Real-time parcel tracking status updates |
| Server -> Client | `sos:acknowledged` | `{ incidentId, responderName, acknowledgedAt }` | Confirms emergency dispatch acknowledgement |
