import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://127.0.0.1:3000';

const ACCESS_KEY = 'laso_admin_access';
const REFRESH_KEY = 'laso_admin_refresh';
const ADMIN_KEY = 'laso_admin_profile';

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  role: string;
  permissions: string[];
  mfaEnabled: boolean;
  lastLoginAt?: string;
}

export function getStoredTokens() {
  return {
    accessToken: sessionStorage.getItem(ACCESS_KEY) || '',
    refreshToken: sessionStorage.getItem(REFRESH_KEY) || '',
  };
}

export function setStoredSession(accessToken: string, refreshToken: string, admin: AdminProfile) {
  sessionStorage.setItem(ACCESS_KEY, accessToken);
  sessionStorage.setItem(REFRESH_KEY, refreshToken);
  sessionStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
}

export function clearStoredSession() {
  sessionStorage.removeItem(ACCESS_KEY);
  sessionStorage.removeItem(REFRESH_KEY);
  sessionStorage.removeItem(ADMIN_KEY);
}

export function getStoredAdmin(): AdminProfile | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_KEY);
    return raw ? (JSON.parse(raw) as AdminProfile) : null;
  } catch {
    return null;
  }
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'LaSO-Admin-Web',
  },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const { accessToken } = getStoredTokens();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/admin/auth/login') && !original.url?.includes('/admin/auth/token/refresh')) {
      original._retry = true;
      const { refreshToken } = getStoredTokens();
      if (refreshToken) {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/admin/auth/token/refresh`, { refreshToken })
            .then((res) => {
              const payload = res.data?.data;
              if (payload?.accessToken && payload?.refreshToken) {
                sessionStorage.setItem(ACCESS_KEY, payload.accessToken);
                sessionStorage.setItem(REFRESH_KEY, payload.refreshToken);
                return payload.accessToken as string;
              }
              return null;
            })
            .catch(() => null)
            .finally(() => {
              refreshPromise = null;
            });
        }
        const nextAccess = await refreshPromise;
        if (nextAccess) {
          original.headers.Authorization = `Bearer ${nextAccess}`;
          return http(original);
        }
      }
      clearStoredSession();
      window.dispatchEvent(new CustomEvent('laso:session-expired'));
    }
    return Promise.reject(error);
  },
);

export function unwrap<T>(res: { data: { data: T } }): T {
  return res.data.data;
}

export function extractErrorMessage(err: unknown): string {
  const ax = err as AxiosError<{ error?: { message?: string }; message?: string | string[] }>;
  const msg = ax?.response?.data?.error?.message || ax?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  if (typeof msg === 'string' && msg.trim()) return msg;
  return (err as Error)?.message || 'Request failed';
}

export const adminApi = {
  login: async (email: string, password: string, totpCode?: string) =>
    unwrap<{ admin: AdminProfile; accessToken: string; refreshToken: string }>(
      await http.post('/admin/auth/login', { email, password, ...(totpCode ? { totpCode } : {}) }),
    ),
  me: async () => unwrap<AdminProfile>(await http.get('/admin/auth/me')),
  logout: async () => http.post('/admin/auth/logout'),
  logoutAll: async () => http.post('/admin/auth/logout-all'),
  sessions: async () => unwrap<any[]>(await http.get('/admin/auth/sessions')),
  changePassword: async (currentPassword: string, newPassword: string) =>
    unwrap<{ passwordUpdated: boolean }>(await http.post('/admin/auth/change-password', { currentPassword, newPassword })),
  setupMfa: async () => unwrap<{ secretBase32: string; otpauthUri: string }>(await http.post('/admin/auth/mfa/setup')),
  verifyMfa: async (totpCode: string) => unwrap<{ mfaEnabled: boolean }>(await http.post('/admin/auth/mfa/verify', { totpCode })),
  requestRecovery: async (email: string) => unwrap<{ sent: boolean; devRecoveryToken?: string }>(await http.post('/admin/auth/recovery/request', { email })),
  confirmRecovery: async (recoveryToken: string, newPassword: string) =>
    unwrap<{ recovered: boolean }>(await http.post('/admin/auth/recovery/confirm', { recoveryToken, newPassword })),

  dashboardMetrics: async (params: Record<string, string | undefined>) =>
    unwrap<any>(await http.get('/admin/dashboard/metrics', { params })),
  dashboardOverview: async (params: Record<string, string | undefined>) =>
    unwrap<any>(await http.get('/admin/dashboard/overview', { params })),

  // Reports & Outstation
  dailyRideReports: async (params: Record<string, unknown>) =>
    unwrap<any>(await http.get('/admin/reports/daily-rides', { params })),
  exportDailyRidesCsv: async (params: Record<string, unknown>) =>
    (await http.get('/admin/reports/daily-rides/export', { params, responseType: 'text' })).data as string,
  poolRideReports: async (params: Record<string, unknown>) =>
    unwrap<any>(await http.get('/admin/reports/pool-rides', { params })),
  listOutstation: async (params: Record<string, unknown>) =>
    unwrap<any>(await http.get('/admin/outstation/requests', { params })),
  createOutstation: async (body: Record<string, unknown>) =>
    unwrap<any>(await http.post('/admin/outstation/requests', body)),
  bidOutstation: async (requestId: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.post(`/admin/outstation/requests/${requestId}/bids`, body)),
  acceptOutstationBid: async (requestId: string, bidId: string) =>
    unwrap<any>(await http.post(`/admin/outstation/requests/${requestId}/bids/${bidId}/accept`)),

  // Riders & Drivers & Vehicles
  listRiders: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/riders', { params })),
  riderDetail: async (userId: string) => unwrap<any>(await http.get(`/admin/riders/${userId}`)),
  updateRiderStatus: async (userId: string, status: 'active' | 'suspended' | 'deleted') =>
    unwrap<any>(await http.patch(`/admin/riders/${userId}/status`, { status })),

  listDrivers: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/drivers', { params })),
  driverDetail: async (driverId: string) => unwrap<any>(await http.get(`/admin/drivers/${driverId}`)),
  reviewDriverDoc: async (driverId: string, docId: string, decision: string, rejectionReason?: string) =>
    unwrap<any>(await http.post(`/admin/drivers/${driverId}/documents/${docId}/review`, { decision, rejectionReason })),
  reviewDriverKyc: async (driverId: string, decision: string, rejectionReason?: string) =>
    unwrap<any>(await http.post(`/admin/drivers/${driverId}/kyc-review`, { decision, rejectionReason })),
  scopedKycReview: async (driverId: string, kycScope: 'daily' | 'outstation' | 'all', decision: string, reason?: string) =>
    unwrap<any>(await http.post(`/admin/drivers/${driverId}/scoped-kyc-review`, { kycScope, decision, reason })),
  updateDriverSuspension: async (driverId: string, isSuspended: boolean, reason?: string) =>
    unwrap<any>(await http.patch(`/admin/drivers/${driverId}/status`, { isSuspended, reason })),

  listVehicles: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/vehicles', { params })),
  reviewVehicle: async (vehicleId: string, decision: 'approved' | 'rejected', reason?: string) =>
    unwrap<any>(await http.post(`/admin/vehicles/${vehicleId}/review`, { decision, reason })),
  bulkVehicleReview: async (vehicleIds: string[], decision: 'approved' | 'rejected', reason?: string) =>
    unwrap<any>(await http.post('/admin/vehicles/bulk-review', { vehicleIds, decision, reason })),

  listRides: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/rides', { params })),
  rideDetail: async (rideId: string) => unwrap<any>(await http.get(`/admin/rides/${rideId}`)),
  reassignRide: async (rideId: string, driverId: string, reason?: string) =>
    unwrap<any>(await http.post(`/admin/rides/${rideId}/reassign`, { driverId, reason })),
  cancelRide: async (rideId: string, reason: string) =>
    unwrap<any>(await http.post(`/admin/rides/${rideId}/reassign-or-cancel`, { reason })),

  listParcels: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/parcels', { params })),
  parcelDetail: async (parcelId: string) => unwrap<any>(await http.get(`/admin/parcels/${parcelId}`)),
  assignParcelDriver: async (parcelId: string, driverId: string) =>
    unwrap<any>(await http.post(`/admin/parcels/${parcelId}/assign-driver`, { driverId })),
  listClaims: async () => unwrap<any[]>(await http.get('/admin/parcels/claims')),
  resolveClaim: async (claimId: string, approvedAmountMinor: number, resolutionNotes: string) =>
    unwrap<any>(await http.post(`/admin/parcels/claims/${claimId}/resolve`, { approvedAmountMinor, resolutionNotes })),

  // Vehicle Catalog, Groups, Models, Pricing
  listVehicleCategories: async () => unwrap<any[]>(await http.get('/admin/vehicle-categories')),
  upsertVehicleCategory: async (slug: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.put(`/admin/vehicle-categories/${slug}`, body)),
  reorderSegments: async (orderedSlugs: string[]) =>
    unwrap<any>(await http.patch('/admin/vehicle-categories/reorder', { orderedSlugs })),
  listVehicleGroups: async () => unwrap<any[]>(await http.get('/admin/vehicle-groups')),
  upsertVehicleGroup: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/vehicle-groups', body)),
  listVehicleModels: async (isOutstation?: string) =>
    unwrap<any[]>(await http.get('/admin/vehicle-models', { params: isOutstation ? { isOutstation } : {} })),
  createVehicleModel: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/vehicle-models', body)),
  updateVehicleModelStatus: async (id: string, status: 'active' | 'inactive' | 'archived') =>
    unwrap<any>(await http.patch(`/admin/vehicle-models/${id}/status`, { status })),

  listServiceCategories: async () => unwrap<any[]>(await http.get('/admin/service-categories')),
  upsertServiceCategory: async (slug: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.put(`/admin/service-categories/${slug}`, body)),

  // Subscriptions & Ads
  listSubPlans: async (category?: string) => unwrap<any[]>(await http.get('/admin/subscriptions/plans', { params: { category } })),
  upsertSubPlan: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/subscriptions/plans', body)),
  sandboxPurchaseSub: async (driverId: string, planId: string) =>
    unwrap<any>(await http.post('/admin/subscriptions/sandbox-purchase', { driverId, planId })),
  listSubRecords: async () => unwrap<any[]>(await http.get('/admin/subscriptions/records')),
  listAds: async (approvalStatus?: string) => unwrap<any[]>(await http.get('/admin/ads', { params: { approvalStatus } })),
  createAd: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/ads', body)),
  reviewAd: async (adId: string, approvalStatus: 'approved' | 'rejected', isActive?: boolean) =>
    unwrap<any>(await http.post(`/admin/ads/${adId}/review`, { approvalStatus, isActive })),

  // Geo & Locations
  listCountries: async () => unwrap<any[]>(await http.get('/admin/countries')),
  upsertCountry: async (iso2: string, body: Record<string, unknown>) => unwrap<any>(await http.put(`/admin/countries/${iso2}`, body)),
  listRegions: async () => unwrap<any[]>(await http.get('/admin/regions')),
  upsertRegion: async (slug: string, body: Record<string, unknown>) => unwrap<any>(await http.put(`/admin/regions/${slug}`, body)),
  listSubdivisions: async (countryCode?: string) => unwrap<any[]>(await http.get('/admin/locations/subdivisions', { params: { countryCode } })),
  upsertSubdivision: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/locations/subdivisions', body)),

  // Pricing
  listPricingRules: async (regionSlug?: string) => unwrap<any[]>(await http.get('/admin/pricing-rules', { params: { regionSlug } })),
  publishPricingRule: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/pricing-rules', body)),
  togglePricingRule: async (ruleId: string, isActive: boolean) =>
    unwrap<any>(await http.patch(`/admin/pricing-rules/${ruleId}/status`, { isActive })),
  previewPricing: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/pricing-rules/preview', { params })),

  // Finance & Analytics
  listPayments: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/payments', { params })),
  paymentLogs: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/payments/logs', { params })),
  listWallets: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/wallets', { params })),
  listLedgerTransactions: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/ledger/transactions', { params })),
  listRefunds: async () => unwrap<any[]>(await http.get('/admin/refunds')),
  createRefund: async (paymentId: string, amountMinor: number, reason: string) =>
    unwrap<any>(await http.post('/admin/refunds', { paymentId, amountMinor, reason })),
  adjustWallet: async (body: { ownerType: 'user' | 'driver'; ownerId: string; amountMinor: number; currencyCode: string; reason: string; idempotencyKey: string }) =>
    unwrap<any>(await http.post('/admin/wallet/adjustments', body)),
  listPayouts: async (status?: string) => unwrap<any[]>(await http.get('/admin/payouts', { params: { status } })),
  approvePayout: async (payoutId: string, bankReference?: string) =>
    unwrap<any>(await http.post(`/admin/payouts/${payoutId}/approve`, { bankReference })),
  rejectPayout: async (payoutId: string, reason: string) =>
    unwrap<any>(await http.post(`/admin/payouts/${payoutId}/reject`, { reason })),
  batchPayouts: async () => unwrap<any>(await http.post('/admin/payouts/batch')),

  systemAnalytics: async (params?: Record<string, unknown>) => unwrap<any>(await http.get('/admin/analytics/system', { params })),
  retentionAnalytics: async (params?: Record<string, unknown>) => unwrap<any>(await http.get('/admin/analytics/retention', { params })),
  revenueAnalytics: async (params?: Record<string, unknown>) => unwrap<any>(await http.get('/admin/analytics/revenue', { params })),

  // Marketing, Support, Actions, Notifications
  listPromos: async () => unwrap<any[]>(await http.get('/admin/promotions')),
  createPromo: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/promotions', body)),
  updatePromo: async (promoId: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.patch(`/admin/promotions/${promoId}`, body)),
  rewardsOverview: async () => unwrap<any>(await http.get('/admin/rewards/overview')),
  upsertRidePassPlan: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/ride-passes/plans', body)),

  listNotifications: async () => unwrap<any[]>(await http.get('/admin/notifications')),
  sendNotification: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/notifications', body)),

  listSupportReasons: async (reasonType?: number) => unwrap<any[]>(await http.get('/admin/support/reasons', { params: reasonType ? { reasonType } : {} })),
  upsertSupportReason: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/support/reasons', body)),
  listRequiredActions: async () => unwrap<any[]>(await http.get('/admin/required-actions')),
  upsertRequiredAction: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/required-actions', body)),

  listSupportTickets: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/support/tickets', { params })),
  ticketDetail: async (ticketId: string) => unwrap<any>(await http.get(`/admin/support/tickets/${ticketId}`)),
  updateTicket: async (ticketId: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.patch(`/admin/support/tickets/${ticketId}`, body)),
  replyTicket: async (ticketId: string, message: string) =>
    unwrap<any>(await http.post(`/admin/support/tickets/${ticketId}/reply`, { message })),

  listSos: async () => unwrap<any[]>(await http.get('/admin/sos')),
  acknowledgeSos: async (incidentId: string, notes?: string) =>
    unwrap<any>(await http.post(`/admin/sos/${incidentId}/acknowledge`, { notes })),
  resolveSos: async (incidentId: string, status: 'resolved' | 'false_alarm', notes?: string) =>
    unwrap<any>(await http.post(`/admin/sos/${incidentId}/resolve`, { status, notes })),

  // Site Content, Email Templates, System Tools
  listSiteContent: async () => unwrap<any[]>(await http.get('/admin/site-content')),
  upsertSiteContent: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/site-content', body)),
  listEmailTemplates: async () => unwrap<any[]>(await http.get('/admin/email-templates')),
  upsertEmailTemplate: async (body: Record<string, unknown>) => unwrap<any>(await http.put('/admin/email-templates', body)),
  previewEmailTemplate: async (templateKey: string, locale = 'en') =>
    unwrap<any>(await http.get(`/admin/email-templates/${templateKey}/preview`, { params: { locale } })),

  logsSummary: async () => unwrap<any[]>(await http.get('/admin/system/logs/summary')),
  queryLogs: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/system/logs', { params })),
  systemInfo: async () => unwrap<any>(await http.get('/admin/system/info')),
  listCache: async () => unwrap<any[]>(await http.get('/admin/system/cache')),
  invalidateCache: async (namespace: string, reason: string) =>
    unwrap<any>(await http.post('/admin/system/cache/invalidate', { namespace, reason })),
  listGenRuns: async () => unwrap<any[]>(await http.get('/admin/dev/ride-generator/runs')),
  generateTestRides: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/dev/ride-generator/generate', body)),
  cleanupGenRun: async (runId: string) => unwrap<any>(await http.post(`/admin/dev/ride-generator/${runId}/cleanup`)),

  listConfigs: async () => unwrap<any[]>(await http.get('/admin/app-configs')),
  updateConfig: async (key: string, value: Record<string, unknown>) =>
    unwrap<any>(await http.put('/admin/app-configs', { key, value })),

  listAdminUsers: async () => unwrap<any[]>(await http.get('/admin/admin-users')),
  createAdminUser: async (body: Record<string, unknown>) => unwrap<any>(await http.post('/admin/admin-users', body)),
  updateAdminUser: async (adminId: string, body: Record<string, unknown>) =>
    unwrap<any>(await http.patch(`/admin/admin-users/${adminId}`, body)),
  listRoles: async () => unwrap<Record<string, string[]>>(await http.get('/admin/roles')),
  listAuditLogs: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/audit-logs', { params })),

  reportSummary: async (params: Record<string, unknown>) => unwrap<any>(await http.get('/admin/reports/summary', { params })),
  exportCsv: async (dataset: string) => (await http.get('/admin/reports/export', { params: { dataset }, responseType: 'text' })).data as string,
};
