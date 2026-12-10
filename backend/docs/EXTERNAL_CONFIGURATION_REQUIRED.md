# External Service & Commercial Configuration Required for Live Production

This file separates **implemented backend logic** from **external credentials and commercial approvals** required before switching individual adapters from local/sandbox/fallback mode to live production.

| Integration | Code Status | Current Mode / Fallback | Required External Credentials / Approvals |
| :--- | :--- | :--- | :--- |
| **MongoDB Atlas** | Implemented & verified | Connected (`laso_dev`, replica set ACID txns verified) | Dedicated production MongoDB Atlas cluster URI, IP allowlist, backup schedule |
| **Redis & BullMQ** | Implemented (`RedisService` + BullMQ queues) | `REDIS_URL=redis://127.0.0.1:6379` (WSL `redis-server` listens inside WSL loopback; host Windows process runs in safe degraded mode when TCP `127.0.0.1:6379` is closed) | Managed Redis cluster TLS URL (`rediss://...`) for staging/production, or WSL port/bind exposure for local full-Redis testing |
| **SMTP & Outstation Ads Placements** | Template sanitizer & ad approval backend implemented | `SMTP_HOST` unset (safe preview only); `OutstationAd` documents explicitly return `riderPlacementSupported: false` | Verified SMTP/SES host for outbound emails; authorized Rider app home/banner placement contract before enabling live ad placements |
| **Subscription Payment Settlement** | Immutable sandbox purchase & minor-unit invoice breakdown implemented | `POST /api/v1/admin/subscriptions/sandbox-purchase` (non-production sandbox only) | Commercial tax config & live gateway merchant credentials before enabling real driver subscription billing |
| **SMS / OTP Delivery** | Implemented (`SmsProviderService`) | `SMS_PROVIDER=test` (in-memory test outbox; disabled in prod) | Live SMS gateway API key & approved sender ID (Bhutan Telecom / TashiCell / Twilio / MSG91) |
| **Google Maps Places & Routes** | Implemented (`MapsProviderService`) | `MAPS_PROVIDER=fallback` (20 Bhutan POIs + Haversine route approx) | Dedicated server-restricted `GOOGLE_MAPS_SERVER_API_KEY` with Places, Directions & Geocoding APIs enabled (do NOT reuse Android key) |
| **Payment Gateways** | Implemented (`PaymentProviderService` + HMAC webhook verification) | `PAYMENT_PROVIDER=sandbox` (blocked in `NODE_ENV=production`) | Signed merchant accounts & webhook secrets for Bhutan gateways (`RMA` / `BOBL` / `BNB`) or regional (`Razorpay` / `Stripe`) |
| **Object Storage (S3/R2)** | Implemented (`StorageProviderService`) | `STORAGE_PROVIDER=local` | S3/R2 bucket, region, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` (or MinIO in Compose) |
| **Push Notifications (FCM/APNs)** | Hooked (`PushNotificationProvider`) | `skipped` when `FIREBASE_CREDENTIALS_PATH` unset | Firebase Admin service account JSON & APNs keys |
| **Masked Voice Calling** | Hooked (`CallingProviderService`) | `CALLING_PROVIDER=disabled` | Twilio Proxy / SIP masked calling credentials |
| **Transactional Email (SMTP/SES)** | Hooked (`EmailProviderService`) | `unconfigured` when `SMTP_HOST` unset | Verified SMTP/SES host, credentials & domain SPF/DKIM |
| **Legal Policy URLs** | Served dynamically via `/api/v1/config/bootstrap` | `legalDocumentsConfigured: false` | Published HTTPS URLs for Terms, Privacy Policy, Data Safety & Refund Policy |
| **Commercial Tariffs & Categories** | Schema & engine complete | Development Bhutan seed rules (`BTN`); `Pool`/`Rental`/`Outstation`/`Tempo`/`Corporate` flagged `coming_soon`/`disabled` | Approved commercial pricing tables, GST/tax rates, driver commission %, and RSTA KYC document rules per country |
