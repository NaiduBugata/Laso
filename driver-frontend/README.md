# LaSO Driver

Independent driver-side Expo application for offline stakeholder demonstrations. It uses the LaSO brand and compatible ride status codes, but it does not connect to or synchronize with the User App.

## Prerequisites

- Node.js 20 LTS or newer and npm.
- JDK 17.
- Android Studio with Android SDK Platform 35 and Build Tools 35.0.0.
- Android emulator or device. The native project is generated with Expo prebuild.

The project targets Expo SDK 53, React Native 0.79.2, React 19, and TypeScript 5.8. The User App is not a dependency and is not modified by Driver App commands.

## Install

```cmd
npm ci
npx expo prebuild --platform android
```

## Development (Metro 8083)

Start Metro:

```cmd
npm run start:dev
```

In another terminal, build and install the debug app:

```cmd
npm run android:dev
```

The Driver App uses port 8083; the User App's port 8082 remains independent.

## Demo behavior and security boundary

The login screen clearly labels its local OTP as a demo code. No SMS, authentication request, identity document, bank detail, ride, location, notification, payment, or emergency request is sent to a service. Registration documents are sample previews only. Do not enter real identity or banking data.

The app does not request device location, contacts, camera, SMS, push-notification, or storage permissions. Its map, driver position, messages, notifications, and emergency controls are local demonstrations. Android retains the `INTERNET` permission for the React Native development server; the app source makes no API, socket, Firebase, or payment-gateway requests.

Ride requests are generated from deterministic local fixtures. Ride IDs use the `LaSO-DEMO-` prefix; user-compatible status values are `12` requested, `14` accepted, `15` arrived, `16` in progress, and `18` completed. The trip OTP matches the presentation simulation value (`4826`). This compatibility describes data shape only: there is no cross-application synchronization or shared backend.

Local simulation data is persisted with AsyncStorage. In development builds, the React Native developer menu includes a LaSO Driver tools item for adjusting simulated latency, choosing request scenarios, and previewing queued events; these controls are not part of driver navigation or release builds. No Firebase, Google Maps key, backend host, or payment gateway is required.

## Account and settings

The Account & settings screen groups driver profile, vehicle details, registration documents, notifications, appearance, language, support, safety information, and session controls. English, Telugu, Hindi, Tamil, and Kannada are available; the selected language is persisted on this device and shared throughout the application. Theme choices are System, Light, and Dark. Version text comes from the Expo application configuration.

Localization resources are in `src/localization/locales/`. Keep the same keys and `{placeholder}` names in every locale. Add a key to `en.json`, then translate it in `te.json`, `hi.json`, `ta.json`, and `kn.json`. The provider in `src/localization/index.tsx` owns locale selection, text interpolation, and localized number, currency, and date formatting. Run `npm run check:locales` to verify key and placeholder parity, and `npm run typecheck` to check call sites.

The official LaSO wordmark supplied for the Driver App is used in the sign-in screen, splash screen, and launcher assets. Update the source artwork in `assets/brand/laso-logo.png` and regenerate the Expo and Android launcher derivatives together when the brand asset changes.

Support requests, safety controls, identity/document review, and all transaction or payout details remain local simulations. Review [`docs/STAKEHOLDER_HANDOFF.md`](./docs/STAKEHOLDER_HANDOFF.md) before presenting operational flows.

## Standalone Android builds

Generate an installable release APK:

```cmd
npm run android:release
```

The APK is at `android\app\build\outputs\apk\release\app-release.apk`. Without a configured signing key the release uses Android's debug signing key and is for internal testing only.

Build an Android App Bundle:

```cmd
npm run bundle:android
```

For an independently signed internal build, set these variables in the same CMD window before building. Keep the keystore outside this project and use locally protected or CI-managed secrets:

```cmd
set "LASSO_ANDROID_KEYSTORE_FILE=C:\secure\lasso-driver-release.jks"
set "LASSO_ANDROID_KEYSTORE_PASSWORD=<keystore-password>"
set "LASSO_ANDROID_KEY_ALIAS=<key-alias>"
set "LASSO_ANDROID_KEY_PASSWORD=<key-password>"
npm run android:release
```

The Expo config plugin applies these environment variables to the release signing configuration during prebuild. If all four are not set, Gradle intentionally uses the debug key; never distribute that fallback APK.

## Checks and documents

```cmd
npm run check:locales
npm run typecheck
```

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) describes the simulation boundary and data flow.
- [`docs/FEATURE_MATRIX.md`](./docs/FEATURE_MATRIX.md) records implemented and validated features.
- [`docs/IMPLEMENTATION_REPORT.md`](./docs/IMPLEMENTATION_REPORT.md) records the LaSO design migration and release verification.
