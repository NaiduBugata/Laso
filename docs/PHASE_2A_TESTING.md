# Phase 2A Testing Guide - Socket Event Handlers

## 🧪 **Phase 2A Implementation Summary**

### ✅ **Completed Components**
- **RideEventHandler**: Handles ride status, OTP, and completion events
- **LocationEventHandler**: Handles driver location updates with throttling
- **SocketIntegration**: High-level service for socket management
- **useSocketIntegration**: React hook for easy component integration
- **Updated SocketConfig**: Backend-compatible event names

### 🔧 **Testing Strategy**

#### **1. Authentication Token Setup**
```typescript
// In your component or App.tsx
import { useSocketIntegration } from '@/src/hooks/socket/useSocketIntegration';

// Get auth token from your auth system
const authToken = tokenFromAuthenticatedSession;
const socket = useSocketIntegration(authToken);
```

#### **2. Connection Status Testing**
```typescript
// Monitor connection status
console.log('Socket Status:', {
  isConnected: socket.isConnected,
  isConnecting: socket.isConnecting,
  status: socket.status,
  isFCMFallback: socket.isFCMFallbackActive
});
```

#### **3. Event Handler Testing**

##### **Test Ride Status Events**
```typescript
// Simulate backend socket events (for testing only)
// These would normally come from your socket server

// 1. Test Ride Acceptance
const rideAcceptedEvent = {
  success: true,
  message: "Ride accepted",
  data: {
    driver_info: {
      name: "Test Driver",
      mobile: "1234567890",
      avatar: "https://avatar.url",
      _id: "driver123"
    },
    status: 14, // ACCEPTED
    rideId: "test-ride-123",
    otp: "1234",
    share_link: "https://track.url"
  }
};

// 2. Test Ride Completion
const rideCompletedEvent = {
  success: true,
  message: "Ride completed successfully",
  data: {
    actualFare: {
      totalFare: 250,
      estimated_total_fare: 250,
      distance: 5.2,
      duration: 15
    }
  }
};
```

##### **Test Location Updates**
```typescript
// Test driver location updates
const locationUpdateEvent = {
  success: true,
  message: "driver location found",
  data: {
    rideId: "test-ride-123",
    location: {
      coordinates: [75.8577, 26.9124], // [longitude, latitude]
      timestamp: Date.now()
    },
    driverId: "driver123",
    eta: {
      duration: "5 mins",
      distance: "1.2 km"
    },
    speed: 25,
    heading: 180
  }
};
```

#### **4. Redux State Verification**
```typescript
// Check if socket events properly update Redux state
import { useSelector } from 'react-redux';

const SocketTestComponent = () => {
  const activeRide = useSelector(state => state.rides.activeRide);
  const socketState = useSelector(state => state.socket);
  
  return (
    <View>
      <Text>Active Ride: {JSON.stringify(activeRide, null, 2)}</Text>
      <Text>Socket State: {JSON.stringify(socketState, null, 2)}</Text>
    </View>
  );
};
```

#### **5. FCM Fallback Testing**
```typescript
// Test FCM fallback when socket is disconnected
const testFCMFallback = async () => {
  // 1. Disconnect socket
  await socket.disconnect();
  
  // 2. Check if FCM fallback is active
  console.log('FCM Fallback Active:', socket.isFCMFallbackActive);
  
  // 3. Verify FCM notifications still work
  // (Your existing FCM should continue working)
};
```

### 🔍 **Testing Checklist**

#### **Socket Connection Tests**
- [ ] Socket connects successfully with valid auth token
- [ ] Socket handles connection errors gracefully
- [ ] Socket auto-reconnects on disconnect
- [ ] Redux state updates correctly on connection changes

#### **Ride Event Handler Tests**
- [ ] Ride acceptance events update activeRide in Redux
- [ ] Ride cancellation events clear activeRide and trigger navigation
- [ ] Ride completion events navigate to RideCompletedScreen
- [ ] OTP verification events update ride status
- [ ] Navigation flags are set correctly for each event type

#### **Location Event Handler Tests**
- [ ] Driver location updates are applied to activeRide
- [ ] Location updates are throttled (max 1 per 3 seconds)
- [ ] Invalid coordinates are rejected
- [ ] Proximity alerts trigger when driver is near pickup
- [ ] ETA updates are applied correctly

#### **FCM Fallback Tests**
- [ ] FCM fallback activates when socket disconnects
- [ ] FCM notifications continue working during socket outage
- [ ] FCM fallback deactivates when socket reconnects
- [ ] No duplicate events when both socket and FCM are active

#### **Performance Tests**
- [ ] No memory leaks during socket connections/disconnections
- [ ] Event processing latency < 100ms
- [ ] Location update throttling prevents excessive re-renders
- [ ] Socket reconnection doesn't cause infinite loops

### 🐛 **Common Issues & Solutions**

#### **Socket Connection Issues**
```typescript
// Issue: Socket won't connect
// Solution: Check auth token and server URL
const config = getSocketConfig();
console.log('Socket Config:', config);
console.log('Auth Token:', authToken);
```

#### **Event Handler Not Triggering**
```typescript
// Issue: Events not processed
// Solution: Check event names match backend
console.log('Registered Events:', eventProcessor.getSubscriptions());
```

#### **Redux State Not Updating**
```typescript
// Issue: State not updating from socket events
// Solution: Verify Redux actions are dispatched
import { store } from '@/redux/store';
console.log('Current Redux State:', store.getState());
```

### 📊 **Performance Monitoring**
```typescript
// Monitor socket performance
const performanceStats = {
  connectionTime: socket.metrics.connectionTime,
  totalEvents: socket.metrics.totalEvents,
  failedEvents: socket.metrics.failedEvents,
  reconnectCount: socket.metrics.reconnectCount
};

console.log('Socket Performance:', performanceStats);
```

### 🚀 **Next Steps for Phase 2B**
1. Test all event handlers thoroughly
2. Verify FCM fallback works correctly  
3. Monitor performance metrics
4. Fix any issues found during testing
5. Proceed to Phase 2B: Location & Navigation integration

---

**Remember**: Phase 2A focuses on event handling foundation. FCM should continue working as the fallback system while socket events provide the primary real-time communication. 