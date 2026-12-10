import { Logger } from '@/utilities/utilityFunctions';
// apiCacheWrapper.ts
import { QueryClient } from '@tanstack/react-query';
import { getReq, postReq } from './apiService';
import mmkvStorage from './storage/mmkvStorage';
import CrashReporting from '@/utilities/crashReporting';

let queryClientInstance: QueryClient | null = null;

// Configure stale time and cache time
const STALE_TIME = 1000 * 60 * 5; // 5 minutes
const CACHE_TIME = 1000 * 60 * 60; // 1 hour

// Add storage keys
export const STORAGE_KEYS = {
  CACHE: 'queryCache',
  PREFERENCES: 'cachePreferences',
  LAST_CLEANUP: 'lastCacheCleanup'
};

// Add preference check function
const getCachePreference = async (): Promise<boolean> => {
  try {
    const pref = await mmkvStorage.getItem(STORAGE_KEYS.PREFERENCES);
    return pref === 'keep';
  } catch {
    return false;
  }
};

// Update loadPersistedCache to check preferences
const loadPersistedCache = async (queryClient: QueryClient) => {
  try {
    const shouldKeepCache = await getCachePreference();
    if (!shouldKeepCache) {
      await mmkvStorage.removeItem(STORAGE_KEYS.CACHE);
      return;
    }

    const persistedCache = await mmkvStorage.getItem(STORAGE_KEYS.CACHE);
    if (persistedCache) {
      const cache = JSON.parse(persistedCache);
      cache.forEach((item: any) => {
        queryClient.setQueryData(item.queryKey, item.data);
      });
    }
  } catch (error) {
    Logger.warn('Failed to load persisted cache:', error);
  }
};

// Update persistCache to use storage key constant
const persistCache = async (queryClient: QueryClient) => {
  try {
    const shouldKeepCache = await getCachePreference();
    if (!shouldKeepCache) return;

    const cache = queryClient.getQueryCache().getAll();
    const persistData = cache.map(query => ({
      queryKey: query.queryKey,
      data: query.state.data,
      dataUpdatedAt: query.state.dataUpdatedAt
    }));
    await mmkvStorage.setItem(STORAGE_KEYS.CACHE, JSON.stringify(persistData));
    Logger.log('💾 Cache persisted to storage');
  } catch (error) {
    Logger.warn('Failed to persist cache:', error);
  }
};

// Add auto cleanup function
const autoCleanupCache = async () => {
  try {
    const lastCleanup = await mmkvStorage.getItem(STORAGE_KEYS.LAST_CLEANUP);
    const now = Date.now();
    
    // Clean up cache every 7 days
    if (!lastCleanup || (now - parseInt(lastCleanup)) > 7 * 24 * 60 * 60 * 1000) {
      await mmkvStorage.setItem(STORAGE_KEYS.LAST_CLEANUP, now.toString());
      await mmkvStorage.removeItem(STORAGE_KEYS.CACHE);
      queryClientInstance?.clear();
    }
  } catch (error) {
    Logger.warn('Auto cleanup failed:', error);
  }
};

// Update initializeCache
export const initializeCache = async (queryClient: QueryClient) => {
  queryClientInstance = queryClient;
  await loadPersistedCache(queryClient);
  await autoCleanupCache();
  
  queryClient.getQueryCache().subscribe(() => {
    persistCache(queryClient);
  });
};

const createCacheKey = (options: any): string[] => {
  // Return an array of strings for the query key
  return [options.url, JSON.stringify(options.data || {})];
};

// Update logCacheHit to show minimal info
const logCacheHit = (key: string[], isCached: boolean) => {
  const status = isCached ? '✅ CACHE HIT' : '❌ CACHE MISS';
};

  
export const getReqWithCache = async (options: any) => {
  if (!queryClientInstance) {
    Logger.warn('Cache not initialized, falling back to regular getReq');
    return getReq(options);
  }

  const cacheKey = createCacheKey(options);
  try {
    // Try to get cached data
    const cachedData = queryClientInstance.getQueryData(cacheKey);
    
    // Check if data is stale
    const query = queryClientInstance.getQueryCache().find({
      queryKey: cacheKey
    });
    const isStale = !query || 
      (Date.now() - query.state.dataUpdatedAt) > STALE_TIME;
    
    if (cachedData && !isStale) {
      return cachedData;
    }

    // If no cached data or stale, make the API call
    Logger.log('🌐 Making request:', options.url);
    const response = await getReq(options);
    queryClientInstance.setQueryData(cacheKey, response);
    Logger.log('💾 Cached:', options.url);
    
    return response;
  } catch (error) {
    CrashReporting.getInstance().captureException(error, {
      tags: {
        endpoint: options.url,
        method: 'GET'
      }
    });
    Logger.error('❌ Cache error for:', options.url, error);
    queryClientInstance.removeQueries({ queryKey: cacheKey });
    throw error;
  }
};

export const postReqWithCache = async (options: any) => {
  if (!queryClientInstance) {
    Logger.warn('Cache not initialized, falling back to regular postReq');
    return postReq(options);
  }

  const cacheKey = createCacheKey(options);
  try {
    // Try to get cached data
    const cachedData = queryClientInstance.getQueryData(cacheKey);
    
    // Check if data is stale
    const query = queryClientInstance.getQueryCache().find({
      queryKey: cacheKey
    });
    const isStale = !query || 
      (Date.now() - query.state.dataUpdatedAt) > STALE_TIME;
    
    if (cachedData && !isStale) {
      return cachedData;
    }

    // If no cached data or stale, make the API call
    Logger.log('🌐 Making request:', options.url);
    const response = await postReq(options);
    queryClientInstance.setQueryData(cacheKey, response);
    Logger.log('💾 Cached:', options.url);
    
    return response;
  } catch (error) {
    Logger.error('❌ Cache error for:', options.url, error);
    queryClientInstance.removeQueries({ queryKey: cacheKey });
    throw error;
  }
};

export const cacheManager = {
  clearCache: () => {
    queryClientInstance?.clear();
  },
  
  invalidateCache: (url: string) => {
    queryClientInstance?.invalidateQueries({
      predicate: (query) => {
        const queryKey = query.queryKey as string[];
        return queryKey[0] === url;
      },
    });
  },
  
  getCacheData: (options: any) => {
    const cacheKey = createCacheKey(options);
    return queryClientInstance?.getQueryData(cacheKey);
  },
  
  setCacheData: (options: any, data: any) => {
    const cacheKey = createCacheKey(options);
    queryClientInstance?.setQueryData(cacheKey, data);
  },
  
  inspectCache: () => {
    if (!queryClientInstance) {
      Logger.log('❌ Cache not initialized');
      return;
    }
    
  },

  watchCache: (duration = 60000) => {
    if (!queryClientInstance) {
      Logger.log('❌ Cache not initialized');
      return;
    }

    const unsubscribe = queryClientInstance.getQueryCache().subscribe((event) => {
      if (event.type === 'added') {
        Logger.log('➕ Cached:', event.query.queryKey[0]);
      } else if (event.type === 'removed') {
        Logger.log('➖ Removed:', event.query.queryKey[0]);
      } else if (event.type === 'updated') {
        Logger.log('🔄 Updated:', event.query.queryKey[0]);
      }
    });

    // Auto-unsubscribe after duration
    setTimeout(() => {
      unsubscribe();
      Logger.log('📝 Cache watching stopped');
    }, duration);

    Logger.log(`👀 Watching cache for ${duration/1000}s`);
    return unsubscribe;
  }
};

export const setupCaching = () => {
  const originalGetReq = getReq;
  const originalPostReq = postReq;
  
  // @ts-ignore - Replacing global functions
  global.getReq = getReqWithCache;
  // @ts-ignore - Replacing global functions
  global.postReq = postReqWithCache;
  
  return () => {
    // Cleanup function to restore original functions if needed
    // @ts-ignore
    global.getReq = originalGetReq;
    // @ts-ignore
    global.postReq = originalPostReq;
  };
};