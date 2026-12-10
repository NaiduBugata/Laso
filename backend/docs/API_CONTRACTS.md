# LaSO Unified `/api/v1` API Contracts & Compatibility Reference

OpenAPI JSON & Postman v2.1 collection are auto-generated directly from the live NestJS controllers and DTOs via:

```bash
npm run docs:openapi
```

Generated artifacts:
- `backend/docs/openapi.json` (**207 unique route paths**)
- `backend/docs/postman_collection.json` (**236 HTTP endpoints**)
- Interactive Swagger UI when backend runs locally: `http://127.0.0.1:3000/api/docs`

## Implemented Route Groups
- **Health**: `GET /health/live`, `GET /health/ready`
- **Bootstrap Config**: `GET /api/v1/config/bootstrap`
- **Consumer Auth (`/api/v1/auth/*`)**: `otp/send`, `otp/verify`, `register`, `token/refresh`, `logout`, `logout-all`, `sessions`
- **Driver Auth (`/api/v1/driver/auth/*`)**: `otp/send`, `otp/verify`, `token/refresh`, `logout`, `logout-all`, `sessions`
- **Admin Auth (`/api/v1/admin/auth/*`)**: `login` (Argon2id + optional/required TOTP MFA), `me`, `token/refresh`, `logout`, `logout-all`, `sessions`, `change-password`, `mfa/setup`, `mfa/verify`, `recovery/request`, `recovery/confirm`
- **Users, Devices, Consents & Places**: `GET/PATCH/DELETE /api/v1/users/me`, `avatar/upload-url`, `devices`, `consents`, `saved-places`, `recent-destinations`, `emergency-contacts`
- **Geo, Maps Proxy & Catalog**: `regions`, `places/autocomplete` (Places API New), `places/details`, `geocode/forward`, `geocode/reverse`, `routes/estimate` (Routes API v2 + vehicle modes/alternatives/tolls), `nearby-drivers`, `usage-stats` (Admin quota/circuit metrics), `GET /api/v1/catalog/categories`
- **Pricing, Promos & Ride Pass**: `POST /api/v1/rides/quotes`, `promotions`, `promotions/validate`, `ride-passes/plans`, `ride-passes/subscribe`
- **Consumer Rides**: `POST /rides`, `GET /rides/active`, `GET /rides`, `GET /rides/:rideId`, `POST /rides/:rideId/cancel`, `destination-change/estimate`, `destination-change`, `review`, `sos`
- **Consumer Parcels**: `POST /parcels/quotes`, `POST /parcels`, `GET /parcels`, `GET /parcels/:parcelId`, `POST /parcels/:parcelId/cancel`, `POST /parcels/:parcelId/claims`
- **Driver App (`/api/v1/driver/*`)**: `onboarding/profile`, `kyc/requirements`, `onboarding/documents` (+ upload URL & resubmission history), `vehicles`, `onboarding/vehicles`, `vehicles/:vehicleId/activate`, `GET/PATCH /me`, `me/avatar/upload-url`, `me/deletion-request`, `PATCH /me/status` (KYC + doc/vehicle expiry checks), `POST /me/location`, `GET /offers`, `GET /rides/active`, `GET /rides`, `GET /rides/:rideId`, `POST /rides/:rideId/(accept|reject|arrived|verify-otp|complete|cancel|review)`, `GET /parcels/active`, `GET /parcels`, `POST /parcels/:parcelId/(accept|reject|pod/upload-url|status|cancel|damage-report)`, `GET /earnings?period=daily|weekly|monthly|all`, `GET /wallet`, `GET/POST /payouts`
- **Admin Portal Core (`/api/v1/admin/*`)**: `GET /dashboard/metrics` (date presets, country/region/rideType filters, currency-separated financials), `GET /riders`, `GET /riders/:id`, `PATCH /riders/:id/status`, `GET /drivers`, `GET /drivers/:id`, `POST /drivers/:id/documents/:docId/review`, `POST /drivers/:id/kyc-review`, `PATCH /drivers/:id/status`, `GET /vehicles`, `POST /vehicles/:id/review`, `GET /rides`, `GET /rides/:id`, `POST /rides/:id/reassign`, `POST /rides/:id/reassign-or-cancel`, `GET /parcels`, `GET /parcels/:id`, `POST /parcels/:id/assign-driver`, `GET /parcels/claims`, `POST /parcels/claims/:id/resolve`, `GET/PUT /vehicle-categories/:slug`, `GET/PUT /service-categories/:slug`, `GET/PUT /countries/:iso2`, `GET /regions`, `PUT /regions/:slug`, `GET/PUT /pricing-rules`, `PATCH /pricing-rules/:id/status`, `GET /payments`, `GET /wallets`, `GET /ledger/transactions`, `GET/POST /refunds`, `POST /wallet/adjustments`, `GET /payouts`, `POST /payouts/:id/(approve|reject)`, `POST /payouts/batch`, `GET/POST/PATCH /promotions`, `GET /rewards/overview`, `PUT /ride-passes/plans`, `GET/POST /notifications`, `GET/PATCH /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/reply`, `GET /support/reasons`, `GET /sos`, `POST /sos/:id/(acknowledge|resolve)`, `GET/PUT /app-configs`, `GET/POST/PATCH /admin-users`, `GET /roles`, `GET /audit-logs`, `GET /reports/summary`, `GET /reports/export?dataset=rides|parcels|payments|audit_logs`
- **Admin Portal Redesign Extensions (`/api/v1/admin/*`)**: `GET /dashboard/overview` (`?includeTest=true`), `GET /reports/daily-rides` & `GET /reports/daily-rides/export` (CSV formula-injection hardened), `GET /reports/pool-rides`, `GET/POST /outstation/requests`, `POST /outstation/requests/:requestId/bids`, `POST /outstation/requests/:requestId/bids/:bidId/accept` (atomic bid acceptance), `PATCH /vehicle-categories/reorder`, `GET/PUT /vehicle-groups` (circular hierarchy guarded), `GET/POST /vehicle-models`, `PATCH /vehicle-models/:id/status`, `GET /pricing-rules/preview`, `GET/PUT /subscriptions/plans`, `POST /subscriptions/sandbox-purchase`, `GET /subscriptions/records`, `GET/POST /ads`, `POST /ads/:adId/review`, `POST /drivers/:driverId/scoped-kyc-review` (`daily` vs `outstation`), `POST /vehicles/bulk-review`, `GET/PUT /locations/subdivisions`, `PUT /support/reasons`, `GET/PUT /required-actions`, `GET/PUT /site-content`, `GET/PUT /email-templates`, `GET /email-templates/:templateKey/preview` (XSS-sanitized preview HTML), `GET /analytics/(system|retention|revenue)`, `GET /payments/logs`, `GET /system/logs/summary`, `GET /system/logs`, `GET /system/info`, `GET /system/cache`, `POST /system/cache/invalidate` (whitelisted safe namespaces only), `GET /dev/ride-generator/runs`, `POST /dev/ride-generator/generate`, `POST /dev/ride-generator/:runId/cleanup` (non-production synthetic rides excluded from default aggregates)

## Envelope Format
- JSON Success: `{ "success": true, "data": ..., "meta": { "requestId": "...", "timestamp": "..." } }`
- JSON Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... }, "meta": { "requestId": "...", "timestamp": "..." } }`
- CSV Export (`GET /api/v1/admin/reports/export`): Raw `text/csv; charset=utf-8` stream (sensitive phone/token fields redacted).
