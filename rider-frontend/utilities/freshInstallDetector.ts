import { Logger } from '@/utilities/utilityFunctions';
import * as Application from 'expo-application';
import mmkvStorage from '../config/storage/mmkvStorage';

// Keys for storage
const INSTALLATION_TIME_KEY = 'APP_INSTALLATION_TIMESTAMP';
const APP_UUID_KEY = 'APP_INSTALLATION_UUID';
const APP_VERSION_KEY = 'APP_VERSION_INSTALLED';

/**
 * Detects installation changes without modifying existing user data.
 */
export class FreshInstallDetector {
  /**
   * Detects if the app was freshly installed (after an uninstall)
   * @returns Promise<boolean> True if this is a fresh installation
   */
  static async isFreshInstall(): Promise<boolean> {
    try {
      // Strategy 1: Check installation time
      const currentInstallTime = await Application.getInstallationTimeAsync();
      const storedInstallTimeStr = await mmkvStorage.getItem(INSTALLATION_TIME_KEY);
      
      // Strategy 2: Generate and check a unique app UUID 
      // (alternative to installation ID which may not be available)
      const storedUUID = await mmkvStorage.getItem(APP_UUID_KEY);
      
      // Strategy 3: Check app version (backup strategy)
      const currentVersion = Application.nativeApplicationVersion || '1.0.0';
      const storedVersion = await mmkvStorage.getItem(APP_VERSION_KEY);
      
      // If we don't have stored values, it's definitely a first-time install
      if (!storedInstallTimeStr || !storedUUID) {
        // Logger.log('🔍 First time app install detected');
        await this.saveInstallationMarkers();
        return true;
      }
      
      // Compare timestamps
      const storedInstallTime = new Date(storedInstallTimeStr).getTime();
      const currentInstallTimeMs = currentInstallTime.getTime();
      
      // If the current install time is newer than the stored one, it's a reinstall
      if (currentInstallTimeMs > storedInstallTime) {
        // Logger.log('🔄 App reinstallation detected via timestamp comparison');
        await this.saveInstallationMarkers();
        return true;
      }
      
      // Version check as additional verification
      if (currentVersion !== storedVersion) {
        // Version changed but installation time didn't - could be an update
        // But we'll log it for diagnostic purposes
        // Logger.log(`📱 App version changed from ${storedVersion} to ${currentVersion}`);
        await mmkvStorage.setItem(APP_VERSION_KEY, currentVersion);
      }
      
      // Logger.log('✅ Existing installation detected');
      return false;
    } catch (error) {
      Logger.error('❌ Error detecting fresh install:', error);
      // In case of error, assume it's not a fresh install to be safe
      return false;
    }
  }
  
  /**
   * Generates a random UUID for installation tracking
   */
  private static generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
  
  /**
   * Save current installation markers for future comparison
   */
  private static async saveInstallationMarkers(): Promise<void> {
    try {
      // Save installation time
      const currentInstallTime = await Application.getInstallationTimeAsync();
      await mmkvStorage.setItem(INSTALLATION_TIME_KEY, currentInstallTime.toISOString());
      
      // Generate and save a UUID for this installation
      const uuid = this.generateUUID();
      await mmkvStorage.setItem(APP_UUID_KEY, uuid);
      
      // Save current app version
      const currentVersion = Application.nativeApplicationVersion || '1.0.0';
      await mmkvStorage.setItem(APP_VERSION_KEY, currentVersion);
      
      // Logger.log('💾 Installation markers saved');
    } catch (error) {
      Logger.error('❌ Error saving installation markers:', error);
    }
  }
  
} 