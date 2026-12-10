/**
 * Event Handlers Index
 * 
 * Exports all event handlers and provides initialization functions
 * for integrating handlers with the EventProcessor.
 */

import { EventProcessor } from '../EventProcessor';
import { EventCategory } from '../../../types/socket/SocketTypes';
import { RideEventHandler } from './RideEventHandler';
import { LocationEventHandler } from './LocationEventHandler';
import { ChatEventHandler } from './ChatEventHandler';
import { Logger } from '../../../../utilities/utilityFunctions';
import { SOCKET_EVENTS } from '../../socket/SocketConfig';

// Export all handlers
export { RideEventHandler } from './RideEventHandler';
export { LocationEventHandler } from './LocationEventHandler';
export { ChatEventHandler } from './ChatEventHandler';

/**
 * Initialize and register all event handlers with the EventProcessor
 */
export function initializeEventHandlers(): void {
  try {
    Logger.log('🔧 Initializing event handlers...');

    const eventProcessor = EventProcessor.getInstance();
    
    // Get handler instances
    const rideHandler = RideEventHandler.getInstance();
    const locationHandler = LocationEventHandler.getInstance();
    const chatHandler = ChatEventHandler.getInstance();

    // Register handlers by category
    eventProcessor.addCategoryHandler(EventCategory.RIDE, rideHandler.handle);
    eventProcessor.addCategoryHandler(EventCategory.LOCATION, locationHandler.handle);
    eventProcessor.addCategoryHandler(EventCategory.CHAT, chatHandler.handle);

    Logger.log('✅ Event handlers initialized successfully');

  } catch (error) {
    Logger.error('❌ Error initializing event handlers:', error);
    throw error;
  }
}

/**
 * Subscribe to specific socket events
 */
export function subscribeToSocketEvents(): void {
  try {
    Logger.log('📡 Subscribing to socket events...');

    const eventProcessor = EventProcessor.getInstance();
    const rideHandler = RideEventHandler.getInstance();
    const locationHandler = LocationEventHandler.getInstance();
    const chatHandler = ChatEventHandler.getInstance();

    // Subscribe to ride events
    eventProcessor.subscribe(SOCKET_EVENTS.RIDE_STATUS, rideHandler.handle);
    eventProcessor.subscribe(SOCKET_EVENTS.CANCEL_RIDE, rideHandler.handle);  // Handle cancellation events
    eventProcessor.subscribe(SOCKET_EVENTS.RIDE_OTP, rideHandler.handle);
    eventProcessor.subscribe(SOCKET_EVENTS.COMPLETE_RIDE, rideHandler.handle);
    eventProcessor.subscribe(SOCKET_EVENTS.COMPLETE_POOL_RIDE, rideHandler.handle);
    eventProcessor.subscribe(SOCKET_EVENTS.GET_USER_RIDES, rideHandler.handle);  // Handle getUserRides responses

    // Subscribe to location events
    eventProcessor.subscribe(SOCKET_EVENTS.GET_LIVE_RIDE, locationHandler.handle);

    // Subscribe to chat events
    eventProcessor.subscribe(SOCKET_EVENTS.RECEIVE_CHAT_MESSAGE, chatHandler.handle);
    eventProcessor.subscribe(SOCKET_EVENTS.GET_CHAT_HISTORY, chatHandler.handle);

    Logger.log('✅ Socket event subscriptions completed');

  } catch (error) {
    Logger.error('❌ Error subscribing to socket events:', error);
    throw error;
  }
}

/**
 * Cleanup all event handlers
 */
export function cleanupEventHandlers(): void {
  try {
    Logger.log('🧹 Cleaning up event handlers...');

    // Destroy handler instances
    RideEventHandler.destroy();
    LocationEventHandler.destroy();
    ChatEventHandler.destroy();

    // Clear event processor
    EventProcessor.destroy();

    Logger.log('✅ Event handlers cleaned up successfully');

  } catch (error) {
    Logger.error('❌ Error cleaning up event handlers:', error);
  }
}

/**
 * Get statistics from all handlers
 */
export function getEventHandlerStats(): {
  eventProcessor: any;
  locationThrottle: Map<string, number>;
} {
  try {
    const eventProcessor = EventProcessor.getInstance();
    const locationHandler = LocationEventHandler.getInstance();

    return {
      eventProcessor: eventProcessor.getStats(),
      locationThrottle: locationHandler.getThrottleStatus()
    };

  } catch (error) {
    Logger.error('❌ Error getting event handler stats:', error);
    return {
      eventProcessor: {},
      locationThrottle: new Map()
    };
  }
} 