# 09 — Future Driver Application & Admin Portal Backend Requirements

> **Scope Clarification**: Neither a Driver mobile app nor an Admin web portal exists in this repository (`MISSING`). This document strictly distinguishes `VERIFIED` driver/admin hooks found inside `laso-consumer` from `INFERRED` / `PROPOSED` backend specifications needed to operate them. Do **not** implement either frontend during this analysis.

---

## 1. Driver-Side Artifacts Discovered in Consumer Codebase (`VERIFIED`)

1. **Legacy Driver API Constants ([apiConfig.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/apiConfig.ts#L10-L12))**:
   - `UPDATE_DRIVER_STATUS = "driver/updateonlinestatus"`
   - `RIDE_OTP_VERIFY = "driver/ride-otp-verify"`
   - `GET_REQUEST_TYPE = "provider/vehicles/get-request-type"`
2. **Driver Data Models Consumer Expects ([types/ride.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/types/ride.ts), [DriverProfile.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/Screens/RideScreen/components/DriverProfile.tsx), `LocalSimulationService.ts`, `data.json`)**:
   - Identity & profile: `driver_id`, `first_name`/`last_name`/`name`, `avatar_url`, masked `phone`, `rating` (avg), `total_trips`, `languages`.
   - Vehicle details: `vehicleName`/`make_model`, `numberPlate`, `color`, `segment_type` / category slug.
   - Driver earnings split (`data.json`): `baseFare`, `totalFare`, `platformFee`, `driverCut`.
   - Real-time telemetry (`LocationEventHandler.ts`, `driverLocationSlice.tsx`): `[longitude, latitude]`, `heading`, live ETA.
   - Support & review taxonomy ([AppConstants.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/constants/AppConstants.ts)): Driver-specific codes `CANCELLATION_DRIVER = 2`, `SUPPORT_DRIVER = 4`, `REVIEW_DRIVER = 6`, `SUPPORT_TICKET_DRIVER = 8`.

---

## 2. Driver Application Backend Requirements (`PROPOSED` — 20 Endpoints)

### 2.1 Functional Workflows
1. **Onboarding & KYC Verification**: Phone OTP auth -> personal details -> S3 pre-signed upload of driving license, national ID, police clearance, bank details, and vehicle registration/insurance -> status `in_review` -> admin approval unlocks dispatch eligibility.
2. **Shift & Telemetry**: Driver toggles `online`/`offline` (blocked if KYC != `approved` or active docs expired) -> emits GPS ping every 3–5s via Socket.IO `driver:location_update` -> updates Redis `GEOADD` and H3 index.
3. **Dispatch Offer Lifecycle**: Receives `driver:ride_offer` / `driver:parcel_offer` with 15s countdown, pickup distance, estimated payout, and destination zone -> taps Accept (`FOR UPDATE` atomic lock) or Reject.
4. **Trip Execution**: Navigates to pickup -> marks Arrived (geofence <= 150m verified server-side, sets `15`) -> verifies rider's 4-digit OTP (max 5 tries, sets `16`) -> completes trip (sets `18`, calculates distance/duration/surge/tolls, splits `driverCut` vs `platformFee` into driver wallet).
5. **Driver Wallet, Earnings & Payouts**: Tracks daily/weekly trip earnings, cash-collected commission offsets (negative/settled commission ledger), and bank payout requests.

### 2.2 Proposed Driver REST Endpoints (`/api/v1/driver/...`)
| # | Method & Path | Purpose |
| :--- | :--- | :--- |
| 60 | `POST /api/v1/driver/auth/otp/send` | Send OTP for Driver app role |
| 61 | `POST /api/v1/driver/auth/otp/verify` | Verify OTP & issue driver-scoped JWT + refresh token |
| 62 | `POST /api/v1/driver/onboarding/profile` | Submit driver personal profile & languages (`dz`, `en`, `ne`, `hi`, etc.) |
| 63 | `POST /api/v1/driver/onboarding/documents/upload-url` | S3 pre-signed PUT URL for license/ID/bank/vehicle inspection docs |
| 64 | `POST /api/v1/driver/onboarding/documents` | Register uploaded document metadata & expiry dates |
| 65 | `POST /api/v1/driver/onboarding/vehicles` | Register vehicle (`plate_number`, `category_id`, `make_model`, `color`, `year`) |
| 66 | `GET /api/v1/driver/me` | Fetch driver profile, KYC status, active vehicle, rating & acceptance stats |
| 67 | `PATCH /api/v1/driver/me/status` | Toggle `online` / `offline` (`lat`, `lng`, `vehicle_id`) — replaces `driver/updateonlinestatus` |
| 68 | `GET /api/v1/driver/rides/active` | Recover driver's active ride or parcel assignment |
| 69 | `POST /api/v1/driver/rides/:rideId/accept` | Atomically accept dispatch offer (first-writer-wins DB lock) |
| 70 | `POST /api/v1/driver/rides/:rideId/reject` | Decline offer & immediately advance dispatch wave |
| 71 | `POST /api/v1/driver/rides/:rideId/arrived` | Mark driver arrived at pickup (server validates geofence proximity -> `15`) |
| 72 | `POST /api/v1/driver/rides/:rideId/verify-otp` | Verify rider's 4-digit start OTP (`15 -> 16`) — replaces `driver/ride-otp-verify` |
| 73 | `POST /api/v1/driver/rides/:rideId/complete` | Finish trip (`16 -> 18`), lock final distance/duration & settle payment/earnings |
| 74 | `POST /api/v1/driver/rides/:rideId/cancel` | Cancel pre-trip (`14|15 -> 11`) with reason code (`type: 2`) |
| 75 | `POST /api/v1/driver/rides/:rideId/review` | Rate consumer (`type: 6`) |
| 76 | `POST /api/v1/driver/parcels/:parcelId/status` | Advance parcel (`matched -> picked_up -> in_transit -> delivered`) with OTP & POD photo keys |
| 77 | `GET /api/v1/driver/earnings` | Daily/weekly earnings breakdown, commission deductions, cash vs digital trips |
| 78 | `GET /api/v1/driver/wallet` | Fetch driver wallet balance & immutable ledger entries |
| 79 | `POST /api/v1/driver/payouts` | Request bank payout settlement from available driver wallet balance |

*(Total Driver endpoints: `#60`–`#79` = **20 endpoints**.)*

---

## 3. Admin & Operations Portal Requirements (`PROPOSED` — 19 Endpoints, `#80`–`#98`)

### 3.1 Role-Based Access Control (RBAC Matrix)
| Role | Capabilities | Restricted Actions |
| :--- | :--- | :--- |
| `super_admin` | Full system access, admin user creation, pricing & config publishing | None (all actions written to `audit_logs`) |
| `ops_dispatch` | Live fleet map, manual ride reassign/cancel, SOS console, zone toggles | No payout execution or wallet adjustments |
| `kyc_reviewer` | View/approve/reject driver documents & vehicles | No financial or pricing writes |
| `finance` | View wallets, issue refunds, approve driver payouts, manage promo budgets | No KYC approvals or system RBAC |
| `support` | Manage support tickets (`1..8`), parcel claims, trip timeline view | Refunds capped by configurable limit |
| `read_only` | Executive KPIs, revenue & trip analytics | Zero write/mutation permissions |

### 3.2 Proposed Admin REST Endpoints (`/api/v1/admin/...`)
| # | Method & Path | Required Roles | Purpose |
| :--- | :--- | :--- | :--- |
| 80 | `POST /api/v1/admin/auth/login` | Public -> MFA | Email + password + TOTP MFA admin login |
| 81 | `GET /api/v1/admin/dashboard/metrics` | All Roles | Live active rides, online drivers, completion rate, revenue KPIs |
| 82 | `GET /api/v1/admin/users` | `ops_dispatch`, `support`, `super_admin` | Search & inspect consumer profiles and trip counts |
| 83 | `PATCH /api/v1/admin/users/:userId/status` | `ops_dispatch`, `super_admin` | Suspend or reactivate consumer accounts (audited) |
| 84 | `GET /api/v1/admin/drivers` | `ops_dispatch`, `kyc_reviewer`, `support` | Filter drivers by KYC/online status, region, rating |
| 85 | `POST /api/v1/admin/drivers/:driverId/kyc-review` | `kyc_reviewer`, `super_admin` | Approve/reject driver documents & activate vehicle |
| 86 | `GET /api/v1/admin/rides` | All Roles | Search & inspect rides with full `ride_state_events` & telemetry |
| 87 | `POST /api/v1/admin/rides/:rideId/reassign-or-cancel` | `ops_dispatch`, `super_admin` | Ops intervention for stuck/disputed active rides |
| 88 | `GET /api/v1/admin/parcels/claims` | `support`, `finance`, `super_admin` | List parcel damage/loss/delay claims queue |
| 89 | `POST /api/v1/admin/parcels/claims/:claimId/resolve` | `finance`, `super_admin` | Adjudicate claim & trigger wallet/gateway refund |
| 90 | `PUT /api/v1/admin/regions/:regionId` | `ops_dispatch`, `super_admin` | Create/update PostGIS `service_regions` polygons & currency/service flags |
| 91 | `PUT /api/v1/admin/pricing-rules` | `finance`, `super_admin` | Publish base/km/min tariffs, surge caps & cancel fees |
| 92 | `POST /api/v1/admin/promotions` | `finance`, `super_admin` | Create/pause promo codes & Ride Pass plans |
| 93 | `POST /api/v1/admin/wallet/adjustments` | `finance`, `super_admin` | Audited manual refund / credit / debit entry |
| 94 | `POST /api/v1/admin/payouts/batch` | `finance`, `super_admin` | Execute & reconcile driver payout batches |
| 95 | `GET /api/v1/admin/sos` | `ops_dispatch`, `super_admin` | Monitor active/historical SOS emergencies & live telemetry |
| 96 | `POST /api/v1/admin/sos/:incidentId/acknowledge` | `ops_dispatch`, `super_admin` | Acknowledge, dispatch responder & resolve SOS incident |
| 97 | `PUT /api/v1/admin/app-configs` | `super_admin` | Publish `social_media` policy URLs, min versions & feature flags |
| 98 | `GET /api/v1/admin/audit-logs` | `read_only`+ | Query immutable admin/system audit log trail |

*(Total Platform REST Specification across Reports 05 & 09: **59 Consumer/Platform + 20 Driver + 19 Admin = 98 Endpoints**.)*
