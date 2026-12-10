# LASO Documentation

LASO runs rides and other non-authentication features in local simulation mode. The former KTS backend, URL, and socket guides are historical references only; their endpoints are not used by the LASO app.

## Current implementation

- [Local simulation service](../src/services/simulation/LocalSimulationService.ts) — demo rides, driver timeline, fares, wallet, notifications, and support data.
- [Simulation runtime boundary](../src/services/simulation/runtime.ts) — identifies real authentication endpoints; other APIs are handled locally.
- [API service](../config/apiService.ts) — routes non-authentication requests to the local simulator; standard login and OTP require an approved HTTPS URL, while the internal release build enables local-only demo auth.
- [Real map renderer](../src/components/RealMapView.tsx) — shared native map display with an explicit missing-key state.
- [Map integration](./REAL_MAP_INTEGRATION.md) — real geography versus simulated ride boundary.
- [Map provider setup](./MAP_PROVIDER_SETUP.md) — restricted SDK key, routing proxy, billing, and troubleshooting.
- [Map testing guide](./MAP_TESTING_GUIDE.md) — validation checklist and actual run status.
- [Demo wallet](../Screens/WalletScreen/index.tsx) — local balance and transactions; demo credits do not move real funds.
- [Expo configuration](../app.config.ts) — LASO application identity, permissions, and simulation mode.
- [Android release build](../scripts/assemble.ts) — standalone release APK build.

## Authentication blocker

No approved LASO authentication endpoint is configured in this checkout. Standard-mode login and OTP cannot be verified until `EXPO_PUBLIC_LASO_AUTH_API_URL` is set to the approved HTTPS endpoint. The internal demo build instead accepts non-empty login and OTP values on-device and sends no authentication requests.

## Validation

Run `npx tsc --noEmit` for the TypeScript check and `npm run assemble:laso` to build the standalone Android APK at `release/LASO-Consumer-Demo-v1.0.apk`. The generated APK uses debug signing unless LASO signing environment variables are configured.
