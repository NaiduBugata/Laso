import { Logger } from '@/utilities/utilityFunctions';
// api/supportReasons.ts
import { cacheManager, getReqWithCache } from "@/config/apiCacheWrapper";
import { getReq } from "@/config/apiService";
import { ENDPOINTS } from "@/config";
import { setSupportReasons } from "@/redux/slice/supportReasonsSlice";
import { store } from "@/redux/store";

/**
 * Fetch support reasons for a given type (e.g. CANCELLATION_USER) and save it in Redux.
 *
 * @param type One of your constants (1,2,3,4,5,6)
 * @param useCache Whether to use cache (default: true)
 * @returns A promise that resolves with the reasons object
 */
export const fetchSupportReasons = async (
  type: number,
  useCache = true
): Promise<Record<string, string>> => {
  const url = `${ENDPOINTS.GET_SUPPORT_REASONS}/${type}`;
  const option = {
    url,
    data: {},
    server: 1,
  };

  try {
    // If not using cache, invalidate it first and wait for it to complete
    if (!useCache) {
      await cacheManager.invalidateCache(url);
      // Force cache removal
      cacheManager.clearCache();
    }
    
    const cache = cacheManager.inspectCache();
    const stopWatching = cacheManager.watchCache(120000);


    const response = await getReqWithCache(option);
    // Logger.log("response", response);
    if (response && response.status === true && response.data) {
      store.dispatch(setSupportReasons({ type, reasons: response.data }));
      return response.data;
    } else {
      throw new Error("Failed to fetch support reasons");
    }
  } catch (error) {
    Logger.error("Error fetching support reasons:", error);
    throw error;
  }
};
