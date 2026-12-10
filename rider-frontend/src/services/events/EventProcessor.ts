/**
 * EventProcessor - Business Logic Layer Core
 * 
 * This service handles:
 * - Event routing based on categories
 * - Event validation and processing
 * - Redux state updates
 * - Side effect management
 */

import {
  IEventProcessor,
  EventCategory,
  EventContext,
  ProcessedEvent,
  EventHandler,
  EventSubscription,
  SocketError,
  SocketErrorType
} from '../../types/socket/SocketTypes';
import { Logger } from '../../../utilities/utilityFunctions';
import { store } from '../../../redux/store';

export class EventProcessor implements IEventProcessor {
  private static instance: EventProcessor | null = null;
  private subscriptions: Map<string, EventSubscription> = new Map();
  private subscriptionCounter = 0;
  
  // Event handlers by category
  private categoryHandlers: Map<EventCategory, EventHandler[]> = new Map();

  private constructor() {
    Logger.log('🔄 EventProcessor instance created');
    this.initializeCategoryHandlers();
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): EventProcessor {
    if (!EventProcessor.instance) {
      EventProcessor.instance = new EventProcessor();
    }
    return EventProcessor.instance;
  }

  /**
   * Process incoming event
   */
  public async process<T>(
    event: string, 
    data: T, 
    context: EventContext
  ): Promise<ProcessedEvent<T>> {
    try {
      Logger.log('🔄 Processing event:', { event, context });
      
      // Determine event category
      const category = this.determineEventCategory(event);
      
      // Create processed event
      const processedEvent: ProcessedEvent<T> = {
        id: `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        category,
        type: event,
        data,
        context,
        processed: true
      };

      // Validate event
      this.validateEvent(processedEvent);

      // Route to appropriate handlers
      await this.routeEvent(processedEvent);

      // Mark as processed
      processedEvent.processed = true;
      
      Logger.log('✅ Event processed successfully:', { event, category });
      
      return processedEvent;
      
    } catch (error) {
      Logger.error('❌ Error processing event:', { event, error });
      throw new SocketError(
        SocketErrorType.EVENT_PROCESSING_FAILED,
        `Failed to process event: ${event}`,
        { event, data, context, error }
      );
    }
  }

  /**
   * Subscribe to specific event types
   */
  public subscribe<T>(eventType: string, handler: EventHandler<T>): string {
    const subscriptionId = `proc_${++this.subscriptionCounter}`;
    
    Logger.log('📥 Subscribing to event type:', { eventType, subscriptionId });
    
    const subscription: EventSubscription = {
      id: subscriptionId,
      eventType,
      handler: handler as EventHandler,
      context: { timestamp: Date.now() }
    };
    
    this.subscriptions.set(subscriptionId, subscription);
    
    return subscriptionId;
  }

  /**
   * Unsubscribe from events
   */
  public unsubscribe(subscriptionId: string): void {
    Logger.log('📤 Unsubscribing from event:', { subscriptionId });
    
    if (this.subscriptions.has(subscriptionId)) {
      this.subscriptions.delete(subscriptionId);
      Logger.log('✅ Unsubscribed successfully');
    } else {
      Logger.warn('⚠️ Subscription not found:', { subscriptionId });
    }
  }

  /**
   * Get all active subscriptions
   */
  public getSubscriptions(): EventSubscription[] {
    return Array.from(this.subscriptions.values());
  }

  /**
   * Clear all subscriptions
   */
  public clear(): void {
    Logger.log('🧹 Clearing all event subscriptions');
    this.subscriptions.clear();
  }

  /**
   * Initialize category handlers
   */
  private initializeCategoryHandlers(): void {
    // Initialize empty handler arrays for each category
    Object.values(EventCategory).forEach(category => {
      this.categoryHandlers.set(category, []);
    });
  }

  /**
   * Determine event category from event name
   */
  private determineEventCategory(event: string): EventCategory {
    const lowerEvent = event.toLowerCase();
    
    // Handle specific location events first (before general ride check)
    if (lowerEvent === 'getliveride' || lowerEvent.includes('location')) {
      return EventCategory.LOCATION;
    }
    
    if (lowerEvent.includes('ride')) {
      return EventCategory.RIDE;
    }
    if (lowerEvent.includes('chat') || lowerEvent.includes('message')) {
      return EventCategory.CHAT;
    }
    if (lowerEvent.includes('notification')) {
      return EventCategory.NOTIFICATION;
    }
    
    return EventCategory.SYSTEM;
  }

  /**
   * Validate event structure
   */
  private validateEvent<T>(event: ProcessedEvent<T>): void {
    if (!event.id || !event.type || !event.context) {
      throw new SocketError(
        SocketErrorType.EVENT_PROCESSING_FAILED,
        'Invalid event structure',
        event
      );
    }
    
    if (!event.context.timestamp) {
      throw new SocketError(
        SocketErrorType.EVENT_PROCESSING_FAILED,
        'Event context missing timestamp',
        event
      );
    }
  }

  /**
   * Route event to appropriate handlers
   */
  private async routeEvent<T>(event: ProcessedEvent<T>): Promise<void> {
    try {
      // Route to category handlers
      const handlers = this.categoryHandlers.get(event.category) || [];
      
      if (handlers.length > 0) {
        await Promise.all(handlers.map(handler => handler(event)));
      }
      
      // Route to specific event subscriptions
      const specificHandlers = Array.from(this.subscriptions.values())
        .filter(sub => sub.eventType === event.type)
        .map(sub => sub.handler);
      
      if (specificHandlers.length > 0) {
        await Promise.all(specificHandlers.map(handler => handler(event)));
      }
      
      // Route to Redux store based on category
      await this.updateReduxStore(event);
      
    } catch (error) {
      Logger.error('❌ Error routing event:', { event: event.type, error });
      throw error;
    }
  }

  /**
   * Update Redux store based on event
   */
  private async updateReduxStore<T>(event: ProcessedEvent<T>): Promise<void> {
    try {
      // This will be expanded in Phase 3 with specific Redux actions
      // For now, we'll just log the intent
      Logger.log('📊 Would update Redux store:', { 
        category: event.category, 
        type: event.type 
      });
      
      // Example of how Redux updates will work:
      switch (event.category) {
        case EventCategory.RIDE:
          // store.dispatch(updateRide(event.data));
          break;
          
        case EventCategory.LOCATION:
          // store.dispatch(updateDriverLocation(event.data));
          break;
          
        case EventCategory.CHAT:
          // store.dispatch(addChatMessage(event.data));
          break;
          
        case EventCategory.SYSTEM:
          // store.dispatch(updateSystemStatus(event.data));
          break;
          
        default:
          Logger.log('ℹ️ No Redux handler for category:', event.category);
      }
      
    } catch (error) {
      Logger.error('❌ Error updating Redux store:', { event: event.type, error });
      // Don't throw here - Redux update failure shouldn't break event processing
    }
  }

  /**
   * Add category handler
   */
  public addCategoryHandler(category: EventCategory, handler: EventHandler): void {
    const handlers = this.categoryHandlers.get(category) || [];
    handlers.push(handler);
    this.categoryHandlers.set(category, handlers);
    
    Logger.log('📝 Added category handler:', { category });
  }

  /**
   * Remove category handler
   */
  public removeCategoryHandler(category: EventCategory, handler: EventHandler): void {
    const handlers = this.categoryHandlers.get(category) || [];
    const index = handlers.indexOf(handler);
    
    if (index > -1) {
      handlers.splice(index, 1);
      this.categoryHandlers.set(category, handlers);
      Logger.log('🗑️ Removed category handler:', { category });
    }
  }

  /**
   * Get processing statistics
   */
  public getStats(): {
    totalSubscriptions: number;
    subscriptionsByCategory: Record<EventCategory, number>;
    activeHandlers: Record<EventCategory, number>;
  } {
    const subscriptionsByCategory = {} as Record<EventCategory, number>;
    const activeHandlers = {} as Record<EventCategory, number>;
    
    // Initialize counts
    Object.values(EventCategory).forEach(category => {
      subscriptionsByCategory[category] = 0;
      activeHandlers[category] = this.categoryHandlers.get(category)?.length || 0;
    });
    
    // Count subscriptions by category
    Array.from(this.subscriptions.values()).forEach(sub => {
      const category = this.determineEventCategory(sub.eventType);
      subscriptionsByCategory[category]++;
    });
    
    return {
      totalSubscriptions: this.subscriptions.size,
      subscriptionsByCategory,
      activeHandlers
    };
  }

  /**
   * Cleanup and destroy instance (for testing)
   */
  public static destroy(): void {
    if (EventProcessor.instance) {
      EventProcessor.instance.clear();
      EventProcessor.instance = null;
    }
  }
} 