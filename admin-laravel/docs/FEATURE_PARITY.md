# Feature Parity Matrix — React Admin (`admin-web/`) vs Laravel Admin (`admin-laravel/`)

| Functional Area | React Admin Route | Laravel Admin Route | Backend API Endpoint | Status |
|---|---|---|---|---|
| Login, TOTP MFA & Password Recovery | `/login` | `GET /login`, `POST /login`, `POST /auth/recovery/*` | `/admin/auth/login`, `/admin/auth/recovery/*` | Complete |
| Operations Dashboard & 14d Chart | `/` | `GET /` | `/admin/dashboard/overview` | Complete |
| Live Rides, Map & Intervention | `/live-rides` | `GET /live-rides`, `POST /rides/{id}/*` | `/admin/rides`, `/admin/rides/:id/reassign`, `/reassign-or-cancel` | Complete |
| Ride History Ledger | `/rides` | `GET /rides` | `/admin/rides`, `/admin/rides/:id` | Complete |
| Daily Ride Reports & CSV Export | `/reports/daily-rides` | `GET /reports/daily-rides`, `/export` | `/admin/reports/daily-rides`, `/export` | Complete |
| Outstation Requests & Bid Accept | `/outstation/requests` | `GET/POST /outstation/requests` | `/admin/outstation/requests*` | Complete |
| Pool Rides & Service Categories | `/reports/pool-rides`, `/services` | `GET /reports/pool-rides`, `/services` | `/admin/reports/pool-rides`, `/service-categories` | Complete |
| Fleet Segments, Groups & Models | `/vehicles/segments`, `grouping`, `types`, `outstation-types` | Exact matching routes + mutations | `/admin/vehicle-categories*`, `/vehicle-groups`, `/vehicle-models*` | Complete |
| Subscriptions & Outstation Ads | `/vehicles/subscriptions`, `outstation-subscriptions`, `ads-subscriptions`, `/ads` | Exact matching routes | `/admin/subscriptions/plans`, `/admin/ads*` | Complete |
| Parcels & Claims Settlement | `/parcels`, `/claims` | `GET /parcels`, `GET/POST /claims` | `/admin/parcels*`, `/admin/parcels/claims*` | Complete |
| Drivers, Daily/Outstation KYC & Docs | `/drivers`, `/kyc`, `/kyc/outstation` | Exact matching routes + `/proxy/storage` | `/admin/drivers*`, `/scoped-kyc-review`, `/documents/:id/review` | Complete |
| Vehicle Inspection & Bulk Review | `/vehicles` | `GET /vehicles`, `POST /vehicles/*` | `/admin/vehicles*`, `/vehicles/bulk-review` | Complete |
| Riders Directory & Moderation | `/riders` | `GET /riders`, `POST /riders/{id}/status` | `/admin/riders*` | Complete |
| Locations, Regions & Pricing | `/locations/hierarchy`, `/regions`, `/pricing` | Exact matching routes + fare preview | `/admin/locations/subdivisions`, `/countries`, `/regions`, `/pricing-rules*` | Complete |
| Promotions & Rewards / Ride Pass | `/promotions`, `/rewards` | Exact matching routes | `/admin/promotions*`, `/rewards/overview`, `/ride-passes/plans` | Complete |
| Analytics & Logs (5 Views + Charts) | `/analytics/*` | Exact matching routes | `/admin/analytics/*`, `/payments/logs`, `/system/logs*` | Complete |
| Payments, Refunds, Wallets & Payouts | `/payments`, `/wallets`, `/driver-earnings`, `/payouts`, `/reports` | Exact matching routes + 4 CSV exports | `/admin/payments`, `/refunds`, `/wallets`, `/ledger/transactions`, `/payouts*`, `/reports/*` | Complete |
| Support, Notifications & Safety SOS | `/support*`, `/required-actions`, `/notifications`, `/safety` | Exact matching routes | `/admin/support/*`, `/required-actions`, `/notifications`, `/sos*` | Complete |
| Content, Email Templates, RBAC & Sys | `/content`, `/admin/email-templates`, `/admin-users`, `/roles`, `/audit-logs`, `/admin/system-info`, `/admin/cache`, `/admin/ride-generator`, `/settings` | Exact matching routes | `/admin/site-content`, `/email-templates*`, `/admin-users*`, `/roles`, `/audit-logs`, `/system/*`, `/dev/ride-generator/*`, `/app-configs` | Complete |
