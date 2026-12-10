# 🧪 Phase 1 Socket Architecture Testing Guide

## Overview
This guide shows you how to test that Phase 1 of the new socket architecture is working correctly. Phase 1 includes the foundation components: SocketService, Redux integration, hooks, and type safety.

## 🚀 Quick Start - Automated Tests

### Method 1: Use the Test Component
I've created a React component that tests all Phase 1 functionality:

1. **Add the test component to your app:**
   ```tsx
   // Import in any screen or add as a new screen
   import Phase1TestScreen from './phase1-test';
   
   // Use in navigation or render directly
   <Phase1TestScreen />
   ```

2. **Run the tests:**
   - Click "Run Phase 1 Tests" button
   - Watch for PASSED/FAILED status on each test
   - Check error messages for any failures

### Method 2: TypeScript Compilation Check
```bash
# In your project root
npx tsc --noEmit
```
✅ **Expected:** No compilation errors
❌ **If errors:** Phase 1 types are not properly implemented

## 🔍 Manual Testing Methods

### Test 1: Singleton Pattern ⚡
**Purpose:** Verify that SocketService uses singleton pattern

**Steps:**
```tsx
import { SocketService } from './src/services/socket/SocketService';

// Test multiple instances return same object
const instance1 = SocketService.getInstance();
const instance2 = SocketService.getInstance();

console.log('Singleton test:', instance1 === instance2); // Should be true
```

✅ **Expected:** `true` - Same instance returned
❌ **If false:** Singleton pattern is broken

### Test 2: Configuration Loading 🔧
**Purpose:** Verify socket configuration loads correctly

**Steps:**
```tsx
import { getSocketConfig } from './src/services/socket/SocketConfig';

const config = getSocketConfig();
console.log('Config test:', {
  hasUrl: !!config.url,
  hasTimeout: typeof config.timeout === 'number',
  hasThresholds: Array.isArray(config.performanceThresholds)
});
```

✅ **Expected:** All values should be `true`
❌ **If false:** Configuration not loading properly

### Test 3: Hook Integration 🎣
**Purpose:** Verify useSocketConnection hook works

**Steps:**
```tsx
import { useSocketConnection } from './src/hooks/socket/useSocketConnection';

function TestComponent() {
  const socket = useSocketConnection('test-token');
  
  console.log('Hook test:', {
    hasConnect: typeof socket.connect === 'function',
    hasDisconnect: typeof socket.disconnect === 'function',
    hasStatus: typeof socket.status === 'string',
    hasMetrics: typeof socket.metrics === 'object'
  });
  
  return <Text>Hook Status: {socket.status}</Text>;
}
```

✅ **Expected:** All functions and properties available
❌ **If false:** Hook not properly implemented

### Test 4: Redux State Management 🏪
**Purpose:** Verify Redux slice works with actions

**Steps:**
```tsx
import { useSelector, useDispatch } from 'react-redux';
import { setConnectionStatus, updateConnectionMetrics } from './redux/slice/socketSlice';
import { SocketStatus } from './src/types/socket/SocketTypes';

function TestRedux() {
  const dispatch = useDispatch();
  const socketState = useSelector((state: any) => state.socket);
  
  // Test dispatching actions
  const testRedux = () => {
    dispatch(setConnectionStatus(SocketStatus.CONNECTING));
    dispatch(updateConnectionMetrics({ totalEvents: 5 }));
  };
  
  console.log('Redux test:', {
    hasConnection: !!socketState?.connection,
    hasEvents: !!socketState?.events,
    hasPerformance: !!socketState?.performance
  });
  
  return <Button title="Test Redux" onPress={testRedux} />;
}
```

✅ **Expected:** State structure exists and actions work
❌ **If false:** Redux integration broken

### Test 5: Service Interface 🔌
**Purpose:** Verify SocketService implements all required methods

**Steps:**
```tsx
import { SocketService } from './src/services/socket/SocketService';

const service = SocketService.getInstance();
const requiredMethods = [
  'connect', 'disconnect', 'emit', 'on', 'off', 
  'getStatus', 'getMetrics', 'isConnected', 'retry'
];

const testResults = requiredMethods.map(method => ({
  method,
  exists: typeof (service as any)[method] === 'function'
}));

console.log('Service interface test:', testResults);
```

✅ **Expected:** All methods should exist (`exists: true`)
❌ **If false:** Required methods missing

### Test 6: Error Handling 💥
**Purpose:** Verify custom error classes work

**Steps:**
```tsx
import { SocketError, SocketErrorType } from './src/types/socket/SocketTypes';

try {
  const error = new SocketError(
    SocketErrorType.CONNECTION_FAILED,
    'Test error message',
    { test: 'context' }
  );
  
  console.log('Error test:', {
    isError: error instanceof Error,
    hasType: error.type === SocketErrorType.CONNECTION_FAILED,
    hasMessage: !!error.message,
    hasContext: !!error.context
  });
} catch (e) {
  console.log('Error creation failed:', e);
}
```

✅ **Expected:** All properties should be `true`
❌ **If false:** Error classes not working

## 🏃‍♂️ Integration Testing

### Test Real Socket Connection (Optional)
**⚠️ Warning:** Only if you have a real socket server running

```tsx
import { useSocketConnection } from './src/hooks/socket/useSocketConnection';

function ConnectionTest() {
  const socket = useSocketConnection('your-real-token');
  
  const testConnection = async () => {
    try {
      await socket.connect();
      console.log('Connection test: PASSED');
    } catch (error) {
      console.log('Connection test: FAILED', error);
    }
  };
  
  return (
    <View>
      <Text>Status: {socket.status}</Text>
      <Text>Connected: {socket.isConnected ? 'Yes' : 'No'}</Text>
      <Button title="Test Connection" onPress={testConnection} />
    </View>
  );
}
```

## 📊 Expected Results Summary

| Test | What It Checks | Expected Result |
|------|----------------|-----------------|
| **Singleton Pattern** | Single instance creation | `instance1 === instance2` |
| **Configuration** | Config loading | All config properties exist |
| **Hook Integration** | React hook functionality | All hook methods available |
| **Redux State** | State management | Actions dispatch correctly |
| **Service Interface** | Required methods | All methods implemented |
| **Error Handling** | Custom error classes | SocketError works properly |

## 🔧 Troubleshooting

### Common Issues:

1. **TypeScript Errors**
   - Run: `npx tsc --noEmit`
   - Fix any type mismatches

2. **Import Errors**
   - Check file paths in imports
   - Verify all files exist

3. **Redux Not Working**
   - Ensure socketSlice is added to store
   - Check if Redux DevTools shows socket state

4. **Hook Errors**
   - Verify hook is used within Redux Provider
   - Check if useSelector/useDispatch work

### Debug Commands:
```bash
# Check TypeScript
npx tsc --noEmit

# Check specific file compilation
npx tsc src/services/socket/SocketService.ts --noEmit

# Run Metro bundler (if React Native)
npx react-native start

# Clear cache if needed
npx react-native start --reset-cache
```

## ✅ Success Criteria

**Phase 1 is working correctly if:**
- ✅ All TypeScript compilation passes
- ✅ Singleton pattern enforced
- ✅ Configuration loads properly  
- ✅ Hook provides all required functions
- ✅ Redux actions and state work
- ✅ Service implements all interface methods
- ✅ Error classes work correctly

## 🚨 Red Flags (Issues to Fix)

- ❌ TypeScript compilation errors
- ❌ Multiple SocketService instances created
- ❌ Hook functions returning undefined
- ❌ Redux state not updating
- ❌ Missing service methods
- ❌ Import/export errors

## 📈 Next Steps

Once Phase 1 tests pass:
1. **Move to Phase 2:** Socket.IO integration
2. **Implement event processors**
3. **Add business logic layer**
4. **Create real-world usage hooks**

**Remember:** Phase 1 is the foundation. If these tests fail, fix them before proceeding to Phase 2!