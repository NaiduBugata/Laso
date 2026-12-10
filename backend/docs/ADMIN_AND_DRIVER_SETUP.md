# LaSO Shared Backend, Admin Web & Admin Mobile Operations Guide

## 1. Shared Platform Architecture
- **Shared Backend (`backend/`)**: NestJS + Fastify + MongoDB Atlas (`laso_dev`) + Redis + BullMQ + Socket.IO (`Ed25519` JWT + rotating opaque refresh tokens + `Argon2id` admin passwords + TOTP MFA).
- **Consumer App (`com.laso.consumer`)**: Existing Rider frontend in repository root — preserved completely unmodified.
- **Admin Web Portal (`admin-web/`)**: React + TypeScript + Vite (`#0B2B57` navy / `#087A3E` green branding, 26-screen collapsible sidebar, dark/light themes, real-time `admin:ops` Socket.IO updates).
- **Admin Android App (`admin-mobile/`)**: React Native + Expo (`com.laso.admin`), independent Android package coexisting alongside `com.laso.consumer`, 5 bottom tabs (`Dashboard`, `Operations`, `Approvals`, `Finance`, `More`), 6 languages (`en`, `dz`, `ne`, `hi`, `bn`, `te`), dark/light mode, Expo SecureStore token persistence.

## 2. Bootstrapping a Super Administrator (No Hardcoded Credentials)
Never store administrator passwords cleanly in source control. Bootstrap via runtime environment variables:

```powershell
Set-Location backend
$env:ADMIN_BOOTSTRAP_EMAIL="ops-admin@example.com"
$env:ADMIN_BOOTSTRAP_PASSWORD="<min-12-char-strong-password>"
$env:ADMIN_BOOTSTRAP_NAME="Operations Lead"
npm run admin:bootstrap
```

Additional role-scoped administrators (`ops_dispatch`, `kyc_reviewer`, `finance`, `support`, `read_only`) can be created via `POST /api/v1/admin/admin-users` from a `super_admin` session (or the Admin Users screen).

## 3. Starting Services Locally

1. **Redis** (WSL Ubuntu): `wsl -d Ubuntu -- bash -lc "service redis-server start"`
2. **Backend API & BullMQ Worker** (`http://127.0.0.1:3000`):
   ```powershell
   Set-Location backend
   node dist/main
   # In a separate terminal:
   node dist/workers/worker.main.js
   ```
3. **Admin Web Portal** (`http://127.0.0.1:5173`):
   ```powershell
   Set-Location admin-web
   npm run dev
   ```
4. **Admin Android App (`com.laso.admin`)**:
   ```powershell
   # Ensure emulator-5554 has reverse ports for Backend (3000) and Admin Metro (8082):
   adb reverse tcp:3000 tcp:3000
   adb reverse tcp:8082 tcp:8082
   # Start Admin Metro on port 8082 (keeps Rider Metro on 8081 untouched):
   Set-Location admin-mobile
   npx expo start --port 8082
   ```

## 4. Test Suites
- **Backend Unit, Integration, Concurrency & Security**: `Set-Location backend; npm test`
- **Admin Web Browser E2E (Playwright)**: `Set-Location admin-web; npx playwright test` (provide QA test account via `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD`, `QA_ADMIN_TOTP_SECRET` environment variables).
- **Admin Mobile Typecheck**: `Set-Location admin-mobile; npx tsc --noEmit`

## 5. External Services & Google Maps Server Security
Development & automated testing run safely with `SMS_PROVIDER=test`, `TEST_OTP_MODE=true`, `PAYMENT_PROVIDER=sandbox`, `MAPS_PROVIDER=fallback`, `ROUTES_PROVIDER=fallback`, and `STORAGE_PROVIDER=local`.

When activating live **Google Maps Platform APIs** on the backend:
1. Keep `GOOGLE_MAPS_SERVER_API_KEY` strictly inside `backend/.env` (never place it in `EXPO_PUBLIC_*` or frontend bundles, and do not reuse the Android Maps SDK key).
2. In Google Cloud Console, restrict the server key by:
   - **Application restrictions**: Backend server IP addresses (`IP addresses` restriction).
   - **API restrictions**: Enable only **Places API (New)**, **Geocoding API**, and **Routes API** (which covers `computeRoutes` and `computeRouteMatrix`).
3. Configure cost & safety guards in `backend/.env`: `MAPS_PROVIDER=google`, `ROUTES_PROVIDER=google`, `GOOGLE_MAPS_REGION=BT`, `GOOGLE_MAPS_LANGUAGE=en`, `GOOGLE_MAPS_TRAFFIC_AWARE=false` (set `true` only when authorized for traffic pricing), `GOOGLE_MAPS_DAILY_QUOTA_LIMIT=5000`, `GOOGLE_MAPS_USER_RPM_LIMIT=30`, `GOOGLE_MAPS_SHORTLIST_LIMIT=5`, and `MAPS_ALLOW_FALLBACK_ON_ERROR=true` (set `false` in strict production).
