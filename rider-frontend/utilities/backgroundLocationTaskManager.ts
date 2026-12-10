import { Logger } from '@/utilities/utilityFunctions';
import * as Location from "expo-location";
import { AppState, Platform, AppStateStatus } from "react-native";
import { robustLocationManager, LocationManagerConfig } from "./robustLocationManager";

/**
 * Enhanced Background Location Task Manager - Production Safe Version
 * 
 * This replaces the previous TaskManager-based implementation that caused
 * production crashes with a robust alternative that:
 * - Uses the proven RobustLocationManager under the hood
 * - Maintains the same API for backward compatibility
 * - Provides enhanced reliability and error handling
 * - Avoids all TaskManager-related crash issues
 */
export class BackgroundLocationTaskManager {
  private static instance: BackgroundLocationTaskManager;
  private isInitialized = false;
  private appStateSubscription: any = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private lastKnownAppState = AppState.currentState;

  private constructor() {
    this.initialize();
  }

  public static getInstance(): BackgroundLocationTaskManager {
    if (!BackgroundLocationTaskManager.instance) {
      BackgroundLocationTaskManager.instance = new BackgroundLocationTaskManager();
    }
    return BackgroundLocationTaskManager.instance;
  }

  private initialize() {
    if (this.isInitialized) return;

    try {
      // Monitor app state changes
      this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange.bind(this));
      
      // Start health monitoring
      this.startHealthCheck();
      
      this.isInitialized = true;
      Logger.log('✅ BackgroundLocationTaskManager (Robust) initialized');
    } catch (error) {
      Logger.error('❌ Error initializing BackgroundLocationTaskManager:', error);
    }
  }

  private handleAppStateChange = async (nextAppState: AppStateStatus) => {
    try {
      Logger.log(`📱 App state changed from ${this.lastKnownAppState} to ${nextAppState}`);
      
      if (nextAppState === 'active' && 
          (this.lastKnownAppState === 'background' || this.lastKnownAppState === 'inactive')) {
        // App coming to foreground - refresh location
        await this.handleAppForeground();
      }
      
      this.lastKnownAppState = nextAppState;
    } catch (error) {
      Logger.error('❌ Error handling app state change:', error as any);
    }
  };

  private async handleAppForeground() {
    try {
      Logger.log('🔄 App came to foreground, refreshing location...');
      const status = robustLocationManager.getStatus();
      if (status.isActive) {
        await robustLocationManager.getCurrentLocation('foreground');
      }
    } catch (error) {
      Logger.warn('⚠️ Could not refresh location on foreground:', error);
    }
  }

  private startHealthCheck() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    // Check system health every 5 minutes
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.healthCheckSystem();
      } catch (error) {
        Logger.error('❌ Error in health check:', error);
      }
    }, 300000); // 5 minutes
  }

  private async healthCheckSystem(): Promise<boolean> {
    try {
      const status = robustLocationManager.getStatus();
      const lastLocation = robustLocationManager.getLastLocation();
      
      // Check if location data is fresh
      if (lastLocation && status.isActive) {
        const age = Date.now() - lastLocation.timestamp;
                 if (age > 600000) { // 10 minutes old
           Logger.warn('⚠️ Location data is getting stale, attempting refresh...');
           await robustLocationManager.getCurrentLocation('manual');
         }
      }

      return true;
    } catch (error) {
      Logger.error('❌ Error in health check:', error);
      return false;
    }
  }

  /**
   * Safely start background location tracking with validation
   */
  public async startLocationTracking(): Promise<{ success: boolean; message: string }> {
    try {
      Logger.log('🚀 Starting robust location tracking...');
      
             const started = await robustLocationManager.startLocationTracking({
         updateInterval: 30000, // 30 seconds
         accuracy: Platform.OS === 'ios' ? Location.Accuracy.High : Location.Accuracy.Balanced,
         enablePeriodicUpdates: true,
         maxCacheAge: 300000, // 5 minutes
       });

      if (started) {
        Logger.log('✅ Robust location tracking started successfully');
        return { success: true, message: 'Background location tracking started successfully' };
      } else {
        Logger.error('❌ Failed to start robust location tracking');
        return { success: false, message: 'Failed to start background location tracking' };
      }

    } catch (error) {
      Logger.error('❌ Error starting background location tracking:', error as any);
      return { success: false, message: `Error starting tracking: ${(error as any).message}` };
    }
  }

  /**
   * Safely stop background location tracking
   */
  public async stopLocationTracking(): Promise<{ success: boolean; message: string }> {
    try {
      await robustLocationManager.stopLocationTracking();
      Logger.log('🛑 Robust location tracking stopped');
      return { success: true, message: 'Background location tracking stopped successfully' };
    } catch (error) {
      Logger.error('❌ Error stopping background location tracking:', error as any);
      return { success: false, message: `Error stopping tracking: ${(error as any).message}` };
    }
  }

  /**
   * Check if location tracking is currently running
   */
  public async isTaskRunning(): Promise<boolean> {
    try {
      const status = robustLocationManager.getStatus();
      return status.isActive;
    } catch (error) {
      Logger.error('❌ Error checking task status:', error);
      return false;
    }
  }

  /**
   * Get comprehensive status of background location tracking
   */
  public async getTrackingStatus(): Promise<{
    isRunning: boolean;
    isRegistered: boolean;
    isDefined: boolean;
    hasPermissions: boolean;
    servicesEnabled: boolean;
    lastUpdate?: any;
  }> {
    try {
      const status = robustLocationManager.getStatus();
      const lastUpdate = robustLocationManager.getLastLocation();
      
             return {
         isRunning: status.isActive,
         isRegistered: true, // Always true for our robust implementation
         isDefined: true, // Always true for our robust implementation
         hasPermissions: true, // We check permissions during startup
         servicesEnabled: true, // We check services during startup
         lastUpdate
       };
    } catch (error) {
      Logger.error('❌ Error getting tracking status:', error);
      return {
        isRunning: false,
        isRegistered: false,
        isDefined: false,
        hasPermissions: false,
        servicesEnabled: false
      };
    }
  }

  /**
   * Get the latest background location update
   */
  public async getLatestBackgroundLocation(): Promise<any> {
    try {
      return robustLocationManager.getLastLocation();
    } catch (error) {
      Logger.error('❌ Error getting background location:', error);
      return null;
    }
  }

  /**
   * Clear stored background location
   */
  public async clearBackgroundLocation(): Promise<void> {
    try {
      await robustLocationManager.clearCache();
      Logger.log('🗑️ Background location cache cleared');
    } catch (error) {
      Logger.error('❌ Error clearing background location:', error);
    }
  }

  /**
   * Restart location tracking if it's in an inconsistent state
   */
  public async restartIfNeeded(): Promise<{ success: boolean; message: string }> {
    try {
      const status = await this.getTrackingStatus();
      
      // If system should be running but isn't, restart it
      if (status.hasPermissions && status.servicesEnabled && !status.isRunning) {
        Logger.log('🔄 Restarting location tracking due to inconsistent state');
        await this.stopLocationTracking(); // Ensure clean stop
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait
        return await this.startLocationTracking();
      }

      return { success: true, message: 'No restart needed' };
    } catch (error) {
      Logger.error('❌ Error in restart check:', error as any);
      return { success: false, message: `Restart check failed: ${(error as any).message}` };
    }
  }

  /**
   * Cleanup and dispose of the manager
   */
  public dispose() {
    try {
      if (this.appStateSubscription) {
        this.appStateSubscription?.remove();
        this.appStateSubscription = null;
      }

      if (this.healthCheckInterval) {
        clearInterval(this.healthCheckInterval);
        this.healthCheckInterval = null;
      }

      this.isInitialized = false;
      Logger.log('🗑️ BackgroundLocationTaskManager (Robust) disposed');
    } catch (error) {
      Logger.error('❌ Error disposing BackgroundLocationTaskManager:', error);
    }
  }
}

// Export singleton instance
export const backgroundLocationTaskManager = BackgroundLocationTaskManager.getInstance(); 