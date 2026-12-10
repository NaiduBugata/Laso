import { Logger } from "@/utilities/utilityFunctions";
import axios, {
  AxiosInstance,
  AxiosHeaders,
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";
import { store } from "@/redux/store";
import { resetAuthState, setToken } from "@/redux/slice/authSlice";
import { getAppVersion } from "@/utilities/version";
import { getBundleId } from "react-native-device-info";
import { Platform } from "react-native";
import PerformanceMonitor from "@/utilities/performanceMonitor";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { BASE_API_URL } from "./apiConfig";
import { tokenVaultStorage } from "./storage/tokenVault";

declare module "axios" {
  interface InternalAxiosRequestConfig<D = any> {
    metadata?: {
      traceId: string;
      startTime: number;
      headers?: Record<string, string>;
    };
    _retry?: boolean;
  }
}

export const baseURL = LASO_SIMULATION_MODE ? undefined : BASE_API_URL;
export const baseURL_laravel = LASO_SIMULATION_MODE
  ? process.env.EXPO_PUBLIC_LASO_AUTH_API_URL
  : BASE_API_URL;
export const environment = LASO_SIMULATION_MODE ? "laso-simulation" : "laso-backend";

let refreshInFlight: Promise<string | null> | null = null;

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = tokenVaultStorage.getRefreshToken();
    if (!refreshToken) return null;

    try {
      const resp = await axios.post(
        `${BASE_API_URL}/auth/token/refresh`,
        { refreshToken },
        { timeout: 15000, headers: { "Content-Type": "application/json" } },
      );
      const data = resp.data?.data || resp.data;
      if (data?.accessToken && data?.refreshToken) {
        tokenVaultStorage.setTokens(data.accessToken, data.refreshToken);
        store.dispatch(setToken(data.accessToken));
        return data.accessToken as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

const getHeaders = async (): Promise<Record<string, string> | null> => {
  try {
    const appVersion = await getAppVersion();
    const bundleId = await getBundleId();
    return {
      "app-name": bundleId || "com.laso.consumer",
      "app-version": appVersion,
      "app-platform": Platform.OS === "ios" ? "ios_user" : "android_user",
    };
  } catch (error) {
    Logger.error("Error getting headers:", error);
    return null;
  }
};

const addPerformanceMonitoring = async (
  config: InternalAxiosRequestConfig,
): Promise<InternalAxiosRequestConfig> => {
  if (LASO_SIMULATION_MODE) return config;
  const traceId = `api_${config.method?.toLowerCase()}_${Date.now()}`;
  const headers = new AxiosHeaders(config.headers);
  headers.set("X-Request-Id", traceId);
  config.headers = headers;
  config.metadata = { traceId, startTime: Date.now() };
  await PerformanceMonitor.getInstance().addAttribute(traceId, "url", config.url || "unknown");
  return config;
};

const configureInterceptors = (instance: AxiosInstance) => {
  instance.interceptors.request.use(
    async (config) => {
      const monitored = await addPerformanceMonitoring(config);
      const state = store.getState();
      const token = state.auth?.token || tokenVaultStorage.getAccessToken();
      const { language } = state.language;

      const headers = new AxiosHeaders(monitored.headers);
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      if (language) {
        headers.set("app-language", language);
        headers.set("Accept-Language", language);
      }

      const customHeaders = await getHeaders();
      if (customHeaders) {
        Object.entries(customHeaders).forEach(([k, v]) => {
          if (v) headers.set(k, v);
        });
      }
      monitored.headers = headers;
      return monitored;
    },
    (error) => Promise.reject(error),
  );

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalConfig = error.config as InternalAxiosRequestConfig | undefined;
      if (
        !LASO_SIMULATION_MODE &&
        error.response?.status === 401 &&
        originalConfig &&
        !originalConfig._retry &&
        !originalConfig.url?.includes("auth/token/refresh") &&
        !originalConfig.url?.includes("auth/otp/") &&
        !originalConfig.url?.includes("auth/login") &&
        !originalConfig.url?.includes("auth/password/")
      ) {
        originalConfig._retry = true;
        const freshAccessToken = await performSingleFlightRefresh();
        if (freshAccessToken) {
          const retryHeaders = new AxiosHeaders(originalConfig.headers);
          retryHeaders.set("Authorization", `Bearer ${freshAccessToken}`);
          originalConfig.headers = retryHeaders;
          return instance.request(originalConfig);
        }
        tokenVaultStorage.clearTokens();
        store.dispatch(resetAuthState());
      }
      return Promise.reject(error);
    },
  );
};

export const api = axios.create({
  baseURL: baseURL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

export const api2 = axios.create({
  baseURL: baseURL_laravel,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

configureInterceptors(api);
configureInterceptors(api2);
