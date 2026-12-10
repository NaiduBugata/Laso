# LASSO Driver Architecture

## Application layers

- `App.tsx` loads fonts and renders `src/DriverApp.tsx`.
- `src/DriverApp.tsx` owns the demo session, tab navigation, transient UI messages, and service action orchestration.
- `src/screens/` contains login, onboarding, dashboard, ride management, earnings, profile, notifications, and support views.
- `src/components/` contains reusable themed controls, the offline map, and incoming-request presentation.
- `src/simulation/DriverSimulationService.ts` owns deterministic fixtures, state transitions, compatibility mapping, latency, scenario failures, calculations, and persistence.
- `src/simulation/types.ts` defines the driver, document, transaction, and shared ride contracts.
- `src/theme/tokens.ts` defines the official LaSO navy-and-green palette and light/dark semantic tokens.
- `src/localization/` provides English, Telugu, Hindi, Tamil, and Kannada translations plus locale-aware formatting.

## Authentication and private data

No authorized driver authentication endpoint was provided. The local demo login code is explicitly labeled as simulated and never sends an SMS or creates a real authenticated session. Demo document cards use generated sample previews; the app does not open a file picker, store real IDs, or transmit documents or banking details.

The Android manifest excludes location, contacts, camera, SMS, notifications, storage, and overlay permissions. `INTERNET` remains for Metro in development builds, but no application service code issues HTTP or socket requests.

## Ride state machine

The local ride state machine progresses only through valid transitions:

`requested (12) -> accepted (14) -> arrived (15) -> in_progress (16) -> payment_pending -> completed (18)`

Requests can also be rejected, cancelled, expired, or marked no-show using driver cancellation status `11`. Starting requires the shared demo ride OTP `4826`. Completion produces a local payment confirmation, commission, driver earning, wallet transaction, and passenger rating record.

## Persistence, errors, and scenarios

AsyncStorage stores local demo state under an app-specific key. Storage parse/write failures are surfaced to the UI with a recovery action. Configurable local latency and deterministic no-request/error scenarios are available in developer settings. The simulator makes no network requests.

## Optional integration boundary

Ride fixtures include compatible IDs, coordinate order, fare, OTP, passenger/driver fields, timestamps, and User App status numbers. A local adapter can serialize a ride event for future development. It is not a socket, server, file bridge, or cross-app synchronization mechanism; the two installed apps remain independent.

Release signing is configured by `plugins/withReleaseSigning.js`. It reads the four `LASSO_ANDROID_*` keystore environment variables during Gradle configuration; without all four it uses the standard debug key for internal testing only.
