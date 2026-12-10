# Socket Connection Debugging Guide

## 🐛 **Issue Analysis**

Based on your error log, you're experiencing a "websocket error" during connection. Let's debug this step by step.

## 🔍 **Common Socket Connection Issues**

### 1. **Server URL Configuration (Socket.IO)**
```typescript
// For Socket.IO, use HTTP/HTTPS URLs (not ws:// or wss://)
EXPO_PUBLIC_NODE_SERVER=https://nodestg.ktscab.com/
// or for local development
EXPO_PUBLIC_NODE_SERVER=http://localhost:3000/
```

**Common Issues:**
- ❌ Socket.IO server not running or not accessible
- ❌ Wrong URL format (using `ws://` or `wss://` instead of `http://` or `https://`)
- ❌ CORS not configured properly on Socket.IO server
- ❌ SSL certificate issues (for HTTPS)
- ❌ Authentication token format issues

### 2. **FCM Fallback Not Activating**
Your log shows `"isFCMFallbackActive": false` even though there's an error. This should be `true` when socket fails.

## 🧪 **Debugging Steps**

### **Step 1: Add SocketDebugger to Your Screen**
```typescript
// In your HomeScreen/index.tsx or any test screen
import SocketDebugger from '@/components/SocketDebugger';
import { useSelector } from 'react-redux';

const HomeScreen = () => {
  // Get auth token from your auth system
  const authToken = useSelector((state: any) => state.auth?.token);
  
  return (
    <View style={{ flex: 1 }}>
      {/* Your existing content */}
      
      {/* Add debugger for testing */}
      {__DEV__ && (
        <SocketDebugger 
          authToken={authToken} 
          visible={true} 
        />
      )}
    </View>
  );
};
```

### **Step 2: Check Configuration**
The debugger will show:
- Current socket URL from `EXPO_PUBLIC_NODE_SERVER`
- Authentication token status
- Connection timeout settings
- Environment variables

### **Step 3: Test URL Accessibility**
Use the "Test Socket URL" button to verify:
- URL format is correct
- Server is reachable
- Basic connectivity

### **Step 4: Monitor FCM Fallback**
The debugger shows FCM fallback status. It should:
- ✅ Show "FCM Fallback: 📱 Active" when socket fails
- ✅ Show "FCM Fallback: 🔌 Inactive" when socket works

## 🔧 **Immediate Fixes to Try**

### **Fix 1: Check Environment Variable**
```bash
# Make sure this is set correctly in your .env or app.config.ts
# For Socket.IO, use HTTP/HTTPS (not ws:// or wss://)
EXPO_PUBLIC_NODE_SERVER=https://nodestg.ktscab.com/
# or for local development
EXPO_PUBLIC_NODE_SERVER=http://localhost:3000/
```

### **Fix 2: Test with Your Actual Server**
Test the HTTPS endpoint directly:
```bash
# Test if your Socket.IO server is accessible
curl -I https://nodestg.ktscab.com/

# Should return HTTP 200 or similar success status
```

### **Fix 3: Verify Socket.IO Server Configuration**
Make sure your backend has proper CORS and Socket.IO setup:
```javascript
// Backend Socket.IO server should have:
const io = new Server(server, {
  cors: {
    origin: "*", // Configure for your app domain
    methods: ["GET", "POST"],
    credentials: false
  },
  transports: ['websocket', 'polling']
});
```

### **Fix 3: Force FCM Fallback**
Add this to your test code to manually activate FCM fallback:
```typescript
import { SocketIntegration } from '@/src/services/socket/SocketIntegration';

// Force disconnect to test FCM fallback
const testFCMFallback = async () => {
  const socketIntegration = SocketIntegration.getInstance();
  await socketIntegration.disconnect();
  console.log('FCM Fallback Active:', socketIntegration.isFCMFallbackActive());
};
```

## 🚨 **Error-Specific Solutions**

### **"websocket error" - General Solutions**

1. **Server Not Running**
   ```bash
   # Check if your backend server is running
   curl -I http://your-server-url:port
   ```

2. **Wrong Protocol**
   ```typescript
   // Use 'ws://' for HTTP or 'wss://' for HTTPS
   url: 'ws://localhost:3000'   // Local development
   url: 'wss://api.server.com'  // Production with SSL
   ```

3. **CORS/Authentication Issues**
   ```typescript
   // Check your backend socket.io server setup
   const io = new Server(server, {
     cors: {
       origin: "*", // Configure appropriately
       methods: ["GET", "POST"]
     }
   });
   ```

4. **Android Network Security**
   ```xml
   <!-- In android/app/src/main/AndroidManifest.xml -->
   <application
     android:networkSecurityConfig="@xml/network_security_config"
     android:usesCleartextTraffic="true">
   ```

## 🧪 **Testing Scenarios**

### **Scenario 1: Local Development**
```typescript
// Test with local server
const testLocalSocket = async () => {
  const config = {
    url: 'ws://10.0.2.2:3000', // Android emulator
    // or
    url: 'ws://localhost:3000', // iOS simulator
    timeout: 5000
  };
};
```

### **Scenario 2: Production Testing**
```typescript
// Test with production server
const testProductionSocket = async () => {
  const config = {
    url: 'wss://your-production-server.com',
    timeout: 10000
  };
};
```

### **Scenario 3: FCM-Only Mode**
```typescript
// Test with socket completely disabled
const testFCMOnly = async () => {
  const socketIntegration = SocketIntegration.getInstance();
  await socketIntegration.disconnect();
  // Your app should continue working with FCM
};
```

## ✅ **Success Indicators**

When socket connection works correctly, you should see:
```json
{
  "isConnected": true,
  "isConnecting": false,
  "status": "connected",
  "error": null,
  "isFCMFallbackActive": false
}
```

When FCM fallback is working correctly:
```json
{
  "isConnected": false,
  "isConnecting": false,
  "status": "error",
  "error": { /* error details */ },
  "isFCMFallbackActive": true
}
```

## 🚀 **Next Steps**

1. **Add SocketDebugger to your app**
2. **Check the configuration section**
3. **Test URL accessibility**
4. **Verify FCM fallback activates on failure**
5. **Fix the server URL or backend configuration**
6. **Test with both socket working and socket failing**

Remember: **The app should work with FCM even if socket fails!** The socket is an enhancement, not a requirement.

## 📞 **Need Help?**

If you're still having issues:
1. Share the SocketDebugger output
2. Provide your backend server configuration
3. Confirm your `EXPO_PUBLIC_NODE_SERVER` environment variable
4. Test with the public WebSocket server first

The goal is to have both socket and FCM working seamlessly together! 🚀 