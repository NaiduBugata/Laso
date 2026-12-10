/**
 * Core Socket Types for Scalable Architecture
 * 
 * These types define the contracts for our new 3-layer socket architecture:
 * - Transport Layer (Socket Service)
 * - Business Logic Layer (Event Processors)
 * - Presentation Layer (Hooks)
 */

// =============================================================================
// TRANSPORT LAYER TYPES
// =============================================================================

export enum SocketStatus {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  RECONNECTING = 'reconnecting',
  ERROR = 'error'
}

export enum ConnectionStrategy {
  WEBSOCKET = 'websocket',
  LONG_POLLING = 'longpolling',
  OFFLINE = 'offline'
}

export interface SocketConnectionOptions {
  url: string;
  token: string;
  timeout?: number;
  maxReconnectAttempts?: number;
  reconnectInterval?: number;
  enableCompression?: boolean;
}

export interface SocketMetrics {
  connectionTime: number;
  lastPingTime: number;
  totalEvents: number;
  failedEvents: number;
  reconnectCount: number;
  bytesTransferred: number;
}

export interface QueuedEvent {
  id: string;
  event: string;
  data: any;
  timestamp: number;
  priority: EventPriority;
  retries: number;
}

export enum EventPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  CRITICAL = 4
}

// =============================================================================
// BUSINESS LOGIC LAYER TYPES
// =============================================================================

export enum EventCategory {
  RIDE = 'ride',
  LOCATION = 'location',
  CHAT = 'chat',
  SYSTEM = 'system',
  NOTIFICATION = 'notification'
}

export interface EventContext {
  userId?: string;
  rideId?: string;
  driverId?: string;
  timestamp: number;
  source: 'server' | 'client';
}

export interface ProcessedEvent<T = any> {
  id: string;
  category: EventCategory;
  type: string;
  data: T;
  context: EventContext;
  processed: boolean;
  error?: string;
}

export interface EventHandler<T = any> {
  (event: ProcessedEvent<T>): void | Promise<void>;
}

export interface EventSubscription {
  id: string;
  eventType: string;
  handler: EventHandler;
  context?: any;
}

// =============================================================================
// RIDE EVENT TYPES
// =============================================================================

export enum RideEventType {
  RIDE_REQUESTED = 'RIDE_REQUESTED',
  RIDE_ACCEPTED = 'RIDE_ACCEPTED',
  RIDE_STARTED = 'RIDE_STARTED',
  RIDE_COMPLETED = 'RIDE_COMPLETED',
  RIDE_CANCELLED = 'RIDE_CANCELLED',
  DRIVER_ASSIGNED = 'DRIVER_ASSIGNED',
  DRIVER_LOCATION_UPDATE = 'DRIVER_LOCATION_UPDATE',
  FARE_CALCULATED = 'FARE_CALCULATED',
  PAYMENT_PROCESSED = 'PAYMENT_PROCESSED'
}

export interface FareUpdate {
  rideId: string;
  baseFare: number;
  distance: number;
  duration: number;
  totalFare: number;
  currency: string;
  breakdown?: {
    baseFare: number;
    distanceFare: number;
    timeFare: number;
    surge: number;
    taxes: number;
    discount: number;
  };
}

export interface RideEventData {
  rideId: string;
  status: number;
  ride?: any; // Full ride object
  driver?: any; // Driver information
  location?: LocationUpdate;
  fare?: FareUpdate;
  message?: string;
}

// =============================================================================
// LOCATION EVENT TYPES
// =============================================================================

export enum LocationEventType {
  DRIVER_LOCATION_UPDATE = 'DRIVER_LOCATION_UPDATE',
  USER_LOCATION_UPDATE = 'USER_LOCATION_UPDATE',
  ROUTE_UPDATE = 'ROUTE_UPDATE',
  ETA_UPDATE = 'ETA_UPDATE'
}

export interface LocationUpdate {
  driverId: string;
  rideId: string;
  coordinates: [number, number]; // [latitude, longitude]
  heading: number;
  speed: number;
  accuracy: number;
  timestamp: number;
  segmentId?: string;
}

export interface RouteUpdate {
  rideId: string;
  polyline: string;
  distance: number;
  duration: number;
  eta: number;
}

// =============================================================================
// CHAT EVENT TYPES
// =============================================================================

export enum ChatEventType {
  MESSAGE_SENT = 'MESSAGE_SENT',
  MESSAGE_RECEIVED = 'MESSAGE_RECEIVED',
  MESSAGE_DELIVERED = 'MESSAGE_DELIVERED',
  MESSAGE_READ = 'MESSAGE_READ',
  TYPING_START = 'TYPING_START',
  TYPING_STOP = 'TYPING_STOP'
}

export interface ChatMessage {
  id: string;
  rideId: string;
  senderId: string;
  senderType: 'user' | 'driver';
  message: string;
  timestamp: number;
  delivered: boolean;
  read: boolean;
}

// =============================================================================
// SYSTEM EVENT TYPES
// =============================================================================

export enum SystemEventType {
  CONNECTION_STATUS = 'CONNECTION_STATUS',
  APP_STATE_CHANGE = 'APP_STATE_CHANGE',
  NOTIFICATION_RECEIVED = 'NOTIFICATION_RECEIVED',
  ERROR_OCCURRED = 'ERROR_OCCURRED',
  PERFORMANCE_METRIC = 'PERFORMANCE_METRIC'
}

export interface SystemEventData {
  type: SystemEventType;
  status?: SocketStatus;
  error?: Error;
  metric?: PerformanceMetric;
  data?: any;
}

// =============================================================================
// PERFORMANCE TYPES
// =============================================================================

export interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  context?: Record<string, any>;
}

export interface PerformanceThreshold {
  metric: string;
  warning: number;
  critical: number;
}

// =============================================================================
// PRESENTATION LAYER TYPES
// =============================================================================

export interface UseSocketConnectionResult {
  status: SocketStatus;
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  metrics: SocketMetrics;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  retry: () => Promise<void>;
}

export interface UseRideEventsResult {
  ride: any | null;
  status: number;
  driver: any | null;
  isLoading: boolean;
  error: Error | null;
  events: RideEventData[];
}

export interface UseDriverLocationResult {
  location: LocationUpdate | null;
  isLocationStale: boolean;
  lastUpdate: number;
  isTracking: boolean;
  error: Error | null;
}

export interface UseChatResult {
  messages: ChatMessage[];
  isLoading: boolean;
  error: Error | null;
  sendMessage: (message: string) => Promise<void>;
  markAsRead: (messageId: string) => void;
  isTyping: boolean;
  startTyping: () => void;
  stopTyping: () => void;
}

// =============================================================================
// STATE MANAGEMENT TYPES
// =============================================================================

export interface SocketState {
  connection: {
    status: SocketStatus;
    error: Error | null;
    metrics: SocketMetrics;
    lastConnected: number | null;
  };
  events: {
    queue: QueuedEvent[];
    processing: boolean;
    failed: QueuedEvent[];
  };
  performance: {
    metrics: PerformanceMetric[];
    thresholds: PerformanceThreshold[];
    alerts: string[];
  };
}

export interface RideState {
  byId: Record<string, any>;
  allIds: string[];
  activeRideId: string | null;
  events: Record<string, RideEventData[]>;
  loading: Record<string, boolean>;
  errors: Record<string, Error>;
}

export interface DriverState {
  byId: Record<string, any>;
  locations: Record<string, LocationUpdate>;
  routes: Record<string, RouteUpdate>;
  lastUpdate: Record<string, number>;
}

export interface ChatState {
  byRideId: Record<string, ChatMessage[]>;
  typing: Record<string, boolean>;
  unreadCounts: Record<string, number>;
  loading: Record<string, boolean>;
  errors: Record<string, Error>;
}

// =============================================================================
// SERVICE INTERFACES
// =============================================================================

export interface ISocketService {
  connect(options: SocketConnectionOptions): Promise<void>;
  disconnect(): Promise<void>;
  emit(event: string, data: any, priority?: EventPriority): void;
  on(event: string, handler: EventHandler): string; // Returns subscription ID
  off(subscriptionId: string): void;
  getStatus(): SocketStatus;
  getMetrics(): SocketMetrics;
  isConnected(): boolean;
  retry(): Promise<void>;
}

export interface IEventProcessor {
  process<T>(event: string, data: T, context: EventContext): Promise<ProcessedEvent<T>>;
  subscribe<T>(eventType: string, handler: EventHandler<T>): string;
  unsubscribe(subscriptionId: string): void;
  getSubscriptions(): EventSubscription[];
  clear(): void;
}

export interface IConnectionManager {
  connect(options: SocketConnectionOptions): Promise<void>;
  disconnect(): Promise<void>;
  getStrategy(): ConnectionStrategy;
  switchStrategy(strategy: ConnectionStrategy): Promise<void>;
  isHealthy(): boolean;
  getMetrics(): SocketMetrics;
}

export interface IEventQueue {
  enqueue(event: QueuedEvent): void;
  dequeue(): QueuedEvent | null;
  peek(): QueuedEvent | null;
  size(): number;
  clear(): void;
  failed(): QueuedEvent[];
  retry(eventId: string): void;
}

export interface IPerformanceTracker {
  track(metric: PerformanceMetric): void;
  getMetrics(): PerformanceMetric[];
  setThreshold(threshold: PerformanceThreshold): void;
  checkThresholds(): string[];
  reset(): void;
}

// =============================================================================
// CONFIGURATION TYPES
// =============================================================================

export interface SocketConfig {
  // Connection settings
  url: string;
  timeout: number;
  maxReconnectAttempts: number;
  reconnectInterval: number;
  
  // Performance settings
  eventBatchSize: number;
  eventBatchTimeout: number;
  maxQueueSize: number;
  enableCompression: boolean;
  
  // Feature flags
  enableMetrics: boolean;
  enableOfflineQueue: boolean;
  enableBackgroundSync: boolean;
  
  // Thresholds
  performanceThresholds: PerformanceThreshold[];
}

// =============================================================================
// ERROR TYPES
// =============================================================================

export enum SocketErrorType {
  CONNECTION_FAILED = 'CONNECTION_FAILED',
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  EVENT_PROCESSING_FAILED = 'EVENT_PROCESSING_FAILED',
  QUEUE_OVERFLOW = 'QUEUE_OVERFLOW',
  PERFORMANCE_THRESHOLD_EXCEEDED = 'PERFORMANCE_THRESHOLD_EXCEEDED'
}

export class SocketError extends Error {
  constructor(
    public type: SocketErrorType,
    message: string,
    public context?: any
  ) {
    super(message);
    this.name = 'SocketError';
  }
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

export type EventListener<T = any> = (data: T) => void;

export type Unsubscribe = () => void;

export type AsyncEventHandler<T = any> = (data: T) => Promise<void>;

export type EventMap = Record<string, any>;

export interface TypedEventEmitter<T extends EventMap> {
  on<K extends keyof T>(event: K, handler: EventListener<T[K]>): Unsubscribe;
  emit<K extends keyof T>(event: K, data: T[K]): void;
  off<K extends keyof T>(event: K, handler: EventListener<T[K]>): void;
} 