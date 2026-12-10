import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:3000/api/v1' : 'http://127.0.0.1:3000/api/v1');

export const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://127.0.0.1:3000');

const ACCESS_KEY = 'laso_admin_mobile_access';
const REFRESH_KEY = 'laso_admin_mobile_refresh';
const ADMIN_KEY = 'laso_admin_mobile_profile';

async function saveSecret(key: string, val: string) {
  try {
    await SecureStore.setItemAsync(key, val);
  } catch {
    await AsyncStorage.setItem(key, val);
  }
}

async function readSecret(key: string): Promise<string | null> {
  try {
    const v = await SecureStore.getItemAsync(key);
    if (v !== null) return v;
  } catch {
    // Fallback cleanly
  }
  return AsyncStorage.getItem(key);
}

async function deleteSecret(key: string) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
  await AsyncStorage.removeItem(key);
}

export interface MobileAdminUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  permissions: string[];
  mfaEnabled: boolean;
}

export async function storeMobileSession(accessToken: string, refreshToken: string, admin: MobileAdminUser) {
  await Promise.all([
    saveSecret(ACCESS_KEY, accessToken),
    saveSecret(REFRESH_KEY, refreshToken),
    saveSecret(ADMIN_KEY, JSON.stringify(admin)),
  ]);
}

export async function clearMobileSession() {
  await Promise.all([deleteSecret(ACCESS_KEY), deleteSecret(REFRESH_KEY), deleteSecret(ADMIN_KEY)]);
}

export async function loadStoredSession(): Promise<{ accessToken: string | null; refreshToken: string | null; admin: MobileAdminUser | null }> {
  const [accessToken, refreshToken, adminRaw] = await Promise.all([
    readSecret(ACCESS_KEY),
    readSecret(REFRESH_KEY),
    readSecret(ADMIN_KEY),
  ]);
  let admin: MobileAdminUser | null = null;
  if (adminRaw) {
    try {
      admin = JSON.parse(adminRaw) as MobileAdminUser;
    } catch {
      admin = null;
    }
  }
  return { accessToken, refreshToken, admin };
}

export const mobileHttp = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

mobileHttp.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const tok = await readSecret(ACCESS_KEY);
  if (tok) config.headers.Authorization = `Bearer ${tok}`;
  return config;
});

let refreshPromise: Promise<string | null> | null = null;
let onUnauthorizedCb: (() => void) | null = null;

export function setOnMobileUnauthorized(cb: () => void) {
  onUnauthorizedCb = cb;
}

async function refreshAdminAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const refresh = await readSecret(REFRESH_KEY);
    if (!refresh) return null;
    try {
      const res = await axios.post(`${API_URL}/admin/auth/token/refresh`, { refreshToken: refresh });
      const next = res.data?.data;
      if (next?.accessToken && next?.refreshToken) {
        await saveSecret(ACCESS_KEY, next.accessToken);
        await saveSecret(REFRESH_KEY, next.refreshToken);
        return next.accessToken as string;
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

mobileHttp.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const orig = err.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (err.response?.status === 401 && orig && !orig._retry && !orig.url?.includes('/admin/auth/')) {
      orig._retry = true;
      const freshToken = await refreshAdminAccessToken();
      if (freshToken) {
        orig.headers.Authorization = `Bearer ${freshToken}`;
        return mobileHttp(orig);
      }
      await clearMobileSession();
      onUnauthorizedCb?.();
    }
    return Promise.reject(err);
  },
);

export function formatMoney(minor = 0, currency = 'BTN'): string {
  const n = Number.isFinite(Number(minor)) ? Number(minor) : 0;
  return `${currency} ${(n / 100).toFixed(2)}`;
}

export const mobileApi = {
  login: async (email: string, password: string, totpCode?: string) =>
    (await mobileHttp.post('/admin/auth/login', { email, password, ...(totpCode ? { totpCode } : {}) })).data.data,
  me: async () => (await mobileHttp.get('/admin/auth/me')).data.data as MobileAdminUser,
  logout: async () => mobileHttp.post('/admin/auth/logout'),

  dashboardOverview: async (preset = '30d') =>
    (await mobileHttp.get('/admin/dashboard/overview', { params: { preset } })).data.data,

  dailyRides: async (params?: Record<string, unknown>) =>
    (await mobileHttp.get('/admin/reports/daily-rides', { params })).data.data,
  outstationRequests: async (params?: Record<string, unknown>) =>
    (await mobileHttp.get('/admin/outstation/requests', { params })).data.data,
  acceptOutstationBid: async (requestId: string, bidId: string) =>
    (await mobileHttp.post(`/admin/outstation/requests/${requestId}/bids/${bidId}/accept`)).data.data,
  poolRides: async (params?: Record<string, unknown>) =>
    (await mobileHttp.get('/admin/reports/pool-rides', { params })).data.data,

  rides: async (params?: Record<string, unknown>) => (await mobileHttp.get('/admin/rides', { params })).data.data,
  cancelRide: async (id: string, reason: string) =>
    (await mobileHttp.post(`/admin/rides/${id}/reassign-or-cancel`, { reason })).data.data,
  parcels: async (params?: Record<string, unknown>) => (await mobileHttp.get('/admin/parcels', { params })).data.data,
  riders: async (params?: Record<string, unknown>) => (await mobileHttp.get('/admin/riders', { params })).data.data,
  riderStatus: async (id: string, status: 'active' | 'suspended') =>
    (await mobileHttp.patch(`/admin/riders/${id}/status`, { status })).data.data,

  drivers: async (params?: Record<string, unknown>) => (await mobileHttp.get('/admin/drivers', { params })).data.data,
  driverDetail: async (id: string) => (await mobileHttp.get(`/admin/drivers/${id}`)).data.data,
  scopedKycReview: async (driverId: string, kycScope: 'daily' | 'outstation' | 'all', decision: string, reason?: string) =>
    (await mobileHttp.post(`/admin/drivers/${driverId}/scoped-kyc-review`, { kycScope, decision, reason })).data.data,
  reviewDoc: async (driverId: string, docId: string, decision: string, rejectionReason?: string) =>
    (await mobileHttp.post(`/admin/drivers/${driverId}/documents/${docId}/review`, { decision, rejectionReason })).data.data,
  vehicles: async (params?: Record<string, unknown>) => (await mobileHttp.get('/admin/vehicles', { params })).data.data,
  reviewVehicle: async (vehicleId: string, decision: 'approved' | 'rejected') =>
    (await mobileHttp.post(`/admin/vehicles/${vehicleId}/review`, { decision })).data.data,

  payouts: async (status?: string) => (await mobileHttp.get('/admin/payouts', { params: { status } })).data.data,
  approvePayout: async (id: string) =>
    (await mobileHttp.post(`/admin/payouts/${id}/approve`, { bankReference: `MOB-${Date.now()}` })).data.data,
  rejectPayout: async (id: string) =>
    (await mobileHttp.post(`/admin/payouts/${id}/reject`, { reason: 'Rejected on Admin Mobile' })).data.data,
  claims: async () => (await mobileHttp.get('/admin/parcels/claims')).data.data,
  resolveClaim: async (id: string, amountMinor: number) =>
    (await mobileHttp.post(`/admin/parcels/claims/${id}/resolve`, { approvedAmountMinor: amountMinor, resolutionNotes: 'Resolved on Admin Mobile' })).data.data,

  payments: async () => (await mobileHttp.get('/admin/payments', { params: { page: 1, limit: 30 } })).data.data,
  paymentLogs: async () => (await mobileHttp.get('/admin/payments/logs', { params: { page: 1, limit: 30 } })).data.data,
  ledger: async () => (await mobileHttp.get('/admin/ledger/transactions', { params: { page: 1, limit: 30 } })).data.data,
  refunds: async () => (await mobileHttp.get('/admin/refunds')).data.data,
  revenueAnalytics: async () => (await mobileHttp.get('/admin/analytics/revenue')).data.data,
  systemAnalytics: async () => (await mobileHttp.get('/admin/analytics/system')).data.data,

  segments: async () => (await mobileHttp.get('/admin/vehicle-categories')).data.data,
  vehicleModels: async (isOutstation?: string) =>
    (await mobileHttp.get('/admin/vehicle-models', { params: isOutstation ? { isOutstation } : {} })).data.data,
  subPlans: async () => (await mobileHttp.get('/admin/subscriptions/plans')).data.data,
  ads: async () => (await mobileHttp.get('/admin/ads')).data.data,
  pricing: async () => (await mobileHttp.get('/admin/pricing-rules')).data.data,
  regions: async () => (await mobileHttp.get('/admin/regions')).data.data,
  subdivisions: async () => (await mobileHttp.get('/admin/locations/subdivisions')).data.data,
  services: async () => (await mobileHttp.get('/admin/service-categories')).data.data,
  promos: async () => (await mobileHttp.get('/admin/promotions')).data.data,
  supportReasons: async () => (await mobileHttp.get('/admin/support/reasons')).data.data,
  requiredActions: async () => (await mobileHttp.get('/admin/required-actions')).data.data,
  notifications: async () => (await mobileHttp.get('/admin/notifications')).data.data,
  tickets: async () => (await mobileHttp.get('/admin/support/tickets', { params: { page: 1, limit: 30 } })).data.data,
  sos: async () => (await mobileHttp.get('/admin/sos')).data.data,
  resolveSos: async (id: string) => (await mobileHttp.post(`/admin/sos/${id}/resolve`, { status: 'resolved', notes: 'Resolved via Admin Mobile' })).data.data,
  siteContent: async () => (await mobileHttp.get('/admin/site-content')).data.data,
  emailTemplates: async () => (await mobileHttp.get('/admin/email-templates')).data.data,
  previewEmail: async (key: string) => (await mobileHttp.get(`/admin/email-templates/${key}/preview`)).data.data,
  logsSummary: async () => (await mobileHttp.get('/admin/system/logs/summary')).data.data,
  systemInfo: async () => (await mobileHttp.get('/admin/system/info')).data.data,
  reports: async () => (await mobileHttp.get('/admin/reports/summary')).data.data,
  adminUsers: async () => (await mobileHttp.get('/admin/admin-users')).data.data,
  auditLogs: async () => (await mobileHttp.get('/admin/audit-logs', { params: { page: 1, limit: 30 } })).data.data,
};
