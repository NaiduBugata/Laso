# LaSO Driver Stakeholder Handoff

## Presentation scope

LaSO Driver is an independent Android/Expo driver-side presentation app. The User App is not included in this project and does not exchange bookings or status updates with this app.

## Simulated operations

The following workflows use deterministic local data and device storage only:

- Driver login code, profile and registration status.
- Document preview and verification outcomes.
- Availability, passenger details, ride requests, route progress, ETA, and ride history.
- Earnings, deductions, incentives, wallet balance, payment confirmation, payout requests, and CSV statements.
- Notifications, support requests, and safety actions.

These are not real authentication, identity verification, dispatch, live navigation, financial transactions, support submissions, or emergency-service calls. Do not enter real personal, identity, or banking information. The safety screen explains that it cannot contact emergency services or share location.

## Account preferences

Account & settings supports persisted System/Light/Dark appearance and English, Telugu, Hindi, Tamil, and Kannada across the application. Language selection is persisted on this device and updates visible interface copy, numeric, currency, and date formatting. Older saved `"English"` and `"Hindi"` preferences are migrated to the corresponding locale codes when the app loads.

Development-only simulation controls are available from the React Native developer menu in debug builds. They are kept outside the driver's Account & settings and standard tab navigation, and are not included in release builds.

## Build and identity

- Android application ID: `com.laso.driver`.
- Version: read at runtime from the Expo application configuration.
- Release APK output: `android\app\build\outputs\apk\release\app-release.apk`.
- The default release signing fallback is debug signing and is only suitable for internal testing.

## Integration boundary

The project has no live backend, User App synchronization, payment gateway, map API key, or external safety/support provider. A future integration requires an approved API contract, authorization and privacy review, secure configuration, and end-to-end testing before any UI can represent external service activity.
