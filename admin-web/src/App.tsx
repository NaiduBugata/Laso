import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/UiPrimitives';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { RidersPage } from './pages/RidersPage';
import { DriversPage, VehiclesPage } from './pages/DriversKycVehiclesPages';
import { ClaimsPage, ParcelsPage, RidesPage } from './pages/RidesAndParcelsPages';
import { PricingPage, RegionsPage, ServiceCategoriesPage } from './pages/CatalogGeoPricingPages';
import { DriverEarningsPage, PaymentsPage, PayoutsPage, WalletsAndLedgerPage } from './pages/FinancePages';
import { DailyRideReportsPage, OutstationRequestsPage, PoolRideReportsPage } from './pages/OperationsReportsPages';
import {
  ManageSegmentsPage,
  OutstationAdsPage,
  SegmentGroupingPage,
  SubscriptionPlansPage,
  VehicleModelsPage,
} from './pages/FleetManagementPages';
import {
  CustomerRetentionPage,
  PaymentLogsPage,
  RevenueAnalyticsPage,
  SystemAnalyticsPage,
  SystemLogsPage,
} from './pages/AnalyticsAndLogsPages';
import {
  CacheManagementPage,
  DevRideGeneratorPage,
  EmailTemplatesPage,
  LocationsHierarchyPage,
  RequiredActionsPage,
  SiteContentPage,
  SupportReasonsPage,
  SystemInfoPage,
} from './pages/AdminToolsPages';
import {
  AdminUsersPage,
  AuditLogsPage,
  NotificationsPage,
  PromotionsPage,
  ReportsPage,
  RewardsPage,
  RolesPage,
  SafetySosPage,
  SettingsPage,
  SupportTicketsPage,
} from './pages/GrowthSupportGovernancePages';

function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { admin, loading, hasRole } = useAuth();
  if (loading) return <div className="empty-state">Restoring Admin Session...</div>;
  if (!admin) return <Navigate to="/login" replace />;
  if (roles && !hasRole(roles)) {
    return (
      <div className="card">
        <h3>403 — Access Restricted</h3>
        <p>Your administrator role ({admin.role}) does not have permission for this module.</p>
      </div>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />

              {/* Daily, Outstation, Pool & Live Rides */}
              <Route path="live-rides" element={<RidesPage liveOnly />} />
              <Route path="rides" element={<RidesPage />} />
              <Route path="reports/daily-rides" element={<DailyRideReportsPage />} />
              <Route path="outstation/requests" element={<OutstationRequestsPage />} />
              <Route path="reports/pool-rides" element={<PoolRideReportsPage />} />
              <Route path="services" element={<ServiceCategoriesPage />} />

              {/* Vehicles, Segments, Fares & Subscriptions */}
              <Route path="vehicles/segments" element={<ManageSegmentsPage />} />
              <Route path="vehicles/grouping" element={<SegmentGroupingPage />} />
              <Route path="vehicles/types" element={<VehicleModelsPage isOutstation={false} />} />
              <Route path="vehicles/outstation-types" element={<VehicleModelsPage isOutstation />} />
              <Route path="vehicles/subscriptions" element={<SubscriptionPlansPage category="daily_segment" title="Driver Subscription Plans" />} />
              <Route path="vehicles/outstation-subscriptions" element={<SubscriptionPlansPage category="outstation" title="Outstation Subscription Plans" />} />
              <Route path="vehicles/ads-subscriptions" element={<SubscriptionPlansPage category="ads" title="Advertisement Subscription Plans" />} />
              <Route path="ads" element={<OutstationAdsPage />} />

              {/* Parcels, Users, Drivers, KYC */}
              <Route path="parcels" element={<ParcelsPage />} />
              <Route path="claims" element={<ProtectedRoute roles={['super_admin', 'support', 'finance', 'ops_dispatch']}><ClaimsPage /></ProtectedRoute>} />
              <Route path="riders" element={<RidersPage />} />
              <Route path="drivers" element={<DriversPage />} />
              <Route path="kyc" element={<DriversPage initialKycOnly kycScope="daily" />} />
              <Route path="kyc/outstation" element={<DriversPage initialKycOnly kycScope="outstation" />} />
              <Route path="vehicles" element={<VehiclesPage />} />

              {/* Locations & Pricing */}
              <Route path="locations/hierarchy" element={<LocationsHierarchyPage />} />
              <Route path="regions" element={<RegionsPage />} />
              <Route path="pricing" element={<PricingPage />} />

              {/* Analytics & Finance */}
              <Route path="analytics/system" element={<SystemAnalyticsPage />} />
              <Route path="analytics/retention" element={<CustomerRetentionPage />} />
              <Route path="analytics/revenue" element={<RevenueAnalyticsPage />} />
              <Route path="analytics/payment-logs" element={<PaymentLogsPage />} />
              <Route path="analytics/system-logs" element={<SystemLogsPage />} />
              <Route path="payments" element={<ProtectedRoute roles={['super_admin', 'finance', 'support']}><PaymentsPage /></ProtectedRoute>} />
              <Route path="wallets" element={<ProtectedRoute roles={['super_admin', 'finance']}><WalletsAndLedgerPage /></ProtectedRoute>} />
              <Route path="driver-earnings" element={<DriverEarningsPage />} />
              <Route path="payouts" element={<ProtectedRoute roles={['super_admin', 'finance']}><PayoutsPage /></ProtectedRoute>} />

              {/* Growth, Support & Site Content */}
              <Route path="promotions" element={<PromotionsPage />} />
              <Route path="rewards" element={<RewardsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="support/reasons" element={<SupportReasonsPage />} />
              <Route path="support" element={<ProtectedRoute roles={['super_admin', 'support', 'ops_dispatch', 'finance']}><SupportTicketsPage /></ProtectedRoute>} />
              <Route path="required-actions" element={<RequiredActionsPage />} />
              <Route path="safety" element={<ProtectedRoute roles={['super_admin', 'ops_dispatch', 'support']}><SafetySosPage /></ProtectedRoute>} />
              <Route path="content" element={<SiteContentPage />} />

              {/* Administration & System Tools */}
              <Route path="reports" element={<ReportsPage />} />
              <Route path="admin-users" element={<ProtectedRoute roles={['super_admin']}><AdminUsersPage /></ProtectedRoute>} />
              <Route path="roles" element={<RolesPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route path="admin/email-templates" element={<EmailTemplatesPage />} />
              <Route path="admin/system-info" element={<ProtectedRoute roles={['super_admin', 'ops_dispatch']}><SystemInfoPage /></ProtectedRoute>} />
              <Route path="admin/cache" element={<ProtectedRoute roles={['super_admin', 'ops_dispatch']}><CacheManagementPage /></ProtectedRoute>} />
              <Route path="admin/ride-generator" element={<ProtectedRoute roles={['super_admin', 'ops_dispatch']}><DevRideGeneratorPage /></ProtectedRoute>} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
