# Socket.IO Test Guide - HTTPS Configuration

## 🎯 **Your Configuration**

✅ **Environment Variable**: `EXPO_PUBLIC_NODE_SERVER=https://nodestg.ktscab.com/`  
✅ **Protocol**: Socket.IO over HTTPS (not raw WebSocket)  
✅ **Backend**: Socket.IO server provided by your backend team  

## 🧪 **Quick Test Steps**

### **Step 1: Test Server Connectivity**
```bash
# Test if your Socket.IO server is accessible
curl -I https://nodestg.ktscab.com/

# Expected response: HTTP 200 OK (or similar)
# If this fails, the server is not reachable
```

### **Step 2: Add SocketDebugger to Your App**
```typescript
// In your HomeScreen/index.tsx or any test screen
import SocketDebugger from '@/components/SocketDebugger';
import { useSelector } from 'react-redux';

const HomeScreen = () => {
  // Get your actual auth token
  const authToken = useSelector((state: any) => state.auth?.accessToken); // Adjust based on your auth slice
  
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

### **Step 3: Check Configuration in Debugger**
The debugger should show:
```
URL: https://nodestg.ktscab.com/
Timeout: 10000ms
Auth Token: Bearer your-token-here...
Platform: android/ios
```

### **Step 4: Test URL Connectivity**
Tap "Test Socket URL" button - should show:
```
Result: HTTP Status: 200 - Socket.IO server accessible
```

## 🔍 **Expected Results**

### **When Socket.IO Connection Works:**
```json
{
  "isConnected": true,
  "isConnecting": false,
  "status": "connected",
  "error": null,
  "isFCMFallbackActive": false
}
```

### **When Socket.IO Connection Fails (FCM Fallback Active):**
```json
{
  "isConnected": false,
  "isConnecting": false,
  "status": "error",
  "error": { "message": "connection error details" },
  "isFCMFallbackActive": true
}
```

## 🚨 **Common Socket.IO Issues & Solutions**

### **Issue 1: "websocket error" or "connect_error"**
**Possible Causes:**
- ❌ Socket.IO server not running
- ❌ CORS not configured on backend
- ❌ Authentication token format incorrect
- ❌ SSL certificate issues

**Solutions:**
```javascript
// Backend should have proper CORS:
const io = new Server(server, {
  cors: {
    origin: "*", // Or specific origins
    methods: ["GET", "POST"],
    credentials: false
  }
});

// Authentication middleware:
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  // Verify token here
  if (isValidToken(token)) {
    next();
  } else {
    next(new Error('Authentication error'));
  }
});
```

### **Issue 2: Connection Hangs on "connecting"**
**Solutions:**
- Check if server accepts the auth token format
- Verify Socket.IO version compatibility
- Check network connectivity to https://nodestg.ktscab.com/

### **Issue 3: FCM Fallback Not Working**
**Should automatically activate when:**
- Socket.IO connection fails
- Socket.IO disconnects unexpectedly
- Network issues occur

## 🎯 **Authentication Token Format**

Your Socket.IO connection sends:
```javascript
{
  auth: {
    token: "Bearer your-jwt-token-here"
  }
}
```

Make sure your backend expects this format in the authentication middleware.

## 🔧 **Debug Commands**

### **Test Socket.IO Server Manually:**
```bash
# Install socket.io-client globally
npm install -g socket.io-client

# Test connection manually
node -e "
const io = require('socket.io-client');
const socket = io('https://nodestg.ktscab.com/', {
  auth: { token: 'Bearer YOUR_TOKEN_HERE' }
});
socket.on('connect', () => console.log('Connected!'));
socket.on('connect_error', (err) => console.log('Error:', err));
"
```

### **Check Network from Device:**
```javascript
// Add this test function to your app
const testNetworkConnectivity = async () => {
  try {
    const response = await fetch('https://nodestg.ktscab.com/');
    console.log('Network test result:', response.status);
  } catch (error) {
    console.log('Network test failed:', error);
  }
};
```

## ✅ **Success Checklist**

- [ ] Server responds to `curl -I https://nodestg.ktscab.com/`
- [ ] SocketDebugger shows correct URL configuration
- [ ] URL connectivity test passes
- [ ] Auth token is properly formatted
- [ ] Either socket connects OR FCM fallback activates
- [ ] App continues working with FCM when socket fails

## 📞 **Next Steps**

1. **Try the test steps above**
2. **Share the SocketDebugger output**
3. **Confirm your auth token format**
4. **Check with backend team about CORS and authentication**

Remember: **The app should work perfectly with FCM even if Socket.IO fails!** 🚀 