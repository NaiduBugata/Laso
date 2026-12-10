# LASO Consumer

LASO 1.0.0 is an Expo SDK 53 / React Native 0.79.6 ride-booking demonstration. Rides and non-authentication features run in a local simulation; map tiles, foreground GPS, and device geocoding use real geographic services. Real login and SMS OTP remain a separate, HTTPS-only backend integration.

## Architecture

- `App.tsx` starts the app and global providers.
- `routes/` and `navigation/` contain the root, authentication, and app navigation.
- `Screens/` contains onboarding, authentication, ride booking, history, wallet, profile, and support screens.
- `src/services/simulation/LocalSimulationService.ts` provides deterministic local places, fares, drivers, ride transitions, wallet transactions, notifications, and support data.
- `config/apiService.ts` routes non-authentication requests to the local simulator. Only `consumer/send_otp` and `consumer/login` can use the configured authentication API; unconfigured HTTPS auth fails explicitly.
- `redux/`, `hooks/`, and `config/storage/` hold app state, device integrations, and local persistence.
- `src/components/RealMapView.tsx` and `src/services/maps/` provide the shared real-map, device-geocoding, and optional map-only routing architecture.
- `assets/` and `locales/` contain app media, fonts, and translations.
- `android/` contains the Android native project. Expo configuration is in `app.config.ts`.

The ride simulation does not require a ride backend, payment gateway, or Metro for a release APK. A restricted Google Maps Android SDK key is required to render real maps; without it, map screens show setup instructions instead of simulated geography. Simulated rides, drivers, payments, and wallet credits are demonstrations only; they do not represent real services or money.

## Prerequisites

- Node.js 20 LTS and npm.
- JDK 17.
- Android Studio with Android SDK Platform 35 and Build Tools 35.0.0, plus an emulator or Android device.
- Windows users can use the checked-in Gradle wrapper; Gradle 8.10.2 is configured by the project.

## Install and configure

```cmd
npm ci
if not exist .env.development copy .env.example .env.development
```

Add the restricted `EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY` to `.env.development` to enable real Android maps. Map keys must be restricted to `com.laso.consumer`, the relevant signing-certificate SHA-1, and Maps SDK for Android. Do not overwrite an existing local `.env.development`. To enable real authentication, set `EXPO_PUBLIC_LASO_AUTH_API_URL` to the approved HTTPS authentication base URL. Never commit credentials or signing passwords.

## Development

Start Metro on port 8082:

```cmd
npm run start:dev
```

Build and launch the Android development app using that port:

```cmd
npm run android:dev -- --port 8082
```

The onboarding or login screen offers **Explore LASO Demo** for the unauthenticated local simulation. Real OTP is not simulated or bypassed.

Changing the map key or native map configuration requires a native Android rebuild; a Metro reload alone is insufficient. Real road routing is disabled unless an authorized HTTPS map-only proxy is explicitly configured. The app otherwise shows a dashed, clearly labeled straight-line distance.

## Standalone Android builds

Build an offline standalone release APK for internal testing:

```cmd
npm run assemble:laso
```

The APK is written to `android/app/build/outputs/apk/release/`. It is debug-signed when no LASO release keystore variables are supplied and is not suitable for public distribution in that state.

Build an Android App Bundle:

```cmd
npm run bundle:laso
```

For a distributable signed build, provide `LASO_SIGNING_STORE_FILE`, `LASO_SIGNING_KEY_ALIAS`, `LASO_SIGNING_STORE_PASSWORD`, and `LASO_SIGNING_KEY_PASSWORD` through a secure local environment or CI secret store before running the build command. Do not put keystores or signing values in the repository.

## Environment template

`.env.example` documents optional authentication, restricted client-side map keys, and opt-in map-only routing. Local `.env*` files are ignored by Git; do not place private server credentials in `EXPO_PUBLIC_*` variables.

## Validation and further documentation

Run the TypeScript check with `npx tsc --noEmit`. See [docs/README.md](./docs/README.md), [docs/REAL_MAP_INTEGRATION.md](./docs/REAL_MAP_INTEGRATION.md), [docs/MAP_PROVIDER_SETUP.md](./docs/MAP_PROVIDER_SETUP.md), and [docs/MAP_TESTING_GUIDE.md](./docs/MAP_TESTING_GUIDE.md) for map boundaries, credential setup, and test results.
