/**
 * SocketService - Core Transport Layer Service
 * 
 * This is the heart of our new socket architecture implementing:
 * - Singleton pattern for single connection
 * - Event-driven architecture
 * - Automatic reconnection with exponential backoff
 * - Performance monitoring
 * - Event queuing during disconnection
 */

import { io, Socket } from 'socket.io-client';
import {
  ISocketService,
  SocketConnectionOptions,
  SocketStatus,
  SocketMetrics,
  EventPriority,
  QueuedEvent,
  SocketError,
  SocketErrorType,
  EventHandler
} from '../../types/socket/SocketTypes';
import { Logger } from '../../../utilities/utilityFunctions';
import { LASO_SIMULATION_MODE } from '../simulation/runtime';

export class SocketService implements ISocketService {
  private static instance: SocketService | null = null;
  private socket: Socket | null = null;
  private status: SocketStatus = SocketStatus.DISCONNECTED;
  private options: SocketConnectionOptions | null = null;
  private subscriptions: Map<string, { event: string; handler: EventHandler; boundListener?: (data: any) => void }> = new Map();
  private connectPromise: Promise<void> | null = null;
  private subscriptionCounter = 0;
  private eventQueue: QueuedEvent[] = [];

  // Metrics
  private metrics: SocketMetrics = {
    connectionTime: 0,
    lastPingTime: 0,
    totalEvents: 0,
    failedEvents: 0,
    reconnectCount: 0,
    bytesTransferred: 0
  };

  private constructor() {
    Logger.log('🔌 SocketService instance created');
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): SocketService {
    if (!SocketService.instance) {
      SocketService.instance = new SocketService();
    }
    return SocketService.instance;
  }

  /**
   * Connect to the legacy socket server when simulation mode is disabled
   * 
   * Key changes to match working driver app:
   * - transports: ['websocket'] only (NOT polling)
   * - Dual auth: auth.token + extraHeaders.Authorization 
   * - reconnectionAttempts: 100, reconnectionDelay: 3000
   * - Let Socket.IO handle reconnection automatically
   */
  public async connect(options: SocketConnectionOptions): Promise<void> {
    if (LASO_SIMULATION_MODE) {
      this.setStatus(SocketStatus.DISCONNECTED);
      Logger.log('Socket transport is disabled in LASO simulation mode.');
      return;
    }

    const cleanIncomingToken = options.token.replace('Bearer ', '');
    const currentCleanToken = this.options?.token?.replace('Bearer ', '');
    if (
      this.connectPromise &&
      this.options?.url === options.url &&
      currentCleanToken === cleanIncomingToken
    ) {
      return this.connectPromise;
    }
    if (
      this.isConnected() &&
      this.options?.url === options.url &&
      currentCleanToken === cleanIncomingToken
    ) {
      return;
    }

    const runConnect = async () => {
      try {
        Logger.log('🔌 Connecting to socket server:', { url: options.url });

        if (this.socket) {
          this.socket.removeAllListeners();
          this.socket.disconnect();
          this.socket = null;
        }

        // Store options FIRST, before any potential failures
        this.options = { ...options }; // Create a copy to ensure it's preserved
        this.setStatus(SocketStatus.CONNECTING);

        const startTime = Date.now();

        // Clean token (remove existing Bearer prefix if present)
        const cleanToken = cleanIncomingToken;

        Logger.log('🚗 Transport: [websocket] only');
        Logger.log('🚗 Reconnection: 100 attempts, 3000ms delay');

        // Create the legacy socket connection.
        this.socket = io(options.url, {
          transports: ['websocket'], // EXACT MATCH: WebSocket only, NOT polling
          auth: {
            token: `Bearer ${cleanToken}` // Socket.IO auth object
          },
          extraHeaders: {
            Authorization: `Bearer ${cleanToken}` // HTTP Authorization header - CRITICAL!
          },
          reconnection: true,
          reconnectionAttempts: 100, // EXACT MATCH: 100 attempts like driver app
          reconnectionDelay: 3000, // EXACT MATCH: 3000ms delay like driver app
          timeout: options.timeout || 10000,
          autoConnect: true,
          forceNew: true
        });

        // Setup event handlers
        this.setupSocketHandlers();

        // Wait for connection
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new SocketError(
              SocketErrorType.CONNECTION_FAILED,
              'Connection timeout'
            ));
          }, options.timeout || 10000);

          this.socket!.once('connect', () => {
            clearTimeout(timeout);
            this.metrics.connectionTime = Date.now() - startTime;
            this.setStatus(SocketStatus.CONNECTED);
            Logger.log('✅ Socket connected successfully');
            resolve();
          });

          this.socket!.once('connect_error', (error) => {
            clearTimeout(timeout);
            Logger.error('❌ Socket connection error:', error);
            reject(new SocketError(
              SocketErrorType.CONNECTION_FAILED,
              error.message,
              error
            ));
          });
        });

        // Process any queued events
        await this.processQueuedEvents();

      } catch (error) {
        this.setStatus(SocketStatus.ERROR);
        throw error;
      }
    };

    this.connectPromise = runConnect().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  /**
   * Disconnect from socket server
   */
  public async disconnect(): Promise<void> {
    try {
      Logger.log('🔌 Disconnecting from socket server');
      
      if (this.socket) {
        this.socket.removeAllListeners();
        this.socket.disconnect();
        this.socket = null;
      }
      
      this.setStatus(SocketStatus.DISCONNECTED);
      this.subscriptions.clear();
      
      Logger.log('✅ Socket disconnected successfully');
      
    } catch (error) {
      Logger.error('❌ Error during disconnect:', error);
      throw error;
    }
  }

  /**
   * Emit event to server
   */
  public emit(event: string, data: any, priority: EventPriority = EventPriority.NORMAL): void {
    try {
      const eventId = this.generateEventId();
      
      Logger.log('📤 Emitting event:', { event, priority, eventId });
      
      if (this.isConnected() && this.socket) {
        // Send immediately if connected
        this.socket.emit(event, data);
        this.metrics.totalEvents++;
        
      } else {
        // Queue for later if not connected
        const queuedEvent: QueuedEvent = {
          id: eventId,
          event,
          data,
          timestamp: Date.now(),
          priority,
          retries: 0
        };
        
        this.eventQueue.push(queuedEvent);
        Logger.log('📝 Event queued for later transmission:', { event, eventId });
      }
      
    } catch (error) {
      this.metrics.failedEvents++;
      Logger.error('❌ Failed to emit event:', { event, error });
      throw new SocketError(
        SocketErrorType.EVENT_PROCESSING_FAILED,
        `Failed to emit event: ${event}`,
        { event, data, error }
      );
    }
  }

  /**
   * Subscribe to events
   */
  public on(event: string, handler: EventHandler): string {
    const subscriptionId = `sub_${++this.subscriptionCounter}`;
    const boundListener = (data: any) => {
      Logger.log('📥 [SUBSCRIPTION] Event received through subscription:', event);
      this.handleIncomingEvent(event, data, handler);
    };

    Logger.log('📥 [SUBSCRIPTION] Subscribing to event:', {
      event,
      subscriptionId,
      hasSocket: !!this.socket,
      socketConnected: this.socket?.connected
    });

    this.subscriptions.set(subscriptionId, { event, handler, boundListener });

    // Register immediately if socket exists
    if (this.socket) {
      Logger.log('📥 [SUBSCRIPTION] Registering listener immediately for:', event);
      this.socket.on(event, boundListener);
    } else {
      Logger.log('📥 [SUBSCRIPTION] Socket not available, will register in setupSocketHandlers');
    }

    return subscriptionId;
  }

  /**
   * Unsubscribe from events
   */
  public off(subscriptionId: string): void {
    Logger.log('📤 Unsubscribing:', { subscriptionId });

    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      if (this.socket && subscription.boundListener) {
        this.socket.off(subscription.event, subscription.boundListener);
      }
      this.subscriptions.delete(subscriptionId);
    }
  }

  /**
   * Get current connection status
   */
  public getStatus(): SocketStatus {
    return this.status;
  }

  /**
   * Get performance metrics
   */
  public getMetrics(): SocketMetrics {
    return { ...this.metrics };
  }

  /**
   * Check if connected
   */
  public isConnected(): boolean {
    return this.status === SocketStatus.CONNECTED && this.socket?.connected === true;
  }

  /**
   * Retry connection
   */
  public async retry(): Promise<void> {
    if (this.options) {
      this.metrics.reconnectCount++;
      await this.connect(this.options);
    } else {
      throw new SocketError(
        SocketErrorType.CONNECTION_FAILED,
        'No connection options available for retry'
      );
    }
  }

  /**
   * Setup socket event handlers
   */
  private setupSocketHandlers(): void {
    if (!this.socket) return;

    // =====================================
    // 🔧 REGISTER STORED SUBSCRIPTIONS
    // =====================================
    
    // Register all previously stored subscriptions
    for (const [subscriptionId, entry] of this.subscriptions.entries()) {
      Logger.log('🔧 Registering stored subscription:', { subscriptionId, event: entry.event });
      const boundListener = entry.boundListener || ((data: any) => {
        this.handleIncomingEvent(entry.event, data, entry.handler);
      });
      entry.boundListener = boundListener;
      this.socket.on(entry.event, boundListener);
    }

    // =====================================
    // 🔍 COMPREHENSIVE EVENT DEBUGGING
    // =====================================
    
    // Catch ALL incoming events for debugging
    this.socket.onAny((eventName: string, ...args: any[]) => {
      Logger.log('🔍 [SOCKET] RAW EVENT RECEIVED:', {
        eventName,
        data: args,
        timestamp: new Date().toISOString(),
        socketId: this.socket?.id,
        connected: this.socket?.connected
      });
    });

    // Connection events
    this.socket.on('connect', () => {
      Logger.log('🔗 Socket connected');
      Logger.log('🔗 Socket ID:', this.socket?.id);
      this.setStatus(SocketStatus.CONNECTED);
    });

    this.socket.on('disconnect', (reason) => {
      Logger.log('🔌 Socket disconnected:', reason);
      this.setStatus(SocketStatus.DISCONNECTED);
      
      // Let Socket.IO handle reconnection automatically (like driver app)
      Logger.log('🔄 Socket.IO will auto-reconnect with configured settings');
    });

    this.socket.on('connect_error', (error) => {
      Logger.error('❌ Socket connection error:', error);
      this.setStatus(SocketStatus.ERROR);
      
      // Let Socket.IO handle reconnection automatically (like driver app)
      Logger.log('🔄 Socket.IO will retry connection automatically');
    });

    this.socket.on('reconnect', () => {
      Logger.log('🔄 Socket reconnected');
      this.setStatus(SocketStatus.CONNECTED);
      this.processQueuedEvents();
    });

    this.socket.on('reconnecting', () => {
      Logger.log('🔄 Socket reconnecting...');
      this.setStatus(SocketStatus.RECONNECTING);
    });

    this.socket.on('pong', () => {
      this.metrics.lastPingTime = Date.now();
    });

    // =====================================
    // 🎯 SPECIFIC RIDE EVENT DEBUGGING  
    // =====================================
    
    // Debug ride-specific events
    this.socket.on('rideStatus', (data: any) => {
      Logger.log('🚗 [RIDE] rideStatus event received:', {
        data,
        timestamp: new Date().toISOString(),
        isRideAcceptance: data?.data?.status === 14 || data?.message?.includes('accepted'),
        driverInfo: data?.data?.driver_info,
        status: data?.data?.status
      });
    });

    this.socket.on('cancelRide', (data: any) => {
      Logger.log('🚫 [RIDE] cancelRide event received:', {
        data,
        timestamp: new Date().toISOString(),
        isCancellation: data?.status === 10 || data?.status === 11 || data?.message?.includes('cancel'),
        rootStatus: data?.status,
        nestedStatus: data?.data?.status,
        message: data?.message
      });
    });

    this.socket.on('RideOtp', (data: any) => {
      Logger.log('🔐 [RIDE] RideOtp event received:', data);
    });

    this.socket.on('completeRide', (data: any) => {
      Logger.log('✅ [RIDE] completeRide event received:', data);
    });

    this.socket.on('COMPLETE_POOL_RIDE', (data: any) => {
      Logger.log('🏊 [RIDE] COMPLETE_POOL_RIDE event received:', data);
    });

    this.socket.on('getLiveRide', (data: any) => {
      Logger.log('📍 [LOCATION] getLiveRide event received:', {
        driverId: data?.data?.driverId,
        location: data?.data?.location,
        rideId: data?.data?.rideId
      });
    });

    // =====================================
    // 💬 CHAT EVENT DEBUGGING  
    // =====================================
    
    this.socket.on('receiveChatMessage', (data: any) => {
      Logger.log('💬 [SOCKET] receiveChatMessage event received:', {
        data,
        timestamp: new Date().toISOString(),
        dataType: typeof data,
        isArray: Array.isArray(data)
      });
    });

    this.socket.on('getChatHistory', (data: any) => {
      Logger.log('💬 [SOCKET] getChatHistory event received:', {
        data,
        timestamp: new Date().toISOString(),
        dataType: typeof data,
        isArray: Array.isArray(data),
        messageCount: data?.data?.length || 'unknown'
      });
    });

    // =====================================
    // 🚨 ERROR AND UNKNOWN EVENT DEBUGGING
    // =====================================
    
    this.socket.on('error', (error: any) => {
      Logger.error('🚨 [SOCKET] Error event received:', error);
    });

    // Catch any events that might be sent with different names
    const possibleRideEvents = [
      'ride_accepted', 'ride_status', 'rideAccepted', 'ride_update',
      'driver_accepted', 'ride_confirmation', 'status_update',
      'cancel_ride', 'ride_cancelled', 'rideCancelled', 'cancelRide'
    ];

    possibleRideEvents.forEach(eventName => {
      this.socket!.on(eventName, (data: any) => {
        Logger.log(`🔍 [ALTERNATIVE] ${eventName} event received:`, data);
      });
    });
  }

  /**
   * Handle incoming events
   */
  private handleIncomingEvent(event: string, data: any, handler: EventHandler): void {
    try {
      Logger.log('📥 Received event:', { event });
      
      // Create processed event
      const processedEvent = {
        id: this.generateEventId(),
        category: this.getEventCategory(event),
        type: event,
        data,
        context: {
          timestamp: Date.now(),
          source: 'server' as const
        },
        processed: false
      };

      // Call handler
      handler(processedEvent);
      
      // Update metrics
      this.metrics.totalEvents++;
      
    } catch (error) {
      this.metrics.failedEvents++;
      Logger.error('❌ Error handling incoming event:', { event, error });
    }
  }

  /**
   * Handle reconnection logic - simplified to match driver app
   */
  private async handleReconnection(): Promise<void> {
    if (!this.options) return;
    
    // Driver app uses Socket.IO's built-in reconnection with:
    // reconnectionAttempts: 100, reconnectionDelay: 3000
    // Let Socket.IO handle the reconnection automatically
    Logger.log('🔄 Socket.IO will handle reconnection automatically');
    Logger.log('🔄 Reconnection config: 100 attempts, 3000ms delay');
  }

  /**
   * Process queued events
   */
  private async processQueuedEvents(): Promise<void> {
    if (!this.isConnected() || this.eventQueue.length === 0) return;
    
    Logger.log('📝 Processing queued events:', { count: this.eventQueue.length });
    
    const events = [...this.eventQueue];
    this.eventQueue = [];
    
    for (const event of events) {
      if (this.socket) {
        try {
          this.socket.emit(event.event, event.data);
          Logger.log('✅ Queued event sent:', { event: event.event, id: event.id });
        } catch (error) {
          Logger.error('❌ Failed to send queued event:', { event: event.event, error });
        }
      }
    }
  }

  /**
   * Set connection status
   */
  private setStatus(status: SocketStatus): void {
    if (this.status !== status) {
      const oldStatus = this.status;
      this.status = status;
      
      Logger.log('🔄 Socket status changed:', { from: oldStatus, to: status });
    }
  }

  /**
   * Generate unique event ID
   */
  private generateEventId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get event category for routing
   */
  private getEventCategory(event: string): any {
    if (event.includes('ride') || event.includes('RIDE')) return 'ride';
    if (event.includes('location') || event.includes('LOCATION')) return 'location';
    if (event.includes('chat') || event.includes('MESSAGE')) return 'chat';
    return 'system';
  }

  /**
   * Get socket instance for debugging purposes
   */
  public getSocket(): Socket | null {
    return this.socket;
  }

  /**
   * Cleanup and destroy instance (for testing)
   */
  public static destroy(): void {
    if (SocketService.instance) {
      SocketService.instance.disconnect();
      SocketService.instance = null;
    }
  }


} 