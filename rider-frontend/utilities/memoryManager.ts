import { Logger } from './logger';
/**
 * Memory Manager Utility
 * 
 * This utility provides functions to proactively manage memory in React Native applications
 * to prevent OutOfMemoryError issues, particularly on Android devices.
 */

import { InteractionManager, Platform, NativeModules } from 'react-native';

interface CacheItem<T> {
  data: T;
  timestamp: number;
  accessCount: number;
  lastAccessed: number;
}

interface MemoryConfig {
  maxCacheSize: number;
  defaultTTL: number;
  cleanupInterval: number;
  maxMemoryUsage: number; // in MB
}

class MemoryManager {
  private static instance: MemoryManager;
  private cache: Map<string, CacheItem<any>> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;
  private config: MemoryConfig = {
    maxCacheSize: 100,
    defaultTTL: 5 * 60 * 1000, // 5 minutes
    cleanupInterval: 60 * 1000, // 1 minute
    maxMemoryUsage: 50 // 50MB
  };
  private memoryWarningListeners: Array<() => void> = [];
  private isLowMemory: boolean = false;
  private gcInterval: NodeJS.Timeout | null = null;
  
  /**
   * Get the singleton instance of MemoryManager
   */
  public static getInstance(): MemoryManager {
    if (!MemoryManager.instance) {
      MemoryManager.instance = new MemoryManager();
    }
    return MemoryManager.instance;
  }
  
  private constructor() {
    this.startCleanupInterval();
  }
  
  /**
   * Initialize the memory manager with periodic cleanup
   * @param gcIntervalMs Milliseconds between garbage collection attempts (Android only)
   */
  public initialize(gcIntervalMs: number = 180000): void {
    // Logger.log('🧠 Initializing Memory Manager');
    
    if (Platform.OS === 'android' && !this.gcInterval) {
      // Set up periodic garbage collection attempts on Android
      this.gcInterval = setInterval(() => {
        if (this.isAppInForeground()) {
          this.attemptGarbageCollection();
        }
      }, gcIntervalMs); // Default: every 3 minutes
    }
  }
  
  /**
   * Clean up the memory manager resources
   */
  public cleanup(): void {
    const now = Date.now();
    let removedCount = 0;

    for (const [key, item] of this.cache.entries()) {
      if (now - item.timestamp > this.config.defaultTTL) {
        this.cache.delete(key);
        removedCount++;
      }
    }

    if (removedCount > 0) {
      Logger.log(`Cleaned up ${removedCount} expired cache items`);
    }
  }
  
  /**
   * Attempt to trigger garbage collection (works only if app is started with --expose-gc)
   */
  public attemptGarbageCollection(): void {
    if (Platform.OS === 'android') {
      try {
        InteractionManager.runAfterInteractions(() => {
          // Logger.log('🧹 Attempting garbage collection');
          // This will only work if the JavaScript VM was started with the --expose-gc flag
          if (global.gc) {
            global.gc();
          }
        });
      } catch (e) {
        // GC not available
      }
    }
  }
  
  /**
   * Clear image cache and other memory-intensive resources
   * Must be implemented by user with their specific caching libraries
   */
  public clearImageCache(): void {
    // Implementation depends on which image caching library is used
    // Logger.log('🖼️ Clearing image cache');
    // Example if using expo-image-cache or similar
    // ImageCache.get().clear();
  }
  
  /**
   * Handle memory pressure situations
   */
  public handleMemoryPressure(): void {
    this.isLowMemory = true;
    
    // Run after any ongoing UI operations complete
    InteractionManager.runAfterInteractions(() => {
      // Clear caches
      this.clearImageCache();
      
      // Attempt GC
      this.attemptGarbageCollection();
      
      // Notify listeners
      this.memoryWarningListeners.forEach(listener => listener());
      
      // Reset flag after a delay
      setTimeout(() => {
        this.isLowMemory = false;
      }, 30000);
    });
  }
  
  /**
   * Register a function to be called when memory pressure is detected
   * @param listener Function to call on memory warning
   */
  public addMemoryWarningListener(listener: () => void): void {
    this.memoryWarningListeners.push(listener);
  }
  
  /**
   * Remove a previously registered memory warning listener
   * @param listener Function to remove
   */
  public removeMemoryWarningListener(listener: () => void): void {
    const index = this.memoryWarningListeners.indexOf(listener);
    if (index !== -1) {
      this.memoryWarningListeners.splice(index, 1);
    }
  }
  
  /**
   * Check if app is currently in foreground
   */
  private isAppInForeground(): boolean {
    // This is a simplified check - in a real app you'd use AppState
    return true;
  }

  // Cache management
  set<T>(key: string, value: T, ttl?: number): void {
    const now = Date.now();
    
    // Check cache size limit
    if (this.cache.size >= this.config.maxCacheSize) {
      this.evictLeastUsed();
    }

    this.cache.set(key, {
      data: value,
      timestamp: now,
      accessCount: 0,
      lastAccessed: now
    });
  }

  get<T>(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;

    const now = Date.now();
    
    // Check TTL
    if (now - item.timestamp > this.config.defaultTTL) {
      this.cache.delete(key);
      return null;
    }

    // Update access statistics
    item.accessCount++;
    item.lastAccessed = now;
    
    return item.data as T;
  }

  has(key: string): boolean {
    const item = this.cache.get(key);
    if (!item) return false;

    // Check TTL
    if (Date.now() - item.timestamp > this.config.defaultTTL) {
      this.cache.delete(key);
      return false;
    }

    return true;
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  // Memory optimization
  private evictLeastUsed(): void {
    if (this.cache.size === 0) return;

    let leastUsedKey: string | null = null;
    let leastUsedScore = Infinity;

    // Calculate usage score (access count / age)
    const now = Date.now();
    for (const [key, item] of this.cache.entries()) {
      const age = now - item.timestamp;
      const score = item.accessCount / (age / 1000); // accesses per second
      
      if (score < leastUsedScore) {
        leastUsedScore = score;
        leastUsedKey = key;
      }
    }

    if (leastUsedKey) {
      this.cache.delete(leastUsedKey);
      Logger.log(`Evicted cache item: ${leastUsedKey}`);
    }
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  // Image cache optimization
  private imageCache: Map<string, { blob: Blob; timestamp: number }> = new Map();
  private maxImageCacheSize = 20; // Max 20 images

  cacheImage(url: string, blob: Blob): void {
    if (this.imageCache.size >= this.maxImageCacheSize) {
      // Remove oldest image
      const oldestKey = Array.from(this.imageCache.keys())[0];
      this.imageCache.delete(oldestKey);
    }

    this.imageCache.set(url, {
      blob,
      timestamp: Date.now()
    });
  }

  getCachedImage(url: string): Blob | null {
    const cached = this.imageCache.get(url);
    if (!cached) return null;

    // Check if image is still fresh (10 minutes)
    if (Date.now() - cached.timestamp > 10 * 60 * 1000) {
      this.imageCache.delete(url);
      return null;
    }

    return cached.blob;
  }

  // Component cleanup helpers
  cleanupComponentReferences(componentName: string): void {
    const keysToDelete: string[] = [];
    
    for (const key of this.cache.keys()) {
      if (key.includes(componentName)) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
    
    if (keysToDelete.length > 0) {
      Logger.log(`Cleaned up ${keysToDelete.length} references for component: ${componentName}`);
    }
  }

  // Memory monitoring
  getMemoryStats(): {
    cacheSize: number;
    imageCacheSize: number;
    estimatedMemoryUsage: number;
  } {
    const cacheSize = this.cache.size;
    const imageCacheSize = this.imageCache.size;
    
    // Rough estimation of memory usage
    let estimatedMemoryUsage = 0;
    for (const item of this.cache.values()) {
      estimatedMemoryUsage += JSON.stringify(item.data).length;
    }
    
    // Add image cache size
    for (const { blob } of this.imageCache.values()) {
      estimatedMemoryUsage += blob.size;
    }

    return {
      cacheSize,
      imageCacheSize,
      estimatedMemoryUsage: estimatedMemoryUsage / (1024 * 1024) // Convert to MB
    };
  }

  // Force garbage collection helper
  forceCleanup(): void {
    this.cleanup();
    
    // Clear old image cache
    const now = Date.now();
    for (const [url, { timestamp }] of this.imageCache.entries()) {
      if (now - timestamp > 5 * 60 * 1000) { // 5 minutes
        this.imageCache.delete(url);
      }
    }

    // Trigger garbage collection if available
    if (global.gc) {
      global.gc();
      Logger.log('Forced garbage collection');
    }
  }

  updateConfig(newConfig: Partial<MemoryConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Restart cleanup interval if changed
    if (newConfig.cleanupInterval && this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.startCleanupInterval();
    }
  }

  /**
   * Clean up the memory manager resources
   */
  public destroy(): void {
    if (this.gcInterval) {
      clearInterval(this.gcInterval);
      this.gcInterval = null;
    }
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.cache.clear();
    this.imageCache.clear();
  }
}

// React hook for component-level memory management
export const useMemoryCleanup = (componentName: string) => {
  const memoryManager = MemoryManager.getInstance();
  
  return {
    cleanup: () => memoryManager.cleanupComponentReferences(componentName),
    cache: {
      set: <T>(key: string, value: T) => memoryManager.set(`${componentName}_${key}`, value),
      get: <T>(key: string) => memoryManager.get<T>(`${componentName}_${key}`),
      delete: (key: string) => memoryManager.delete(`${componentName}_${key}`)
    }
  };
};

export default MemoryManager;
