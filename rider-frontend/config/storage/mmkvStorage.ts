import { Logger } from '@/utilities/utilityFunctions';
/**
 * MMKV Storage Utility
 * 
 * A centralized storage utility that wraps the MMKV storage system.
 * This utility provides AsyncStorage-like API for easy migration.
 */

import { MMKV } from 'react-native-mmkv';

// Create the MMKV instance
export const storage = new MMKV({
  id: 'laso-app-storage'
});

// Note: In MMKV 2.x, encryption is configured differently if needed

/**
 * MMKVStorage class provides AsyncStorage-compatible API
 * for easy migration from AsyncStorage to MMKV
 */
class MMKVStorage {
  /**
   * Store a string value for a given key
   */
  async setItem(key: string, value: string): Promise<void> {
    storage.set(key, value);
    return Promise.resolve();
  }

  /**
   * Get a string value for a given key
   */
  async getItem(key: string): Promise<string | null> {
    const value = storage.getString(key);
    return Promise.resolve(value || null);
  }

  /**
   * Remove an item for a given key
   */
  async removeItem(key: string): Promise<void> {
    storage.delete(key);
    return Promise.resolve();
  }

  /**
   * Get all keys stored in storage
   */
  async getAllKeys(): Promise<string[]> {
    const keys = storage.getAllKeys();
    return Promise.resolve(keys);
  }

  /**
   * Clear all stored values
   */
  async clear(): Promise<void> {
    storage.clearAll();
    return Promise.resolve();
  }

  /**
   * Store an object value for a given key
   */
  async setObject(key: string, value: any): Promise<void> {
    try {
      const jsonValue = JSON.stringify(value);
      storage.set(key, jsonValue);
      return Promise.resolve();
    } catch (e) {
      Logger.error('Error storing object:', e);
      throw e;
    }
  }

  /**
   * Get an object value for a given key
   */
  async getObject<T = any>(key: string): Promise<T | null> {
    try {
      const jsonValue = storage.getString(key);
      return jsonValue != null ? JSON.parse(jsonValue) as T : null;
    } catch (e) {
      Logger.error('Error retrieving object:', e);
      return null;
    }
  }

  /**
   * Store a number value for a given key
   */
  async setNumber(key: string, value: number): Promise<void> {
    storage.set(key, value);
    return Promise.resolve();
  }

  /**
   * Get a number value for a given key
   */
  async getNumber(key: string): Promise<number | null> {
    if (!storage.contains(key)) return null;
    const value = storage.getNumber(key);
    return value !== undefined ? value : null;
  }

  /**
   * Store a boolean value for a given key
   */
  async setBoolean(key: string, value: boolean): Promise<void> {
    storage.set(key, value);
    return Promise.resolve();
  }

  /**
   * Get a boolean value for a given key
   */
  async getBoolean(key: string): Promise<boolean | null> {
    if (!storage.contains(key)) return null;
    const value = storage.getBoolean(key);
    return value !== undefined ? value : null;
  }

  /**
   * Check if a key exists in storage
   */
  async hasKey(key: string): Promise<boolean> {
    return Promise.resolve(storage.contains(key));
  }

  /**
   * Store multiple items at once (legacy compatibility)
   */
  async multiSet(keyValuePairs: [string, string][]): Promise<void> {
    for (const [key, value] of keyValuePairs) {
      storage.set(key, value);
    }
    return Promise.resolve();
  }

  /**
   * Get multiple items at once (legacy compatibility)
   */
  async multiGet(keys: string[]): Promise<[string, string | null][]> {
    const result: [string, string | null][] = [];
    for (const key of keys) {
      const value = storage.getString(key);
      result.push([key, value || null]);
    }
    return Promise.resolve(result);
  }

  /**
   * Remove multiple items at once (legacy compatibility)
   */
  async multiRemove(keys: string[]): Promise<void> {
    for (const key of keys) {
      storage.delete(key);
    }
    return Promise.resolve();
  }
}

// Create a single instance to use throughout the app
const mmkvStorage = new MMKVStorage();
export default mmkvStorage;
