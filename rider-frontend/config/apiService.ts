import { Logger } from "@/utilities/utilityFunctions";
import { store } from "@/redux/store";
import { api } from "./apiClient";
import { dispatchBackendRequest } from "./backendAdapter";
import { resetAuthState } from "@/redux/slice/authSlice";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { isAuthenticationEndpoint, LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { tokenVaultStorage } from "./storage/tokenVault";

const requireAuthenticationConfiguration = (url: string): void => {
  const authUrl = process.env.EXPO_PUBLIC_LASO_AUTH_API_URL;
  if (!authUrl || !/^https:\/\//i.test(authUrl)) {
    throw new Error(
      `LASO authentication is not configured with an HTTPS endpoint. Set EXPO_PUBLIC_LASO_AUTH_API_URL to the approved LASO authentication API before using ${url}.`,
    );
  }
};

function formatApiError(error: any): Error {
  const responseData = error?.response?.data;
  if (responseData && typeof responseData === "object") {
    const msg =
      responseData?.error?.message ||
      responseData?.message ||
      error.message ||
      "Request failed";
    const err: any = new Error(msg);
    err.code = responseData?.error?.code || error.code;
    err.status = error?.response?.status;
    return err;
  }
  if (!error?.response) {
    return new Error(
      "Unable to reach the LaSO backend server. Check your network connection and retry.",
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

export const postReq = async ({
  url,
  data,
  headers,
}: PostReqParams): Promise<any> => {
  if (LASO_SIMULATION_MODE && !isAuthenticationEndpoint(url)) {
    return LocalSimulationService.request("POST", url, data);
  }
  if (LASO_SIMULATION_MODE) {
    requireAuthenticationConfiguration(url);
  }

  try {
    return await dispatchBackendRequest(api, "POST", url, data, headers);
  } catch (error: any) {
    Logger.log("APIerror->", error?.message || error);
    if (error?.response?.status === 401 && !url.includes("auth/")) {
      tokenVaultStorage.clearTokens();
      store.dispatch(resetAuthState());
    }
    throw formatApiError(error);
  }
};

export const getReq = async ({
  url,
  headers,
}: PostReqParams): Promise<any> => {
  if (LASO_SIMULATION_MODE) {
    return LocalSimulationService.request("GET", url);
  }

  try {
    return await dispatchBackendRequest(api, "GET", url, {}, headers);
  } catch (error: any) {
    if (error?.response?.status === 401) {
      tokenVaultStorage.clearTokens();
      store.dispatch(resetAuthState());
    }
    throw formatApiError(error);
  }
};

export const patchReq = async ({
  url,
  data,
  headers,
}: PostReqParams): Promise<any> => {
  if (LASO_SIMULATION_MODE) {
    return LocalSimulationService.request("POST", url, data);
  }

  try {
    return await dispatchBackendRequest(api, "PATCH", url, data || {}, headers);
  } catch (error: any) {
    if (error?.response?.status === 401) {
      tokenVaultStorage.clearTokens();
      store.dispatch(resetAuthState());
    }
    throw formatApiError(error);
  }
};

export const putReq = async ({
  url,
  data,
  headers,
}: PostReqParams): Promise<any> => {
  if (LASO_SIMULATION_MODE) {
    return LocalSimulationService.request("POST", url, data);
  }

  try {
    return await dispatchBackendRequest(api, "PUT", url, data || {}, headers);
  } catch (error: any) {
    if (error?.response?.status === 401) {
      tokenVaultStorage.clearTokens();
      store.dispatch(resetAuthState());
    }
    throw formatApiError(error);
  }
};

export const deleteReq = async ({
  url,
  headers,
}: {
  url: string;
  headers?: Record<string, string>;
}): Promise<any> => {
  if (LASO_SIMULATION_MODE) {
    return LocalSimulationService.request("GET", url);
  }

  try {
    return await dispatchBackendRequest(api, "DELETE", url, {}, headers);
  } catch (error: any) {
    if (error?.response?.status === 401) {
      tokenVaultStorage.clearTokens();
      store.dispatch(resetAuthState());
    }
    throw formatApiError(error);
  }
};
