# 07 — Security Audit & Production Readiness Assessment

> **Confidentiality Notice**: No plaintext API keys, keystores, or credentials from local environment files are included in this report. Only variable identifiers and structural findings are documented.

---

## 1. Critical Code-Level Vulnerabilities (`VERIFIED`)

| ID | Severity | Location (`VERIFIED`) | Finding & Exploit Impact | Required Remediation (`PROPOSED`) |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **CRITICAL** | [LocalAuthenticationProvider.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalAuthenticationProvider.ts#L15-L40) | `verify()` accepts **any non-empty verification code** without validating an OTP, expiry, or rate limit. Complete authentication bypass. | Enforce server-generated 6-digit hashed OTP (`otp_challenges`), 5-min TTL, max 5 attempts, per-phone/IP rate limits. |
| **SEC-02** | **CRITICAL** | [authSlice.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/redux/slice/authSlice.tsx), [RootNavigator.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/routes/Navigators/RootNavigator.tsx) | `startDemoSession` (`token: null, demoMode: true`) unlocks the entire authenticated navigation stack solely via local Redux state. | Remove `demoMode` bypass from release builds; verify short-lived signed JWT on every HTTP request and Socket handshake. |
| **SEC-03** | **CRITICAL** | [LocalSimulationService.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/simulation/LocalSimulationService.ts) | Client owns wallet balances, promo rules (`"LASO"` substring check), Ride Pass activation/expiry, rewards, fare quotes, and auto-completion (`10s`). | Move 100% of pricing, promos, wallet balances, and ride state transitions server-side with ACID DB locks and signed fare quotes. |
| **SEC-04** | **HIGH** | `.env.development`, [assemble.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/scripts/assemble.ts#L15), [AndroidManifest.xml](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/src/main/AndroidManifest.xml#L33) | Plaintext `EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY` resides in `.env.development` and is embedded into the Android manifest. Quota/billing theft risk if unrestricted. | Restrict Maps SDK key strictly to SHA-1/package `com.laso.consumer` in GCP Console, rotate existing dev key, and proxy Places/Directions/Geocoding through the backend. |
| **SEC-05** | **HIGH** | [mmkvStorage.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/config/storage/mmkvStorage.ts#L1-L166), [AndroidManifest.xml](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/src/main/AndroidManifest.xml#L32) | MMKV (`laso-app-storage`) uses no encryption key (`encryptionKey` omitted) for all 14 Redux slices (tokens, PII, chat, locations), and `android:allowBackup="true"` exposes app data to ADB/cloud backups. | Store auth tokens in `expo-secure-store`, encrypt MMKV with hardware-backed key, and set `android:allowBackup="false"`. |
| **SEC-06** | **HIGH** | [SocketConnectionDebugger.tsx](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/components/SocketConnectionDebugger.tsx#L69), [RideEventHandler.ts](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/src/services/events/handlers/RideEventHandler.ts) | Sensitive token previews and ride start OTPs (`otp: "4826"`) are logged via `Logger.log`. Debug components (`ChatDebugComponent`, `SocketEventMonitor`) exist in source. | Strip PII/tokens/OTPs from logs in production; wrap or remove all debuggers behind `if (__DEV__)` or build-time exclusion. |
| **SEC-07** | **HIGH** | [android/app/build.gradle](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/android/app/build.gradle#L159-L162) | `release` build type falls back to `signingConfigs.debug` when `LASO_SIGNING_STORE_FILE` is unset, and `minifyEnabled` (Proguard/R8) defaults to `false`. | Enforce CI failure if release keystore missing; enable R8 minification & resource shrinking for Play Store releases. |
| **SEC-08** | **MEDIUM** | [AcceptTermsScreen](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/Screens/AcceptTermsScreen/index.tsx), [DriverProfile](file:///c:/Users/HP/OneDrive/%E7%94%BB%E5%83%8F/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/Internship/Laso/Screens/RideScreen/components/DriverProfile.tsx) | Terms/Privacy links show alert stubs with no audit trail; no phone masking / VoIP relay architecture yet (raw phone numbers would leak if `tel:` wired directly). | Host legal policy pages over HTTPS, persist `user_consents`, and implement Twilio/SIP masked number calling between rider and driver. |

---

## 2. Required Backend Security Controls (`PROPOSED`)

### 2.1 Authentication, Tokens & Session Security
- **JWT Signing**: Asymmetric **EdDSA / RS256** (`15m` access token TTL) so future independent services can verify tokens via JWKS without sharing signing secrets.
- **Refresh Token Rotation & Reuse Detection**: Opaque 256-bit tokens stored as SHA-256 hashes in `user_sessions`. Reusing an already rotated refresh token invalidates the entire token family (`revoke_reason: 'token_reuse_suspected'`).
- **OTP Defense-in-Depth**: Constant-time hash comparison, sliding-window rate limits (Redis: 3 SMS/10m per phone, 10 SMS/hr per IP), CAPTCHA/Play Integrity / App Attest challenge after suspicious bursts.

### 2.2 Authorization (BOLA / IDOR Prevention) & Webhook Integrity
- **Strict Ownership Middleware**: Every `GET /rides/:id`, `POST /rides/:id/cancel`, `GET /parcels/:id`, and Socket.IO `ride:subscribe` checks `ride.user_id === req.user.id` (for consumers) or `ride.driver_id === req.driver.id` (for drivers).
- **Sensitive Field Redaction**: `start_otp` is **never returned** in Driver APIs or `GET /geo/nearby-drivers` (which must return anonymized coordinates rounded/jittered slightly without `phone` or `plate_number` until matched).
- **Payment Webhooks**: Require provider HMAC/RSA signature verification (`X-Razorpay-Signature`, `Stripe-Signature`, or bank-specific signature), timestamp tolerance (`<= 300s`), and `UNIQUE(gateway_payment_id)` idempotency.

### 2.3 API Abuse, Transport & Data Privacy
- **Transport**: Enforce TLS 1.2/1.3, HSTS, strict CORS allowlists (Admin web origin only), request body limits (`<= 1MB`, S3 pre-signed URLs for files).
- **SQLi / Mass Assignment**: Parameterized SQL/ORM queries + strict Zod/DTO whitelisting (`forbidNonWhitelisted: true`).
- **Location & Contact Privacy**:
  - Store GPS trails (`driver_location_history`) partitioned with **90-day retention** unless linked to an active safety/insurance/claim incident.
  - `SelectContactScreen` must only upload **explicitly selected** emergency contacts — never harvest the user's full phonebook.
  - Support self-service **Account Deletion (`DELETE /api/v1/users/me`)**: anonymize `users` PII while preserving immutable tax/financial `wallet_transactions` references for statutory retention.

---

## 3. Production Readiness & External Dependencies Checklist

| Area | Status Today (`VERIFIED`) | Production Gate Before Launch (`PROPOSED`) |
| :--- | :--- | :--- |
| **Crash & Perf Telemetry** | `crashReporting.ts` & `performanceMonitor.ts` log locally only | Integrate Sentry (DSN via EAS secrets, upload source maps in release builds) & OpenTelemetry on backend |
| **Automated Testing** | **0 test files** in repository | Unit tests for pricing/state-machine (>= 85% coverage), Supertest + Testcontainers integration tests, WebSocket dispatch concurrency tests |
| **Maps & Keys** | Unproxied device `expo-location` + `.env.development` key | Rotate Android Maps key, add SHA-1 restriction, deploy server-side Maps proxy with budget alerts |
| **Legal & Play Store Compliance** | Alert stubs in `AcceptTermsScreen`, `allowBackup="true"` | Published Privacy Policy, Data Safety disclosures (Location, Contacts, Photos, Phone), Account Deletion URL, production Android signing keystore |
| **SMS & Payment Gateways** | None integrated | Signed contracts & sandbox->prod credentials for Bhutan/regional SMS + payment rails (RMA/BOBL/BNB/Razorpay) |
| **CI/CD Pipeline** | Manual `scripts/assemble.ts` (`demo`) | GitHub Actions lint -> typecheck -> test -> migration dry-run -> staging deploy -> EAS production APK/AAB |
