# LaSO Admin Redesign — Reference Traceability & Honest Accounting

## Note on Visual Reference Inputs
No image files were attached to the user request or stored in the repository; Sections 5–42 of the user prompt provided the complete functional and structural specification derived from the KTS Admin portal, paired with the mandatory LaSO Rider design system rules (`constants/Colors.ts`, `components/Button.tsx`, `components/Header/HeaderWithBack.tsx`, `navigation/BottomTabNavigator.tsx`). KTS branding, customer data, credentials, and hardcoded metrics were excluded.

## Functional Mapping & Implementation Status

| Reference Area | Target Location | Backend Endpoints / Collections | Status & Honest Notes |
| :--- | :--- | :--- | :--- |
| Sidebar Hierarchy (17 Groups + Site Access Control) | `admin-web/src/components/Layout.tsx` | Role-gated via `ROLE_PERMISSION_MATRIX` | Complete; Read-Only restricted routes enforced server-side & UI-guarded |
| Operations Dashboard Overview | `DashboardPage.tsx` / `DashboardScreen.tsx` | `GET /admin/dashboard/overview` | Complete; real MongoDB aggregates, currency-separated financial rows, excludes synthetic test rides by default |
| Daily Ride Reports & Formula-Safe CSV | `OperationsReportsPages.tsx` / `OperationsScreen.tsx` | `GET /admin/reports/daily-rides`, `/export` | Complete; Start OTP masked/excluded; CSV cells starting with `=`, `+`, `-`, `@` prefixed |
| Outstation Reports & Atomic Bid Acceptance | `OperationsReportsPages.tsx` / `OperationsScreen.tsx` | `outstation_requests`, `outstation_bids`, `/outstation/requests*` | Complete; Enforces `outstationKycStatus === 'approved'`; atomic single-winner bid acceptance (`409` on race) |
| Pool Ride Reports | `OperationsReportsPages.tsx` / `OperationsScreen.tsx` | `GET /admin/reports/pool-rides`, `rides.pool*` | Complete reporting view; consumer pool matching remains flagged behind service category status |
| Manage Vehicle Segments (Two-Column, Grouping, Vehicle Catalog) | `FleetManagementPages.tsx` / `MoreScreen.tsx` | `vehicle_categories/reorder`, `vehicle_groups`, `vehicle_models` | Complete; self/cycle parent references rejected (`400`) |
| Scoped Daily vs Outstation KYC & Bulk Vehicle Review | `DriversKycVehiclesPages.tsx` / `ApprovalsScreen.tsx` | `/drivers/:id/scoped-kyc-review`, `/vehicles/bulk-review` | Complete with audit log trail |
| Driver/Outstation/Ads Subscriptions & Outstation Ads | `FleetManagementPages.tsx` / `MoreScreen.tsx` | `subscription_plans`, `driver_subscriptions`, `outstation_ads` | Subscriptions use `sandbox-purchase` until gateway commercial activation; Outstation Ads return `riderPlacementSupported: false` honestly |
| Locations Hierarchy & GeoJSON Service Regions | `AdminToolsPages.tsx` + `RegionsPages` | `countries`, `geo_subdivisions`, `service_regions` | Complete; phone dial codes decoupled from ride serviceability |
| System / Retention / Revenue Analytics & Forecasts | `AnalyticsAndLogsPages.tsx` / `FinanceScreen.tsx` | `GET /admin/analytics/(system|retention|revenue)` | Complete; forecasts include explicit estimation disclaimer & insufficient-data fallback |
| Email Templates & XSS-Sanitized Preview | `AdminToolsPages.tsx` | `email_templates`, `/email-templates/:key/preview` | Complete; `<script>` & inline handlers stripped, rendered in `<iframe sandbox="">`; live SMTP sending disabled until `SMTP_HOST` configured |
| System Info, Operational Logs & Safe Cache Invalidation | `AdminToolsPages.tsx` / `MoreScreen.tsx` | `operational_logs`, `/system/info`, `/system/cache*` | Complete; OS/CPU/Heap/Mongo/Redis telemetry real-time; cache purge whitelisted (auth sessions/OTP/locks protected) |
| Isolated Synthetic Ride Generator (Dev Only) | `AdminToolsPages.tsx` | `test_generation_runs`, `/dev/ride-generator/*` | Complete; blocked in `NODE_ENV=production`; cleans up synthetic rides cleanly by `runId` |
