/**
 * SocketIntegration - High-level Socket Management Service
 * 
 * This service provides a simple interface to:
 * - Initialize the complete socket system
 * - Connect/disconnect with automatic handler registration
 * - Provide FCM fallback integration
 * - Handle authentication and configuration
 */

import { SocketService } from './SocketService';
import { EventProcessor } from '../events/EventProcessor';
import { initializeEventHandlers, subscribeToSocketEvents, cleanupEventHandlers } from '../events/handlers';
import { getSocketConfig, SOCKET_EVENTS } from './SocketConfig';
import { SocketStatus, SocketConnectionOptions } from '../../types/socket/SocketTypes';
import { Logger } from '../../../utilities/utilityFunctions';
import { store } from '../../../redux/store';
import { setConnectionStatus, setConnectionError } from '../../../redux/slice/socketSlice';

export class SocketIntegration {
  private static instance: SocketIntegration | null = null;
  private socketService: SocketService | null = null;
  private eventProcessor: EventProcessor | null = null;
  private isInitialized = false;
  private currentToken: string | null = null;
  private fcmFallbackActive = false;

  private constructor() {
    Logger.log('🔗 SocketIntegration created');
  }

  public static getInstance(): SocketIntegration {
    if (!SocketIntegration.instance) {
      SocketIntegration.instance = new SocketIntegration();
    }
    return SocketIntegration.instance;
  }

  /**
   * Initialize the complete socket system
   */
  public async initialize(authToken: string): Promise<void> {
    try {
      Logger.log('🔗 Initializing socket integration...');

      if (this.isInitialized) {
        Logger.log('⚠️ Socket integration already initialized');
        return;
      }

      this.currentToken = authToken;

      // Initialize core services
      this.socketService = SocketService.getInstance();
      this.eventProcessor = EventProcessor.getInstance();

      // Initialize and register event handlers
      initializeEventHandlers();
      subscribeToSocketEvents();

      // Setup socket event listeners
      this.setupSocketEventListeners();

      this.isInitialized = true;
      Logger.log('✅ Socket integration initialized successfully');

    } catch (error) {
      Logger.error('❌ Error initializing socket integration:', error);
      throw error;
    }
  }

  /**
   * Connect to socket server
   */
  public async connect(): Promise<void> {
    try {
      if (!this.isInitialized) {
        throw new Error('Socket integration not initialized. Call initialize() first.');
      }

      if (!this.currentToken) {
        throw new Error('No authentication token available');
      }

      Logger.log('🔗 Connecting to socket server...');

      const config = getSocketConfig();
      const connectionOptions: SocketConnectionOptions = {
        url: config.url,
        token: this.currentToken,
        timeout: config.timeout
      };

             // Update Redux state
       store.dispatch(setConnectionStatus(SocketStatus.CONNECTING));
       
       // Deactivate FCM fallback when attempting to connect
       this.fcmFallbackActive = false;

      // Connect to socket
      await this.socketService!.connect(connectionOptions);

      // Deactivate FCM fallback when socket connects
      this.fcmFallbackActive = false;

      Logger.log('✅ Socket connected successfully');

         } catch (error) {
       Logger.error('❌ Error connecting to socket:', error);
       
       // Set error status first
       store.dispatch(setConnectionStatus(SocketStatus.ERROR));
       
       // Activate FCM fallback
       this.activateFCMFallback();
       
       // Update Redux state
       const errorObj = error instanceof Error ? error : new Error(String(error));
       store.dispatch(setConnectionError(errorObj));
       
       // Don't throw error - let FCM fallback handle communication
       Logger.log('🔄 Socket connection failed, FCM fallback is now active');
     }
  }

  /**
   * Disconnect from socket server
   */
  public async disconnect(): Promise<void> {
    try {
      Logger.log('🔗 Disconnecting from socket server...');

      if (this.socketService) {
        await this.socketService.disconnect();
      }

      // Activate FCM fallback when socket disconnects
      this.activateFCMFallback();

      Logger.log('✅ Socket disconnected successfully');

    } catch (error) {
      Logger.error('❌ Error disconnecting from socket:', error);
      throw error;
    }
  }

  /**
   * Check if socket is connected
   */
  public isConnected(): boolean {
    return this.socketService?.isConnected() || false;
  }

  /**
   * Get current connection status
   */
  public getStatus(): SocketStatus {
    return this.socketService?.getStatus() || SocketStatus.DISCONNECTED;
  }

  /**
   * Send event through socket
   */
  public emit(event: string, data: any): void {
    try {
      if (!this.socketService || !this.isConnected()) {
        Logger.warn('🔗 Socket not connected, event will be queued or fallback to FCM');
        return;
      }

      this.socketService.emit(event, data);
      Logger.log('📤 Event emitted via socket:', { event, data });

    } catch (error) {
      Logger.error('❌ Error emitting socket event:', { event, error });
    }
  }

  /**
   * Setup socket event listeners for core events
   */
  private setupSocketEventListeners(): void {
    try {
      if (!this.socketService) return;

      // Listen for incoming socket events and route them to EventProcessor
      this.socketService.on(SOCKET_EVENTS.RIDE_STATUS, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.RIDE_STATUS, data);
      });

      this.socketService.on(SOCKET_EVENTS.RIDE_OTP, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.RIDE_OTP, data);
      });

      this.socketService.on(SOCKET_EVENTS.COMPLETE_RIDE, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.COMPLETE_RIDE, data);
      });

      this.socketService.on(SOCKET_EVENTS.COMPLETE_POOL_RIDE, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.COMPLETE_POOL_RIDE, data);
      });

      this.socketService.on(SOCKET_EVENTS.GET_LIVE_RIDE, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.GET_LIVE_RIDE, data);
      });

      this.socketService.on(SOCKET_EVENTS.GET_USER_RIDES, (data) => {
        this.processIncomingEvent(SOCKET_EVENTS.GET_USER_RIDES, data);
      });

      // Chat events
      this.socketService.on(SOCKET_EVENTS.RECEIVE_CHAT_MESSAGE, (data) => {
        Logger.log('💬 [SOCKET_INTEGRATION] Received RECEIVE_CHAT_MESSAGE, routing to processIncomingEvent');
        this.processIncomingEvent(SOCKET_EVENTS.RECEIVE_CHAT_MESSAGE, data);
      });

      this.socketService.on(SOCKET_EVENTS.GET_CHAT_HISTORY, (data) => {
        Logger.log('💬 [SOCKET_INTEGRATION] Received GET_CHAT_HISTORY, routing to processIncomingEvent');
        this.processIncomingEvent(SOCKET_EVENTS.GET_CHAT_HISTORY, data);
      });

      // Handle connection events
      this.socketService.on(SOCKET_EVENTS.CONNECT, () => {
        Logger.log('🔗 Socket connected');
        store.dispatch(setConnectionStatus(SocketStatus.CONNECTED));
        this.fcmFallbackActive = false;
      });

      this.socketService.on(SOCKET_EVENTS.DISCONNECT, () => {
        Logger.log('🔗 Socket disconnected');
        store.dispatch(setConnectionStatus(SocketStatus.DISCONNECTED));
        this.activateFCMFallback();
      });

      this.socketService.on(SOCKET_EVENTS.ERROR, (error) => {
        Logger.error('🔗 Socket error:', error);
        const errorObj = error instanceof Error ? error : new Error(String(error));
        store.dispatch(setConnectionError(errorObj));
        this.activateFCMFallback();
      });

      Logger.log('✅ Socket event listeners setup complete');

    } catch (error) {
      Logger.error('❌ Error setting up socket event listeners:', error);
    }
  }

  /**
   * Process incoming socket event through EventProcessor
   */
  private async processIncomingEvent(eventType: string, data: any): Promise<void> {
    try {
      Logger.log('🔗 [SOCKET_INTEGRATION] Processing incoming event:', {
        eventType,
        dataPreview: Array.isArray(data) ? `Array[${data.length}]` : typeof data,
        hasEventProcessor: !!this.eventProcessor,
        timestamp: new Date().toISOString()
      });

      if (!this.eventProcessor) {
        Logger.error('❌ EventProcessor not available');
        return;
      }

      // Create event context
      const context = {
        source: 'server' as const,
        timestamp: Date.now(),
        connectionId: this.socketService?.getStatus()
      };

      // Process event through EventProcessor
      Logger.log('🔗 [SOCKET_INTEGRATION] Calling EventProcessor.process for:', eventType);
      await this.eventProcessor.process(eventType, data, context);
      Logger.log('✅ [SOCKET_INTEGRATION] EventProcessor.process completed for:', eventType);

    } catch (error) {
      Logger.error('❌ Error processing incoming socket event:', { eventType, error });
    }
  }

  /**
   * Activate FCM fallback mode
   */
  private activateFCMFallback(): void {
    if (!this.fcmFallbackActive) {
      Logger.log('📱 Activating FCM fallback mode');
      this.fcmFallbackActive = true;
      
      // FCM is already initialized in utilities/utilityFunctions.tsx
      // This flag indicates that socket events should fall back to FCM
    }
  }

  /**
   * Check if FCM fallback is active
   */
  public isFCMFallbackActive(): boolean {
    return this.fcmFallbackActive;
  }

  /**
   * Update authentication token
   */
  public updateToken(newToken: string): void {
    this.currentToken = newToken;
    Logger.log('🔗 Authentication token updated');
  }

  /**
   * Get connection metrics
   */
  public getMetrics(): any {
    return this.socketService?.getMetrics() || {};
  }

  /**
   * Retry connection
   */
  public async retry(): Promise<void> {
    try {
      Logger.log('🔗 Retrying socket connection...');
      
      if (this.socketService) {
        await this.socketService.retry();
        this.fcmFallbackActive = false;
      } else {
        await this.connect();
      }

    } catch (error) {
      Logger.error('❌ Error retrying socket connection:', error);
      this.activateFCMFallback();
      throw error;
    }
  }

  /**
   * Cleanup and destroy instance
   */
  public async cleanup(): Promise<void> {
    try {
      Logger.log('🔗 Cleaning up socket integration...');

      // Disconnect if connected
      if (this.isConnected()) {
        await this.disconnect();
      }

      // Cleanup event handlers
      cleanupEventHandlers();

      // Reset state
      this.isInitialized = false;
      this.currentToken = null;
      this.fcmFallbackActive = false;
      this.socketService = null;
      this.eventProcessor = null;

      Logger.log('✅ Socket integration cleaned up successfully');

    } catch (error) {
      Logger.error('❌ Error cleaning up socket integration:', error);
    }
  }

  /**
   * Destroy singleton instance
   */
  public static destroy(): void {
    if (SocketIntegration.instance) {
      SocketIntegration.instance.cleanup();
      SocketIntegration.instance = null;
    }
  }
} 