/**
 * Constants for background tasks
 * These should be used instead of hardcoded strings when defining or calling tasks
 */

import { Colors } from "./Colors";

export const BACKGROUND_TASKS = {
  LOCATION_TRACKING: 'LOCATION_TRACKING_TASK',
  SOCKET_KEEPALIVE: 'SOCKET_KEEPALIVE_TASK',
  RIDE_STATUS_UPDATE: 'RIDE_STATUS_UPDATE_TASK',
};

// Interval durations in milliseconds
export const TASK_INTERVALS = {
  LOCATION_UPDATE: 15000, // 15 seconds
  SOCKET_KEEPALIVE: 60000, // 1 minute
};

// Notification configuration for foreground service (Android)
export const FOREGROUND_SERVICE_CONFIG = {
  notificationTitle: 'LASO Demo',
  notificationBody: 'Tracking your ride in the background',
  notificationColor: Colors.light.googleRed,
}; 