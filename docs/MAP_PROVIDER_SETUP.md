# Map provider setup

## Google Maps Android SDK

1. In an organization-approved Google Cloud project, enable **Maps SDK for Android** and review the current billing, quota, and terms requirements. Do not create a billing account or paid resource without the project owner's approval.
2. Create a dedicated Android API key. Under **Application restrictions**, select Android apps and add:
   - Package: `com.laso.consumer`
   - SHA-1: the fingerprint for each signing certificate used (debug and release are different).
3. Under **API restrictions**, allow only **Maps SDK for Android** for this key. Do not reuse a server key, Places key, Routes key, or authentication key.
4. Get the debug signing fingerprint from the project root:

   ```cmd
   keytool -list -v -alias androiddebugkey -keystore android\app\debug.keystore -storepass android
   ```

   Or use the configured Gradle signing report:

   ```cmd
   cd android
   gradlew.bat :app:signingReport
   ```

   Restrict a release key using the release signing certificate fingerprint as well. Never print or share signing passwords.
5. Add the Android SDK key to the ignored local `.env.development` file (do not overwrite existing authentication configuration):

   ```dotenv
   EXPO_PUBLIC_LASO_ENABLE_REAL_MAPS=true
   EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY=your-restricted-android-sdk-key
   EXPO_PUBLIC_LASO_ENABLE_REAL_ROUTING=false
   EXPO_PUBLIC_LASO_SIMULATION_MODE=true
   ```

   The key is necessarily present in the native client. It is not a private secret, but restrictions and quotas are essential. `app.config.ts` injects it into the Expo Android config, and `android/app/build.gradle` supplies the manifest placeholder for the checked-in native project.
6. Restart Metro and rebuild/reinstall the native app after changing the key:

   ```cmd
   npm run start:dev
   npx expo run:android --port 8082
   ```

   A JavaScript reload alone cannot change the manifest key.

## iOS (optional)

If building iOS, configure a separate `EXPO_PUBLIC_LASO_GOOGLE_MAPS_IOS_KEY` restricted to bundle identifier `com.laso.consumer` and the required iOS Maps SDK API. Never reuse the Android key.

## Search and geocoding

The app currently uses `expo-location` platform forward/reverse geocoding. The OS geocoder may return no results, vary by device/region, or lack business/POI autocomplete. In that case users can still select a coordinate on a configured map; a missing address is shown honestly.

Do not call public Nominatim for autocomplete or use public OpenStreetMap tile servers as an unrestricted mobile tile backend. If product requirements need Places autocomplete, use a properly licensed native SDK or an authorized, secured map-only proxy with its own API restrictions and quotas. Keep it separate from the LASO ride simulator.

## Optional road-routing proxy contract

No routing provider is enabled by default. To enable one, configure an organization-authorized HTTPS map-only proxy URL in `.env.development`:

```dotenv
EXPO_PUBLIC_LASO_ENABLE_REAL_ROUTING=true
EXPO_PUBLIC_LASO_MAP_ROUTING_PROXY_URL=https://maps.example.org/v1/route
```

The app sends only:

```json
{
  "origin": { "latitude": 17.385, "longitude": 78.4867 },
  "destination": { "latitude": 17.4, "longitude": 78.5 }
}
```

The proxy must return JSON in this shape:

```json
{
  "coordinates": [
    { "latitude": 17.385, "longitude": 78.4867 },
    { "latitude": 17.4, "longitude": 78.5 }
  ],
  "distanceMeters": 2300,
  "durationSeconds": 540,
  "provider": "Authorized routing provider"
}
```

The client rejects invalid coordinates, non-positive distances/durations, and non-HTTPS proxy URLs. The proxy owner must enforce authorization, rate limits, provider terms, quotas, and request timeouts; do not put a private provider key, token, or credentials in the client URL. A proxy failure falls back to a dashed, labeled straight-line estimate, never a driving route.

## Billing, quota, and troubleshooting

Google Maps Platform services may require billing and can incur usage-based charges. Review current Google pricing and quota controls in the Cloud console, set restrictive quotas/budgets, and monitor usage before enabling a key. No billing settings or paid services were changed as part of this implementation.

- **Setup-required screen:** confirm the key is in `.env.development`, the package/SHA-1 and API restrictions are correct, then rebuild the Android app.
- **Blank tiles or authorization errors:** confirm Maps SDK for Android is enabled, billing/quota status is healthy, and the installed build uses the expected signing certificate.
- **No current location:** enable Android location services and grant foreground permission; use the emulator's location controls to set a position.
- **Address unavailable:** the system geocoder returned no address or is offline; coordinate selection remains possible.
- **Approximate route:** no routing proxy is enabled or it failed. The dashed segment and distance are not a road route.
