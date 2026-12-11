import { Logger } from '@/utilities/utilityFunctions';
import * as Location from "expo-location";
import { AppState, Platform, AppStateStatus } from "react-native";
import mmkvStorage from "../config/storage/mmkvStorage";
import { fetchAddressFromCoordinates } from '@/utilities/utilityFunctions';

/**
 * Robust Location Manager - Production-Tested Alternative
 * 
 * This replaces the problematic TaskManager-based background location tracking
 * with a more reliable approach that avoids the known NPE crashes.
 * 
 * Key Features:
 * - No TaskManager dependency (avoids known crashes)
 * - Periodic location updates when app is active
 * - Smart caching and storage management
 * - Robust error handling and recovery
 * - Battery-efficient operation
 * - Proper geocoded addresses with city information
 */

interface LocationUpdate {
  latitude: number;
  longitude: number;
  address: string;
  city?: string;
  timestamp: number;
  accuracy: number;
  source: 'foreground' | 'periodic' | 'manual';
}

export interface LocationManagerConfig {
  updateInterval: number; // milliseconds
  accuracy: Location.Accuracy;
  enablePeriodicUpdates: boolean;
  maxCacheAge: number; // milliseconds
}

const DEFAULT_CONFIG: LocationManagerConfig = {
  updateInterval: 30000, // 30 seconds
  accuracy: Location.Accuracy.Balanced,
  enablePeriodicUpdates: true,
  maxCacheAge: 300000, // 5 minutes
};

export class RobustLocationManager {
  private static instance: RobustLocationManager;
  private config: LocationManagerConfig = DEFAULT_CONFIG;
  private isActive = false;
  private updateInterval: NodeJS.Timeout | null = null;
  private appStateSubscription: any = null;
  private currentAppState: AppStateStatus = AppState.currentState;
  private lastLocationUpdate: LocationUpdate | null = null;
  private watchPositionSubscription: Location.LocationSubscription | null = null;

  private readonly STORAGE_KEYS = {
    LAST_LOCATION: 'robust_location_last_update',
    CONFIG: 'robust_location_config',
    PERMISSIONS_STATE: 'robust_location_permissions'
  };

  private constructor() {
    this.initialize();
  }

  public static getInstance(): RobustLocationManager {
    if (!RobustLocationManager.instance) {
      RobustLocationManager.instance = new RobustLocationManager();
    }
    return RobustLocationManager.instance;
  }

  private async initialize() {
    try {
      // Load saved configuration
      await this.loadConfiguration();
      
      // Set up app state monitoring
      this.setupAppStateMonitoring();
      
      // Load last known location
      await this.loadLastLocationFromStorage();
      
      Logger.log('🚀 RobustLocationManager initialized successfully');
    } catch (error) {
      Logger.error('❌ Error initializing RobustLocationManager:', error);
    }
  }

  private setupAppStateMonitoring() {
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange.bind(this));
  }

  private handleAppStateChange = (nextAppState: AppStateStatus) => {
    const wasBackground = this.currentAppState === 'background' || this.currentAppState === 'inactive';
    const isActive = nextAppState === 'active';
    
    Logger.log(`📱 App state: ${this.currentAppState} → ${nextAppState}`);
    
    if (wasBackground && isActive) {
      // App came to foreground - refresh location
      this.handleAppForeground();
    } else if (nextAppState === 'background') {
      // App went to background
      this.handleAppBackground();
    }
    
    this.currentAppState = nextAppState;
  };

  private async handleAppForeground() {
    Logger.log('🔄 App came to foreground, refreshing location...');
    try {
      if (this.isActive) {
        await this.getCurrentLocation('foreground');
      }
    } catch (error) {
      Logger.warn('⚠️ Could not refresh location on foreground:', error);
    }
  }

  private async handleAppBackground() {
    Logger.log('🌙 App went to background');
    // Stop active location tracking to save battery
    this.stopLocationWatching();
  }

  public async startLocationTracking(config?: Partial<LocationManagerConfig>): Promise<boolean> {
    try {
      // Update configuration if provided
      if (config) {
        this.config = { ...this.config, ...config };
        await this.saveConfiguration();
      }

      // Check permissions
      const hasPermissions = await this.checkAndRequestPermissions();
      if (!hasPermissions) {
        Logger.error('❌ Location permissions not granted');
        return false;
      }

      // Start tracking
      this.isActive = true;
      await this.startPeriodicUpdates();
      await this.startLocationWatching();
      
      Logger.log('✅ Robust location tracking started');
      return true;
    } catch (error) {
      Logger.error('❌ Error starting location tracking:', error);
      return false;
    }
  }

  public async stopLocationTracking(): Promise<void> {
    try {
      this.isActive = false;
      this.stopPeriodicUpdates();
      this.stopLocationWatching();
      
      Logger.log('🛑 Robust location tracking stopped');
    } catch (error) {
      Logger.error('❌ Error stopping location tracking:', error);
    }
  }

  private async startLocationWatching() {
    try {
      // Only watch position when app is active
      if (this.currentAppState !== 'active') {
        return;
      }

      if (this.watchPositionSubscription) {
        this.watchPositionSubscription.remove();
        this.watchPositionSubscription = null;
      }

      this.watchPositionSubscription = await Location.watchPositionAsync(
        {
          accuracy: this.config.accuracy,
          timeInterval: this.config.updateInterval,
          distanceInterval: 50, // 50 meters
        },
        this.handleLocationUpdate.bind(this)
      );

      Logger.log('👀 Started watching position');
    } catch (error) {
      Logger.error('❌ Error starting location watching:', error);
    }
  }

  private stopLocationWatching() {
    if (this.watchPositionSubscription) {
      this.watchPositionSubscription.remove();
      this.watchPositionSubscription = null;
      Logger.log('🔇 Stopped watching position');
    }
  }

  private handleLocationUpdate = async (location: Location.LocationObject) => {
    try {
      const prev = this.lastLocationUpdate;
      const movedLittle =
        prev &&
        Math.abs(prev.latitude - location.coords.latitude) < 0.00025 &&
        Math.abs(prev.longitude - location.coords.longitude) < 0.00025 &&
        Boolean(prev.address);
      const addressData = movedLittle
        ? { address: prev.address, city: prev.city }
        : await this.getProperAddress(location.coords.latitude, location.coords.longitude);
      
      const locationUpdate: LocationUpdate = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        address: addressData.address,
        city: addressData.city,
        timestamp: location.timestamp || Date.now(),
        accuracy: location.coords.accuracy || 0,
        source: 'foreground'
      };

      await this.saveLocationUpdate(locationUpdate);
      Logger.log('📍 Location updated via watching');
    } catch (error) {
      Logger.error('❌ Error handling location update:', error);
    }
  };

  private async startPeriodicUpdates() {
    if (!this.config.enablePeriodicUpdates) return;

    this.stopPeriodicUpdates(); // Clear any existing interval

    this.updateInterval = setInterval(async () => {
      try {
        // Avoid duplicate GPS polling when watchPositionAsync is already active
        if (this.currentAppState === 'active' && this.isActive && !this.watchPositionSubscription) {
          await this.getCurrentLocation('periodic');
        }
      } catch (error) {
        Logger.warn('⚠️ Periodic location update failed:', error);
      }
    }, this.config.updateInterval);

    Logger.log(`⏰ Started periodic updates every ${this.config.updateInterval}ms`);
  }

  private stopPeriodicUpdates() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
      Logger.log('⏰ Stopped periodic updates');
    }
  }

  public async getCurrentLocation(source: LocationUpdate['source'] = 'manual'): Promise<LocationUpdate | null> {
    try {
      // Check if cached location is still fresh
      if (this.lastLocationUpdate && this.isLocationFresh(this.lastLocationUpdate)) {
        Logger.log('📍 Using cached location (still fresh)');
        return this.lastLocationUpdate;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: this.config.accuracy,
      });

      const addressData = await this.getProperAddress(location.coords.latitude, location.coords.longitude);

      const locationUpdate: LocationUpdate = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        address: addressData.address,
        city: addressData.city,
        timestamp: location.timestamp || Date.now(),
        accuracy: location.coords.accuracy || 0,
        source
      };

      await this.saveLocationUpdate(locationUpdate);
      return locationUpdate;
    } catch (error) {
      Logger.error('❌ Error getting current location:', error);
      return this.lastLocationUpdate; // Return cached location as fallback
    }
  }

  private async saveLocationUpdate(locationUpdate: LocationUpdate) {
    try {
      this.lastLocationUpdate = locationUpdate;
      await mmkvStorage.setItem(this.STORAGE_KEYS.LAST_LOCATION, JSON.stringify(locationUpdate));
      Logger.log(`💾 Location saved: ${locationUpdate.source}`);
    } catch (error) {
      Logger.error('❌ Error saving location update:', error);
    }
  }

  private async loadLastLocationFromStorage() {
    try {
      const stored = await mmkvStorage.getItem(this.STORAGE_KEYS.LAST_LOCATION);
      if (stored) {
        this.lastLocationUpdate = JSON.parse(stored);
        Logger.log('📍 Loaded cached location from storage');
      }
    } catch (error) {
      Logger.warn('⚠️ Could not load cached location:', error);
    }
  }

  private isLocationFresh(location: LocationUpdate): boolean {
    const age = Date.now() - location.timestamp;
    return age < this.config.maxCacheAge;
  }

  private async getProperAddress(latitude: number, longitude: number): Promise<{ address: string; city?: string }> {
    try {
      const addressResponse = await fetchAddressFromCoordinates(latitude, longitude);
      console.log("[getProperAddress] addressResponse",addressResponse)
      if (typeof addressResponse === "string") {
        return {
          address: addressResponse === "Unable to fetch address" || addressResponse === "Error fetching address" 
            ? this.generateFallbackAddress(latitude, longitude)
            : addressResponse,
          city: undefined
        };
      } else if (addressResponse && addressResponse.formatted_address) {
        return {
          address: addressResponse.formatted_address,
          city: addressResponse.city || undefined
        };
      } else {
        return {
          address: this.generateFallbackAddress(latitude, longitude),
          city: undefined
        };
      }
    } catch (error) {
      Logger.warn('⚠️ Error getting proper address, using fallback:', error);
      return {
        address: this.generateFallbackAddress(latitude, longitude),
        city: undefined
      };
    }
  }

  private generateFallbackAddress(latitude: number, longitude: number): string {
    const latDirection = latitude >= 0 ? 'N' : 'S';
    const lonDirection = longitude >= 0 ? 'E' : 'W';
    return `${Math.abs(latitude).toFixed(4)}°${latDirection}, ${Math.abs(longitude).toFixed(4)}°${lonDirection}`;
  }

  private async checkAndRequestPermissions(): Promise<boolean> {
    try {
      const current = await Location.getForegroundPermissionsAsync();
      const permission = current.granted
        ? current
        : current.canAskAgain
          ? await Location.requestForegroundPermissionsAsync()
          : current;
      
      if (!permission.granted) {
        Logger.error('❌ Foreground location permission denied');
        return false;
      }

      Logger.log('✅ Location permissions granted');
      return true;
    } catch (error) {
      Logger.error('❌ Error checking permissions:', error);
      return false;
    }
  }

  private async saveConfiguration() {
    try {
      await mmkvStorage.setItem(this.STORAGE_KEYS.CONFIG, JSON.stringify(this.config));
    } catch (error) {
      Logger.warn('⚠️ Could not save configuration:', error);
    }
  }

  private async loadConfiguration() {
    try {
      const stored = await mmkvStorage.getItem(this.STORAGE_KEYS.CONFIG);
      if (stored) {
        const loadedConfig = JSON.parse(stored);
        this.config = { ...DEFAULT_CONFIG, ...loadedConfig };
        Logger.log('⚙️ Loaded configuration from storage');
      }
    } catch (error) {
      Logger.warn('⚠️ Could not load configuration, using defaults:', error);
    }
  }

  public getLastLocation(): LocationUpdate | null {
    return this.lastLocationUpdate;
  }

  public getStatus(): {
    isActive: boolean;
    hasLocationData: boolean;
    lastUpdateAge?: number;
    config: LocationManagerConfig;
  } {
    return {
      isActive: this.isActive,
      hasLocationData: !!this.lastLocationUpdate,
      lastUpdateAge: this.lastLocationUpdate ? Date.now() - this.lastLocationUpdate.timestamp : undefined,
      config: this.config
    };
  }

  public async clearCache(): Promise<void> {
    try {
      await mmkvStorage.removeItem(this.STORAGE_KEYS.LAST_LOCATION);
      this.lastLocationUpdate = null;
      Logger.log('🧹 Location cache cleared');
    } catch (error) {
      Logger.error('❌ Error clearing cache:', error);
    }
  }

  public dispose(): void {
    try {
      this.stopLocationTracking();
      
      if (this.appStateSubscription) {
        this.appStateSubscription?.remove();
        this.appStateSubscription = null;
      }

      Logger.log('🗑️ RobustLocationManager disposed');
    } catch (error) {
      Logger.error('❌ Error disposing RobustLocationManager:', error);
    }
  }
}

// Export singleton instance
export const robustLocationManager = RobustLocationManager.getInstance(); 