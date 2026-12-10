# URL Constants

The application uses centralized URL constants to ensure consistency across all components.

## Overview

All URLs related to the ktscab.com domain are defined in `constants/UrlConstants.ts` and can be imported from the constants package:

```typescript
import { UrlConstants } from '@/constants';
```

## Available Constants

The following constants are available:

- Base domains:
  - `KTSCAB_DOMAIN`: Base domain without www (ktscab.com)
  - `WWW_KTSCAB_DOMAIN`: Domain with www prefix (www.ktscab.com)
  - `DASH_KTSCAB_DOMAIN`: Domain for dashboard (dash.ktscab.com)
  - `NODE_KTSCAB_DOMAIN`: Domain for node API (node.ktscab.com)

- Full URLs:
  - `ABOUT_URL`: About us page
  - `PRIVACY_POLICY_URL`: Privacy policy page
  - `TERMS_CONDITIONS_URL`: Terms and conditions page
  - `REFUND_POLICY_URL`: Refund policy page
  - `DATA_SAFETY_URL`: Data safety page
  - `LARAVEL_API_URL`: Laravel API endpoint
  - `NODE_API_URL`: Node API endpoint

## Usage Examples

For webviews and links:
```typescript
handleNavigateToWebView(UrlConstants.TERMS_CONDITIONS_URL, "Terms & Conditions");
```

For API configuration:
```typescript
const baseURL = process.env.EXPO_PUBLIC_NODE_SERVER || UrlConstants.NODE_API_URL;
```

## Updating URLs

If any URLs need to be changed, modify them in `constants/UrlConstants.ts` to ensure the change is applied throughout the application. 