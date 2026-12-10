/**
 * Socket Configuration
 */

import { SocketConfig } from '../../types/socket/SocketTypes';

export const SOCKET_CONFIG: SocketConfig = {
  url: process.env.EXPO_PUBLIC_SOCKET_URL || 'http://10.0.2.2:3000',
  timeout: 10000,
  maxReconnectAttempts: 10,
  reconnectInterval: 3000,
  eventBatchSize: 10,
  eventBatchTimeout: 100,
  maxQueueSize: 1000,
  enableCompression: true,
  enableMetrics: true,
  enableOfflineQueue: true,
  enableBackgroundSync: true,
  performanceThresholds: [
    { metric: 'connectionTime', warning: 1000, critical: 5000 },
    { metric: 'eventLatency', warning: 100, critical: 500 },
    { metric: 'failedEvents', warning: 5, critical: 20 }
  ]
};

// Socket Events based on Ride_API_Documentation.md
export const SOCKET_EVENTS = {
  // Connection Events
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
  PING: 'ping',
  PONG: 'pong',
  
  // Ride Status Events (from backend documentation)
  RIDE_STATUS: 'rideStatus',           // Ride acceptance, cancellation, status updates
  CANCEL_RIDE: 'cancelRide',           // Ride cancellation events (same as rideStatus)
  RIDE_OTP: 'RideOtp',                 // OTP verification responses
  COMPLETE_RIDE: 'completeRide',       // Daily ride completion
  COMPLETE_POOL_RIDE: 'COMPLETE_POOL_RIDE', // Pool ride completion
  
  // Live Tracking Events
  GET_LIVE_RIDE: 'getLiveRide',        // Driver location updates
  GET_USER_RIDES: 'getUserRides',      // User ride history (emit + response)
  
  // Communication Events
  SEND_CHAT_MESSAGE: 'sendChatMessage',     // Send message to driver
  RECEIVE_CHAT_MESSAGE: 'receiveChatMessage', // Receive message from driver
  GET_CHAT_HISTORY: 'getChatHistory',       // Load chat history
  CHAT_HISTORY: 'getChatHistory',           // Alias for GET_CHAT_HISTORY (response)
  
  // System Events
  ERROR: 'error',
  RECONNECT: 'reconnect'
} as const;

export function getSocketConfig(): SocketConfig {
  return SOCKET_CONFIG;
} 
