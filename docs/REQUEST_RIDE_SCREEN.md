# RequestRideScreen Architecture

## Overview
The RequestRideScreen is a professional React Native screen that handles ride request functionality with a modular, performance-optimized architecture. It displays source and destination markers on a map, calculates routes, fetches nearby drivers, and provides a scrollable bottom sheet interface.

## ⚠️ Performance Issue Fixed
**Issue**: RequestRideScreen was experiencing excessive re-renders (16-18 renders in 5 seconds) when hitting "Book Ride" from the Confirm ride modal.

**Root Cause**: The `useEffect` for auto-selecting segments had `selectedRideCategory` in its dependency array, causing a re-render loop:
```typescript
useEffect(() => {
  if (fareEstimates.length > 0) {
    setSelectedSegmentId(fareEstimates[0].segment_id);
  }
}, [fareEstimates, selectedRideCategory]); // ❌ This caused loops
```

**Solution Applied**:
1. **Removed problematic dependency**: Removed `selectedRideCategory` from the useEffect dependency array
2. **Added conditional state updates**: Only update state when values actually change
3. **Memoized callbacks**: Added `useCallback` to prevent unnecessary re-creations
4. **Memoized objects**: Used `useMemo` for static objects like `availablePromoCodes`
5. **Added duplicate prevention**: Check if values are different before updating state

## Features
- **Full-screen MapView** with source/destination markers
- **Route calculation** with polyline display and caching
- **Nearby drivers API integration** with loading states
- **Responsive bottom sheet** with 2 snap points (30%, 70%)
- **Dynamic map camera adjustment** based on bottom sheet position
- **Professional error handling** and loading states
- **TypeScript implementation** with comprehensive type safety
- **Optimized performance** to prevent excessive re-renders

## Architecture

### �� File Structure
```
RequestRideScreen/
├── index.tsx                     # Main screen component
├── components/
│   └── RequestRideBottomSheet.tsx # Bottom sheet content
├── hooks/
│   ├── useNearbyDriversAPI.tsx    # API hook for nearby drivers
│   └── useRequestRideRoute.tsx    # Route calculation hook
└── README.md                     # This documentation
```

### 🎯 Core Components

#### 1. RequestRideScreen (index.tsx)
- **Purpose**: Main screen orchestrator
- **Responsibilities**:
  - Map rendering with markers and polylines
  - Bottom sheet management with snap points
  - Camera adjustment based on sheet position
  - Route parameter handling
  - Navigation and state management

#### 2. RequestRideBottomSheet
- **Purpose**: Scrollable bottom sheet content
- **Features**:
  - Trip details with distance/duration
  - Ride category display (Daily/Pool)
  - Source/destination addresses with color coding
  - Nearby drivers status with refresh capability
  - Request ride button with validation

#### 3. useNearbyDriversAPI Hook
- **Purpose**: Handles nearby drivers API integration
- **Features**:
  - Redux integration for city names
  - Comprehensive logging
  - Error handling and retry logic
  - Loading states management

#### 4. useRequestRideRoute Hook
- **Purpose**: Optimized route calculation
- **Features**:
  - Multi-level caching (memory + MMKV storage)
  - Coordinate precision rounding for cache efficiency
  - Request deduplication and debouncing
  - 5-minute cache expiry for route planning
  - Polyline decoding and route info extraction

## 🚀 Usage

### Navigation to RequestRideScreen
```typescript
// From HomeScreen or RideSearchScreen
const requestRideData = {
  source: {
    coordinates: [26.9067148, 70.9047428],
    address: "Source address"
  },
  destination: {
    coordinates: [26.9138891, 70.938333],
    address: "Destination address"
  },
  rideCategory: 10, // 10 for daily, 20 for pool
  status: -1
};

navigation.navigate(ScreenRouteNames.REQUEST_RIDE, { 
  requestRideData 
});
```

### API Integration
The screen automatically:
1. **Fetches nearby drivers** using the provided coordinates and ride category
2. **Calculates route** between source and destination
3. **Displays polyline** on the map
4. **Shows driver count** and availability status

### Bottom Sheet Behavior
- **30% height**: Collapsed state showing essential info
- **70% height**: Expanded state with full details
- **Map camera adjusts** automatically when sheet changes
- **Scrollable content** for better UX on smaller screens

## 🎨 Design Features

### Map Integration
- **Full-screen MapView** with Google Maps provider
- **Custom markers** with color-coded pins (Green/Red)
- **Address labels** above markers
- **Route polyline** with professional styling
- **Dynamic region calculation** to fit all markers

### Bottom Sheet Design
- **Modern card-based layout** with shadows
- **Color-coded location dots** (Google Green/Red)
- **Loading states** with spinners and text
- **Error handling** with retry buttons
- **Professional typography** and spacing

### Performance Optimizations
- **Memoized calculations** for markers and regions
- **Debounced route requests** (500ms)
- **Cached API responses** with MMKV storage
- **Coordinate precision rounding** for better cache hits
- **Request deduplication** to prevent redundant API calls

## 🔧 Configuration

### Environment Variables
```typescript
// Required for route calculation
process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
```

### Redux State Dependencies
```typescript
// Location slice for city names
const { pickupCity, dropCity } = useSelector((state: any) => state.location);
```

### API Endpoints
```typescript
// config/apiConfig.ts
GET_NEARBY_DRIVERS: "ride/getnearbydrivers"
```