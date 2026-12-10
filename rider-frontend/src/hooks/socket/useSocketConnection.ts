import { useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { SocketService } from '../../services/socket/SocketService';
import { getSocketConfig } from '../../services/socket/SocketConfig';
import {
  UseSocketConnectionResult,
  SocketStatus,
  SocketConnectionOptions
} from '../../types/socket/SocketTypes';
import {
  setConnectionStatus,
  setConnectionError,
  updateConnectionMetrics
} from '../../../redux/slice/socketSlice';

export function useSocketConnection(token?: string): UseSocketConnectionResult {
  const dispatch = useDispatch();
  
  const status = useSelector((state: any) => state.socket?.connection?.status || SocketStatus.DISCONNECTED);
  const error = useSelector((state: any) => state.socket?.connection?.error);
  const metrics = useSelector((state: any) => state.socket?.connection?.metrics);
  
  const isConnected = status === SocketStatus.CONNECTED;
  const isConnecting = status === SocketStatus.CONNECTING;

  const connect = useCallback(async () => {
    if (!token) {
      const error = new Error('Authentication token is required');
      dispatch(setConnectionError(error));
      throw error;
    }

    try {
      const config = getSocketConfig();
      const socketService = SocketService.getInstance();
      
      const connectionOptions: SocketConnectionOptions = {
        url: config.url,
        token,
        timeout: config.timeout,
        maxReconnectAttempts: config.maxReconnectAttempts,
        reconnectInterval: config.reconnectInterval,
        enableCompression: config.enableCompression
      };

      dispatch(setConnectionStatus(SocketStatus.CONNECTING));
      await socketService.connect(connectionOptions);
      
      const newMetrics = socketService.getMetrics();
      dispatch(updateConnectionMetrics(newMetrics));
      dispatch(setConnectionStatus(SocketStatus.CONNECTED));
      
    } catch (error) {
      dispatch(setConnectionError(error as Error));
      dispatch(setConnectionStatus(SocketStatus.ERROR));
      throw error;
    }
  }, [token, dispatch]);

  const disconnect = useCallback(async () => {
    try {
      const socketService = SocketService.getInstance();
      await socketService.disconnect();
      dispatch(setConnectionStatus(SocketStatus.DISCONNECTED));
      dispatch(setConnectionError(null));
    } catch (error) {
      dispatch(setConnectionError(error as Error));
      throw error;
    }
  }, [dispatch]);

  const retry = useCallback(async () => {
    try {
      const socketService = SocketService.getInstance();
      await socketService.retry();
      const newMetrics = socketService.getMetrics();
      dispatch(updateConnectionMetrics(newMetrics));
      dispatch(setConnectionStatus(SocketStatus.CONNECTED));
    } catch (error) {
      dispatch(setConnectionError(error as Error));
      dispatch(setConnectionStatus(SocketStatus.ERROR));
      throw error;
    }
  }, [dispatch]);

  return {
    status,
    isConnected,
    isConnecting,
    error,
    metrics: metrics || {
      connectionTime: 0,
      lastPingTime: 0,
      totalEvents: 0,
      failedEvents: 0,
      reconnectCount: 0,
      bytesTransferred: 0
    },
    connect,
    disconnect,
    retry
  };
}
