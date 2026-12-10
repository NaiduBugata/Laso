/**
 * Socket Slice - Redux State Management for Socket Connection
 */

import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  SocketStatus,
  SocketMetrics,
  QueuedEvent,
  PerformanceMetric,
  SocketState
} from '../../src/types/socket/SocketTypes';

const initialState: SocketState = {
  connection: {
    status: SocketStatus.DISCONNECTED,
    error: null,
    metrics: {
      connectionTime: 0,
      lastPingTime: 0,
      totalEvents: 0,
      failedEvents: 0,
      reconnectCount: 0,
      bytesTransferred: 0
    },
    lastConnected: null
  },
  events: {
    queue: [],
    processing: false,
    failed: []
  },
  performance: {
    metrics: [],
    thresholds: [],
    alerts: []
  }
};

// Helper to serialize errors
const serializeError = (error: Error | null): any => {
  if (!error) return null;
  return {
    message: error.message,
    name: error.name,
    stack: error.stack
  };
};

const socketSlice = createSlice({
  name: 'socket',
  initialState,
  reducers: {
    setConnectionStatus: (state, action: PayloadAction<SocketStatus>) => {
      state.connection.status = action.payload;
      if (action.payload === SocketStatus.CONNECTED) {
        state.connection.lastConnected = Date.now();
        state.connection.error = null;
      }
    },

    setConnectionError: (state, action: PayloadAction<Error | null>) => {
      state.connection.error = serializeError(action.payload);
      if (action.payload) {
        state.connection.status = SocketStatus.ERROR;
      }
    },

    updateConnectionMetrics: (state, action: PayloadAction<Partial<SocketMetrics>>) => {
      state.connection.metrics = {
        ...state.connection.metrics,
        ...action.payload
      };
    },

    addToEventQueue: (state, action: PayloadAction<QueuedEvent>) => {
      state.events.queue.push(action.payload);
    },

    removeFromEventQueue: (state, action: PayloadAction<string>) => {
      state.events.queue = state.events.queue.filter(
        event => event.id !== action.payload
      );
    },

    clearEventQueue: (state) => {
      state.events.queue = [];
    },

    addPerformanceMetric: (state, action: PayloadAction<PerformanceMetric>) => {
      state.performance.metrics.push(action.payload);
      
      // Keep only last 100 metrics
      if (state.performance.metrics.length > 100) {
        state.performance.metrics = state.performance.metrics.slice(-100);
      }
    }
  }
});

export const {
  setConnectionStatus,
  setConnectionError,
  updateConnectionMetrics,
  addToEventQueue,
  removeFromEventQueue,
  clearEventQueue,
  addPerformanceMetric
} = socketSlice.actions;

export default socketSlice.reducer;
