import React, { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useSocketIntegration } from '../src/hooks/socket/useSocketIntegration';
import { Logger } from '../utilities/utilityFunctions';
import { setToken } from '@/redux/slice/authSlice';

/**
 * SocketInitializer - Global Socket Connection Manager
 * 
 * This component handles the global socket initialization and connection
 * based on the user's authentication state. It must be placed inside
 * the Redux Provider to access the auth token.
 */
const SocketInitializer: React.FC = () => {
  // Get auth token from Redux
  const authToken = useSelector((state: any) => state.auth?.token);
  const isAuthenticated = useSelector((state: any) => state.auth?.isAuthenticated);
  const userData = useSelector((state: any) => state.auth?.userData);
  
  // Initialize socket integration with auth token
  const { 
    isConnected, 
    isConnecting, 
    status, 
    isFCMFallbackActive,
    connect,
    disconnect
  } = useSocketIntegration(authToken);

  // Log socket status changes for visibility
  useEffect(() => {
    Logger.log('🌐 [GLOBAL] Socket status:', {
      isAuthenticated,
      hasToken: !!authToken,
      hasUserData: !!userData,
      tokenPreview: authToken ? authToken.substring(0, 15) + '...' : 'None',
      status,
      isConnected,
      isConnecting,
      isFCMFallbackActive,
      timestamp: new Date().toISOString()
    });
    
    // Additional debugging
    if (!isAuthenticated) {
      Logger.warn('⚠️ [GLOBAL] User not authenticated - socket will not connect');
    }
    if (!authToken) {
      Logger.warn('⚠️ [GLOBAL] No auth token available - socket cannot connect');
    }
    if (isAuthenticated && authToken && !isConnected && !isConnecting) {
      Logger.error('❌ [GLOBAL] User is authenticated but socket not connecting - potential issue!');
    }
  }, [isAuthenticated, authToken, userData, status, isConnected, isConnecting, isFCMFallbackActive]);

  // Handle authentication state changes
  useEffect(() => {
    // 🚨 CRITICAL FIX: Handle auth state mismatch
    if (!isAuthenticated && authToken && userData) {
      Logger.error('🚨 [AUTH_FIX] CRITICAL: Auth state mismatch detected!');
      Logger.error('🚨 [AUTH_FIX] Has token but not authenticated - fixing auth state...');
      
      // Fix the auth state by re-dispatching setUserData
      const { setUserData } = require('../redux/slice/authSlice');
      const { store } = require('../redux/store');
      
      store.dispatch(setUserData(userData));
      store.dispatch(setToken(authToken));
      
      Logger.log('✅ [AUTH_FIX] Auth state fixed - user should now be authenticated');
      return;
    }
    
    if (isAuthenticated && authToken) {
      Logger.log('🔑 User authenticated, socket should be connecting...');
    } else {
      Logger.log('🔓 User not authenticated, disconnecting socket...');
      disconnect().catch(error => {
        Logger.error('❌ Error disconnecting socket:', error);
      });
    }
  }, [isAuthenticated, authToken, userData, disconnect]);

  // Connection status indicator (for debugging)
  useEffect(() => {
    if (isConnected) {
      Logger.log('✅ [GLOBAL] Socket connected successfully!');
      
      // 🚗 STRATEGIC: Fetch active rides when socket connects
      // This ensures we have latest ride state after connection
      const socketService = require('../src/services/socket/SocketService').SocketService;
      const service = socketService.getInstance();
      
      if (service && service.isConnected()) {
        Logger.log('🔍 [RIDES] Fetching active rides after socket connection...');
        service.emit('getUserRides', { timestamp: Date.now() });
      }
    } else if (isConnecting) {
      Logger.log('🔄 [GLOBAL] Socket connecting...');
    } else if (isFCMFallbackActive) {
      Logger.log('📱 [GLOBAL] Socket failed, FCM fallback active');
    } else {
      Logger.log('❌ [GLOBAL] Socket disconnected');
    }
  }, [isConnected, isConnecting, isFCMFallbackActive]);

  // This component doesn't render anything visible
  return null;
};

export default SocketInitializer; 