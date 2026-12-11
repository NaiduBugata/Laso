import AsyncStorage from "@react-native-async-storage/async-storage";
import axios, { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from "axios";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const extra = (Constants.expoConfig?.extra || {}) as Record<string, any>;

export const DRIVER_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  extra.apiBaseUrl ||
  "http://10.0.2.2:3000/api/v1";

export const DRIVER_SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ||
  extra.socketUrl ||
  "http://10.0.2.2:3000";

const ACCESS_KEY = "laso_driver_access_token";
const REFRESH_KEY = "laso_driver_refresh_token";

let memAccessToken: string | null = null;
let memRefreshToken: string | null = null;

async function readSecret(key: string): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(key);
    if (val) return val;
  } catch {}
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeSecret(key: string, value: string | null): Promise<void> {
  try {
    if (value) await SecureStore.setItemAsync(key, value);
    else await SecureStore.deleteItemAsync(key);
  } catch {}
  try {
    if (value) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
  } catch {}
}

export const driverTokenStore = {
  async hydrate(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
    const [a, r] = await Promise.all([readSecret(ACCESS_KEY), readSecret(REFRESH_KEY)]);
    memAccessToken = a;
    memRefreshToken = r;
    return { accessToken: a, refreshToken: r };
  },
  async setTokens(accessToken: string | null, refreshToken?: string | null): Promise<void> {
    memAccessToken = accessToken;
    await writeSecret(ACCESS_KEY, accessToken);
    if (refreshToken !== undefined) {
      memRefreshToken = refreshToken;
      await writeSecret(REFRESH_KEY, refreshToken);
    }
  },
  getAccessToken(): string | null {
    return memAccessToken;
  },
  getRefreshToken(): string | null {
    return memRefreshToken;
  },
  async clear(): Promise<void> {
    memAccessToken = null;
    memRefreshToken = null;
    await Promise.all([writeSecret(ACCESS_KEY, null), writeSecret(REFRESH_KEY, null)]);
  },
};

function unwrap<T = any>(payload: any): T {
  if (payload && typeof payload === "object" && "success" in payload && "data" in payload) {
    return payload.data as T;
  }
  return payload as T;
}

export function extractApiError(error: unknown): string {
  const err = error as AxiosError<any>;
  const data = err?.response?.data;
  if (data && typeof data === "object") {
    return String(data?.error?.message || data?.message || err.message || "Request failed");
  }
  if (err && !err.response) {
    return "Cannot reach the LaSO backend server. Check your network connection.";
  }
  return error instanceof Error ? error.message : String(error);
}

let refreshPromise: Promise<string | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setOnDriverUnauthorized(cb: () => void) {
  onUnauthorizedCallback = cb;
}

async function performRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const refreshToken = memRefreshToken || (await readSecret(REFRESH_KEY));
    if (!refreshToken) return null;
    try {
      const res = await axios.post(
        `${DRIVER_API_BASE_URL}/driver/auth/token/refresh`,
        { refreshToken },
        { timeout: 15000, headers: { "Content-Type": "application/json" } },
      );
      const data = unwrap<{ accessToken?: string; refreshToken?: string }>(res.data);
      if (data?.accessToken && data?.refreshToken) {
        await driverTokenStore.setTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export const driverHttp = axios.create({
  baseURL: DRIVER_API_BASE_URL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

driverHttp.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const headers = new AxiosHeaders(config.headers);
  if (memAccessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${memAccessToken}`);
  }
  config.headers = headers;
  return config;
});

driverHttp.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes("/driver/auth/token/refresh") &&
      !original.url?.includes("/driver/auth/otp/") &&
      !original.url?.includes("/driver/auth/login") &&
      !original.url?.includes("/driver/auth/register") &&
      !original.url?.includes("/driver/auth/password/") &&
      !original.url?.includes("/verify-otp") &&
      !original.url?.includes("/status")
    ) {
      original._retry = true;
      const fresh = await performRefresh();
      if (fresh) {
        const headers = new AxiosHeaders(original.headers);
        headers.set("Authorization", `Bearer ${fresh}`);
        original.headers = headers;
        return driverHttp.request(original);
      }
      await driverTokenStore.clear();
      onUnauthorizedCallback?.();
    }
    return Promise.reject(error);
  },
);

export const driverApi = {
  // Authentication (6-digit mobile OTP)
  async sendOtp(body: { phone: string; countryCode: "BT" | "IN"; purpose?: "login" | "register" }) {
    const res = await driverHttp.post("/driver/auth/otp/send", body);
    return unwrap<{
      phoneE164: string;
      countryCode: string;
      callingCode: string;
      expiresInSeconds: number;
      resendAfterSeconds?: number;
      devOtp?: string;
    }>(res.data);
  },
  async verifyOtp(body: {
    phone: string;
    countryCode: "BT" | "IN";
    otp: string;
    purpose?: "login" | "register";
    fullName?: string;
    email?: string;
    serviceRegionSlug?: string;
  }) {
    const res = await driverHttp.post("/driver/auth/otp/verify", {
      ...body,
      platform: "android",
    });
    const data = unwrap(res.data);
    if (data?.accessToken) {
      await driverTokenStore.setTokens(data.accessToken, data.refreshToken);
    }
    return data;
  },
  async registerWithPassword(body: {
    fullName: string;
    phone: string;
    countryCode: string;
    password: string;
    confirmPassword: string;
    email?: string;
    serviceRegionSlug?: string;
    acceptedTerms: boolean;
  }) {
    const res = await driverHttp.post("/driver/auth/register", body);
    const data = unwrap(res.data);
    await driverTokenStore.setTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async loginWithPassword(body: { phone: string; countryCode: string; password: string }) {
    const res = await driverHttp.post("/driver/auth/login", body);
    const data = unwrap(res.data);
    await driverTokenStore.setTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async logout() {
    try {
      await driverHttp.post("/driver/auth/logout", {});
    } catch {}
    await driverTokenStore.clear();
  },

  // Profile & KYC & Vehicles
  async getMe() {
    const res = await driverHttp.get("/driver/me");
    return unwrap(res.data);
  },
  async updateMe(body: Record<string, unknown>) {
    const res = await driverHttp.patch("/driver/me", body);
    return unwrap(res.data);
  },
  async submitOnboardingProfile(body: Record<string, unknown>) {
    const res = await driverHttp.post("/driver/onboarding/profile", body);
    return unwrap(res.data);
  },
  async getKycRequirements(countryCode = "BT") {
    const res = await driverHttp.get(`/driver/kyc/requirements?countryCode=${encodeURIComponent(countryCode)}`);
    return unwrap(res.data);
  },
  async listDocuments() {
    const res = await driverHttp.get("/driver/onboarding/documents");
    return unwrap(res.data) as Array<Record<string, any>>;
  },
  async uploadDocumentBase64(mimeType: string, base64Data: string) {
    const res = await driverHttp.post("/driver/onboarding/documents/upload", { mimeType, base64Data });
    return unwrap<{ fileKey: string; viewUrl: string; mimeType: string; sizeBytes: number }>(res.data);
  },
  async registerDocument(body: { docType: string; documentNumber: string; fileKey: string; expiryDate?: string }) {
    const res = await driverHttp.post("/driver/onboarding/documents", body);
    return unwrap(res.data);
  },
  async listVehicles() {
    const res = await driverHttp.get("/driver/vehicles");
    return unwrap(res.data) as Array<Record<string, any>>;
  },
  async registerVehicle(body: {
    categorySlug: string;
    countryCode?: string;
    plateNumber: string;
    makeModel: string;
    color?: string;
    year?: number;
    eligibleRegionSlugs?: string[];
  }) {
    const res = await driverHttp.post("/driver/onboarding/vehicles", body);
    return unwrap(res.data);
  },
  async activateVehicle(vehicleId: string) {
    const res = await driverHttp.patch(`/driver/vehicles/${vehicleId}/activate`, {});
    return unwrap(res.data);
  },

  // Availability & GPS Location
  async toggleOnline(body: { onlineStatus: "online" | "offline"; latitude?: number; longitude?: number; vehicleId?: string }) {
    const res = await driverHttp.patch("/driver/me/status", body);
    return unwrap(res.data);
  },
  async pingLocation(body: { latitude: number; longitude: number; heading?: number; speedMps?: number }) {
    const res = await driverHttp.post("/driver/me/location", {
      ...body,
      recordedAt: new Date().toISOString(),
    });
    return unwrap(res.data);
  },

  // Rides
  async getPendingOffers() {
    const res = await driverHttp.get("/driver/offers");
    return unwrap<{ rideOffers: any[]; parcelOffers: any[] }>(res.data);
  },
  async getActiveRide() {
    const res = await driverHttp.get("/driver/rides/active");
    return unwrap(res.data);
  },
  async listRides(page = 1, limit = 30) {
    const res = await driverHttp.get(`/driver/rides?page=${page}&limit=${limit}`);
    return unwrap<{ items: any[]; total: number }>(res.data);
  },
  async acceptRide(rideId: string) {
    const res = await driverHttp.post(`/driver/rides/${rideId}/accept`, {});
    return unwrap(res.data);
  },
  async rejectRide(rideId: string) {
    const res = await driverHttp.post(`/driver/rides/${rideId}/reject`, {});
    return unwrap(res.data);
  },
  async markArrived(rideId: string) {
    const res = await driverHttp.post(`/driver/rides/${rideId}/arrived`, {});
    return unwrap(res.data);
  },
  async verifyRideOtp(rideId: string, otp: string) {
    const res = await driverHttp.post(`/driver/rides/${rideId}/verify-otp`, { otp });
    return unwrap(res.data);
  },
  async completeRide(rideId: string) {
    const res = await driverHttp.post(`/driver/rides/${rideId}/complete`, {});
    return unwrap(res.data);
  },
  async cancelRide(rideId: string, reasonCode = "DRIVER_CANCELLED") {
    const res = await driverHttp.post(`/driver/rides/${rideId}/cancel`, { reasonCode });
    return unwrap(res.data);
  },
  async reviewPassenger(rideId: string, rating: number, comment = "") {
    const res = await driverHttp.post(`/driver/rides/${rideId}/review`, { rating, comment });
    return unwrap(res.data);
  },

  // Parcels
  async getActiveParcel() {
    const res = await driverHttp.get("/driver/parcels/active");
    return unwrap(res.data);
  },
  async listParcels() {
    const res = await driverHttp.get("/driver/parcels");
    return unwrap<any[]>(res.data);
  },
  async acceptParcel(parcelId: string) {
    const res = await driverHttp.post(`/driver/parcels/${parcelId}/accept`, {});
    return unwrap(res.data);
  },
  async rejectParcel(parcelId: string) {
    const res = await driverHttp.post(`/driver/parcels/${parcelId}/reject`, {});
    return unwrap(res.data);
  },
  async uploadParcelPodBase64(parcelId: string, mimeType: string, base64Data: string) {
    const res = await driverHttp.post(`/driver/parcels/${parcelId}/pod/upload`, { mimeType, base64Data });
    return unwrap<{ fileKey: string; viewUrl: string }>(res.data);
  },
  async advanceParcelStatus(
    parcelId: string,
    body: { status: "picked_up" | "in_transit" | "delivered" | "failed"; otp?: string; photoKeys?: string[]; reason?: string },
  ) {
    const res = await driverHttp.post(`/driver/parcels/${parcelId}/status`, body);
    return unwrap(res.data);
  },
  async cancelParcel(parcelId: string, reason = "DRIVER_UNAVAILABLE") {
    const res = await driverHttp.post(`/driver/parcels/${parcelId}/cancel`, { reason });
    return unwrap(res.data);
  },

  // Earnings, Wallet & Payouts
  async getEarnings(period: "daily" | "weekly" | "monthly" | "all" = "all") {
    const res = await driverHttp.get(`/driver/earnings?period=${period}`);
    return unwrap(res.data);
  },
  async getWallet() {
    const res = await driverHttp.get("/driver/wallet");
    return unwrap(res.data);
  },
  async getPayouts() {
    const res = await driverHttp.get("/driver/payouts");
    return unwrap<any[]>(res.data);
  },
  async requestPayout(amountMinor: number, currencyCode = "BTN", bankAccountLast4?: string) {
    const res = await driverHttp.post("/driver/payouts", { amountMinor, currencyCode, bankAccountLast4 });
    return unwrap(res.data);
  },

  // Comms & Support & Safety
  async getNotifications() {
    const res = await driverHttp.get("/notifications");
    return unwrap<any[]>(res.data);
  },
  async markNotificationRead(id: string) {
    const res = await driverHttp.patch(`/notifications/${id}/read`, {});
    return unwrap(res.data);
  },
  async sendChatMessage(rideId: string, body: string) {
    const res = await driverHttp.post(`/rides/${rideId}/messages`, {
      body,
      clientMsgId: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
    return unwrap(res.data);
  },
  async getRideMessages(rideId: string) {
    const res = await driverHttp.get(`/rides/${rideId}/messages`);
    return unwrap<any[]>(res.data);
  },
  async createSupportTicket(subject: string, description: string, category = "driver_support", rideId?: string) {
    const res = await driverHttp.post("/support/tickets", { subject, description, category, rideId });
    return unwrap(res.data);
  },
  async triggerSos(rideId: string, latitude: number, longitude: number, notes = "Driver emergency SOS") {
    const res = await driverHttp.post(`/rides/${rideId}/sos`, { latitude, longitude, notes });
    return unwrap(res.data);
  },
};
