# Map testing guide

Run static checks from the project root:

```cmd
npx tsc --noEmit
npx expo config --type public
npm ls react-native-maps --depth=0
```

After adding an authorized key, use a running Android emulator/device, start Metro on port 8082, and rebuild the native app. Use emulator extended controls to set different GPS locations.

## Verification checklist

| Test | Expected result |
| --- | --- |
| Real map rendering | Google roads, labels, buildings, and points of interest render; no local road drawing is used. |
| Missing/invalid map key | Setup/error state is explicit; app does not silently show a fake map. |
| Foreground location | Picker requests foreground permission when opened, displays a device location when granted, and does not request background access. |
| Denied permission / disabled GPS | Previously selected coordinate is retained when valid; otherwise Hyderabad is labeled as a default map area and not as GPS. |
| Map selection | Panning updates the center-pin coordinate after movement settles; latitude/longitude range is checked before confirmation. |
| Reverse geocoding | A platform result is displayed, or the UI says the address is unavailable and gives the selected coordinates. |
| Search | Platform geocoder results are debounced and stale responses ignored. This is not a guaranteed Places/autocomplete service. |
| Road routing | With a configured authorized proxy, validated road geometry, distance, and duration are displayed. |
| Routing fallback | With no proxy or a proxy error, Haversine distance is labeled approximate and its map line is dashed. |
| Ride and driver flow | Ride operations stay in the local simulator; visible demo maps identify simulated drivers. |
| Payments and history | Wallet, payment, ride history, and completion remain local simulations. |
| Network isolation | Inspect app/proxy traffic: map tiles/platform geocoding and optional map-only route proxy only; no KTS production ride, dispatch, payment, or emergency request. |
| Navigation and regression | Exercise pickup, destination, request, waiting, active ride, history, wallet, and settings; no navigation-context crash. |
| Android build and launch | `npx expo run:android --port 8082` builds, installs, launches, and connects to Metro. |

## Results for this checkout

| Check | Result | Evidence / blocker |
| --- | --- | --- |
| TypeScript | PASS | `npx tsc --noEmit` completed successfully. |
| Expo config | PASS | `npx expo config --type public` resolved SDK 53 and `com.laso.consumer`; real maps are enabled and an Android map key is configured. Routing proxy remains disabled. |
| Dependency | PASS | `react-native-maps@1.20.1` is installed and matches the existing Expo SDK 53-compatible manifest version. |
| Android debug build | PASS | A prior `:app:assembleDebug` completed and produced `android/app/build/outputs/apk/debug/app-debug.apk`; no native rebuild was needed for the TypeScript changes. |
| Android install/launch | PASS | `emulator-5554` was connected, the app was installed and launched, and Metro was reachable through port 8083. |
| Map search and refinement | PASS | Hyderabad and Guntur searches returned results; selecting a result and dragging the map updated the resolved location. Confirming from the location form did not submit a ride. |
| Pre-ride location editing | PARTIAL | Pickup/destination edit controls appeared and the destination picker opened. The edited address, route, and fare refresh were not fully verified end-to-end; a request-data synchronization guard was added and type-checked. |
| Routing | PARTIAL | The routing proxy is disabled, so road routing is unavailable and the approximate straight-line fallback remains in use. |
| Ride submission | NOT SUBMITTED | No ride request was intentionally completed during location-picker testing. |

Record device model, app build, signing SHA-1 restriction, selected test coordinates (avoid publishing personal coordinates), and screenshots when performing live verification. Test at least a major Indian city, a small town, and a rural location. Do not report a PASS unless the behavior was observed on-device.
