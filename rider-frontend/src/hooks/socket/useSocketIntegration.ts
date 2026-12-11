/**
 * useSocketIntegration - React Hook for Socket Integration
 * 
 * Provides easy access to socket functionality including:
 * - Connection status and management
 * - Event emission
 * - FCM fallback status
 * - Connection metrics
 */

import { useEffect, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import { SocketIntegration } from '../../services/socket/SocketIntegration';
import { SocketStatus } from '../../types/socket/SocketTypes';
import { Logger } from '../../../utilities/utilityFunctions';

interface UseSocketIntegrationResult {
  // Connection state
  isConnected: boolean;
  isConnecting: boolean;
  status: SocketStatus;
  error: Error | null;
  
  // FCM fallback
  isFCMFallbackActive: boolean;
  
  // Actions
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  retry: () => Promise<void>;
  emit: (event: string, data: any) => void;
  
  // Metrics
  metrics: any;
}

export function useSocketIntegration(authToken?: string): UseSocketIntegrationResult {
  const [socketIntegration] = useState(() => SocketIntegration.getInstance());
  
  // Get socket state from Redux
  const socketState = useSelector((state: any) => state.socket?.connection || {});
  const { status = SocketStatus.DISCONNECTED, error = null, metrics = {} } = socketState;
  
  // Derived states
  const isConnected = status === SocketStatus.CONNECTED;
  const isConnecting = status === SocketStatus.CONNECTING;
  
  // Check FCM fallback status - should be true when socket has error or is disconnected
  const isFCMFallbackActive = status === SocketStatus.ERROR || 
                             status === SocketStatus.DISCONNECTED ||
                             socketIntegration.isFCMFallbackActive();

  // Initialize and connect socket integration once when token becomes available
  useEffect(() => {
    if (!authToken) return;
    let active = true;
    Logger.log('🌐 [GLOBAL] Initializing socket integration with token:', authToken.substring(0, 15) + '...');

    socketIntegration.initialize(authToken).then(() => {
      if (!active || socketIntegration.isConnected()) return;
      Logger.log('✅ [GLOBAL] Socket integration initialized, attempting connection...');
      return socketIntegration.connect();
    }).then(() => {
      if (active) {
        Logger.log('🎉 [GLOBAL] Socket connection established globally!');
      }
    }).catch(error => {
      Logger.log('📱 [GLOBAL] Socket failed, FCM fallback active:', error.message);
    });

    return () => {
      active = false;
    };
  }, [authToken, socketIntegration]);

  // Connection management functions
  const connect = useCallback(async () => {
    try {
      await socketIntegration.connect();
    } catch (error) {
      Logger.error('❌ Manual connect failed:', error);
      throw error;
    }
  }, [socketIntegration]);

  const disconnect = useCallback(async () => {
    try {
      await socketIntegration.disconnect();
    } catch (error) {
      Logger.error('❌ Disconnect failed:', error);
      throw error;
    }
  }, [socketIntegration]);

  const retry = useCallback(async () => {
    try {
      await socketIntegration.retry();
    } catch (error) {
      Logger.error('❌ Retry failed:', error);
      throw error;
    }
  }, [socketIntegration]);

  const emit = useCallback((event: string, data: any) => {
    try {
      socketIntegration.emit(event, data);
    } catch (error) {
      Logger.error('❌ Emit failed:', { event, error });
    }
  }, [socketIntegration]);

  // Update token when it changes
  useEffect(() => {
    if (authToken) {
      socketIntegration.updateToken(authToken);
    }
  }, [authToken, socketIntegration]);

  // Log status changes for visibility
  useEffect(() => {
    Logger.log('🔄 [GLOBAL] Socket status changed:', status, 
      isConnected ? '✅ Connected' : 
      isConnecting ? '🔄 Connecting' : 
      isFCMFallbackActive ? '📱 FCM Active' : '❌ Disconnected');
  }, [status, isConnected, isConnecting, isFCMFallbackActive]);

  return {
    // Connection state
    isConnected,
    isConnecting,
    status,
    error,
    
    // FCM fallback
    isFCMFallbackActive,
    
    // Actions
    connect,
    disconnect,
    retry,
    emit,
    
    // Metrics
    metrics
  };
} 