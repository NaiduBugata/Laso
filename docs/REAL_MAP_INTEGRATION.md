# Real map integration

LASO now uses a shared native Google Maps renderer for its ride and location-picker screens. Map tiles and device location are real; ride operations remain local simulations.

## Architecture

- `src/components/RealMapView.tsx` is the shared Android/iOS map renderer, marker/polyline layer, picker pin, loading state, and missing-credential state.
- `src/services/maps/mapTypes.ts` defines coordinate, location, region, route, and coordinate validation types.
- `src/services/maps/mapConfig.ts` exposes whether the relevant platform map key is configured without exposing its value to JavaScript.
- `src/services/maps/locationService.ts` handles foreground GPS, device reverse/forward geocoding, and Haversine distance. Location values stay on-device.
- `src/services/maps/routingService.ts` calls only an explicitly configured HTTPS map-routing proxy. No proxy means the UI shows a dashed straight-line Haversine estimate.
- `Screens/SelectOnMapScreen/index.tsx` selects and reverse-geocodes a map center. `RideSearchScreen` and `ChangeDestinationScreen` use the platform geocoder instead of the local simulator's fabricated address suggestions.
- `RequestRideScreen`, `RideSearchWaitingScreen`, and `RideScreen` use the same renderer and coordinate ordering (`[latitude, longitude]` in the existing ride model).

Google Maps for Android requires a valid restricted SDK key. Until it is configured and the native application is rebuilt, map screens show setup instructions rather than a simulated map. No key was present in the local environment during this implementation.

## Real and simulated boundary

Real: Google map tiles, foreground device GPS, platform forward/reverse geocoding, selected coordinates, and Haversine distance. Platform geocoding availability and result quality depend on the Android/iOS device; it is not a guaranteed Places autocomplete service.

Optional: road-route geometry, only through a secured map-only HTTPS routing proxy matching the contract in [MAP_PROVIDER_SETUP.md](./MAP_PROVIDER_SETUP.md). Without it, the route is explicitly labeled as approximate and rendered dashed.

Simulated: driver supply and locations, ride acceptance/progression/cancellation/completion, vehicle availability, fare/payment/wallet/history, notifications, and emergency/support demonstrations. Confirmed coordinates are passed only into the existing local ride simulation; the new map, geocoding, and optional routing integrations do not call production ride endpoints. The ride simulation remains controlled by `src/services/simulation/runtime.ts`.

## Privacy

Only foreground location permission is requested by the picker. No background permission is added. Location and search coordinates are not written to diagnostic logs or sent to the ride simulator. Device geocoding uses the platform geocoder; consult the OS/provider terms and privacy disclosures for its network behavior.

Google SDK keys are visible in the installed application and must be restricted to the app identity and Maps SDK. Never put server-side Places/Routes credentials, signing passwords, or service-account files in Expo public variables.

## Run and rebuild

Add the Android key to the ignored local `.env.development` file, then restart Metro and rebuild the native app:

```cmd
npm run start:dev
npx expo run:android --port 8082
```

See [MAP_PROVIDER_SETUP.md](./MAP_PROVIDER_SETUP.md) for credentials and [MAP_TESTING_GUIDE.md](./MAP_TESTING_GUIDE.md) for verification. A fresh key, real tile rendering, GPS behavior, and provider results require an authorized key and a running Android emulator/device; they cannot be claimed from TypeScript checks alone.
