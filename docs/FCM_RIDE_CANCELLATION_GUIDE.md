# FCM Ride Cancellation Implementation Guide

## Overview
This guide explains how the FCM ride cancellation feature works and how to integrate it.

## How It Works

### 1. FCM Notification Structure
When a ride is cancelled by the driver, the FCM notification will have this structure:
```json
{
  "notification": {
    "title": "Ride Cancelled",
    "body": "Ride cancelled by the driver"
  },
  "data": {
    "type": "ride_cancel",
    "status": "10",
    "rideId": "685ac1a56781d1d694054661"
  }
}
```

### 2. Detection Logic
The system checks for:
- `data.type === 'ride_cancel'` 
- `data.status === '10'` (CANCELED_BY_USER status code)

### 3. Actions Taken
When ride cancellation is detected:
1. **Clear Active Ride**: `setActiveRide({ activeRide: null })`
2. **Set Navigation Flag**: `setShouldNavigateToRequestRide({ shouldNavigate: true })`
3. **Show Notification**: User gets informed about the cancellation

## Integration Steps

### Step 1: Add NavigationListener to Your App

In your main `App.tsx` or `RootNavigator.tsx`, add the NavigationListener component:

```typescript
import NavigationListener from '@/components/NavigationListener';

// Inside your main App component or navigation container
export default function App() {
  return (
    <NavigationContainer>
      {/* Your existing navigation structure */}
      <YourMainNavigator />
      
      {/* Add this listener - it renders nothing but handles navigation */}
      <NavigationListener />
    </NavigationContainer>
  );
}
```

### Step 2: Verify Redux Store
Make sure your Redux store includes the updated RideSlice with the navigation flag:

```typescript
// In your store.tsx, ensure RideSlice is included
import rideSlice from './slice/RideSlice';

const store = configureStore({
  reducer: {
    rides: rideSlice, // Make sure this is included
    // ... other reducers
  },
});
```

## Redux State Structure

### RideSlice State
```typescript
{
  rideTypes: null,
  activeRide: [], // Will be set to null when ride is cancelled
  vehicleSegments: null,
  selectedSegment: null,
  shouldNavigateToRequestRide: false, // Flag for FCM navigation
}
```

### Available Actions
- `setActiveRide({ activeRide: null })` - Clears the active ride
- `setShouldNavigateToRequestRide({ shouldNavigate: true })` - Triggers navigation

## Testing

### Manual Testing
1. Send an FCM notification with the correct structure
2. Verify logs show: `[FCM] Ride cancelled by driver - clearing active ride and triggering navigation`
3. Check that the app navigates to RequestRideScreen
4. Verify activeRide is cleared in Redux

### Expected Log Flow
```
[FCM] Foreground message received: {notification and data}
[FCM] data: {type: "ride_cancel", status: "10", rideId: "..."}
[FCM] Ride update received with rideId: ...
[FCM] Ride cancelled by driver - clearing active ride and triggering navigation
[FCM] Ride cancellation handled - active ride cleared, navigation flag set
🧭 NavigationListener: Navigating to RequestRideScreen due to ride cancellation
🧭 NavigationListener: Navigation completed and flag reset
```

## File Changes Made

### 1. `utilities/utilityFunctions.tsx`
- Added ride cancellation detection in FCM handler
- Added Redux actions to clear ride and trigger navigation

### 2. `redux/slice/RideSlice.tsx`
- Added `shouldNavigateToRequestRide` state flag
- Added `setShouldNavigateToRequestRide` action

### 3. `components/NavigationListener.tsx` (New File)
- Component that listens for navigation flags
- Handles navigation from non-component contexts
- Resets navigation flags after navigation

## Troubleshooting

### Navigation Not Working
- Ensure NavigationListener is added to your App component
- Check Redux DevTools to see if `shouldNavigateToRequestRide` is being set to `true`
- Verify the correct screen route name (`REQUEST_RIDE`)

### FCM Not Triggering
- Check that `data.type === 'ride_cancel'` and `data.status === '10'`
- Ensure DEBUG_MODE is enabled to see logs
- Verify FCM token is properly generated

### Redux Issues
- Check that RideSlice is properly connected to the store
- Verify the state selector path: `state.rides.shouldNavigateToRequestRide` 