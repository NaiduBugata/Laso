# Architecture — LaSO Laravel Admin

## Architectural Role

`admin-laravel/` acts purely as an authenticated Presentation & BFF (Backend-for-Frontend) tier built on **Laravel 12** and **PHP 8.4**:

- **No Direct Database Duplication**: Zero business collections or tables exist in Laravel. All riders, drivers, vehicles, rides, parcels, wallets, payouts, pricing rules, notifications, and audit records reside exclusively in MongoDB Atlas via the existing Node.js/NestJS API.
- **Session & Cache Isolation**: Uses Laravel encrypted server-side `file` sessions (`SESSION_ENCRYPT=true`, `SESSION_HTTP_ONLY=true`) and short-lived sidebar count caching (`15s`) so access and refresh tokens remain server-side.
- **Controller & Service Separation**:
  - `App\Services\Api\LasoApiClient`: Centralized HTTP adapter wrapping Laravel HTTP client with proactive refresh-before-expiry, single-flight cache lock on `/admin/auth/token/refresh`, envelope unwrapping (`{ success, data, error }`), SSRF-allowlisted asset streaming proxy (`proxyBackendAsset`), and CSV transport.
  - `App\Services\Auth\AdminAuthService`: Login (with conditional TOTP MFA), recovery flow, session listing, password change, MFA setup/verification, and logout/logout-all.
  - `App\Support\Rbac` & `LasoRequireRole`: Role-based UI/route gating across `super_admin`, `ops_dispatch`, `kyc_reviewer`, `finance`, `support`, and `read_only`.
  - Domain controllers (`DashboardController`, `RideOperationsController`, `FleetController`, `PeopleAndKycController`, `CatalogAndPricingController`, `FinanceAndAnalyticsController`, `GovernanceAndSystemController`).
- **Asset Security & Frontend Libraries**:
  - Locally vendored `public/vendor/chart.umd.min.js` and `public/vendor/socket.io.min.js` (zero runtime CDN dependencies).
  - Document KYC images proxy securely through `GET /proxy/storage?url=...` without leaking administrator Bearer tokens into HTML URLs.
