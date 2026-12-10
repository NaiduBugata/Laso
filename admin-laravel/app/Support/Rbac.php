<?php

namespace App\Support;

class Rbac
{
    /**
     * Role-based access rules aligned with backend RBAC and admin-web ProtectedRoute gates.
     * The Node.js backend remains the final authorization authority.
     */
    public const ROLE_ACCESS = [
        'dashboard' => ['super_admin', 'ops_dispatch', 'kyc_reviewer', 'finance', 'support', 'read_only'],
        'operations' => ['super_admin', 'ops_dispatch', 'support', 'read_only'],
        'operations_write' => ['super_admin', 'ops_dispatch'],
        'drivers_kyc' => ['super_admin', 'ops_dispatch', 'kyc_reviewer', 'read_only'],
        'drivers_kyc_write' => ['super_admin', 'ops_dispatch', 'kyc_reviewer'],
        'riders_read' => ['super_admin', 'ops_dispatch', 'kyc_reviewer', 'finance', 'support', 'read_only'],
        'riders_write' => ['super_admin', 'ops_dispatch', 'support'],
        'finance' => ['super_admin', 'finance'],
        'analytics_read' => ['super_admin', 'ops_dispatch', 'finance', 'read_only'],
        'catalog_pricing' => ['super_admin', 'ops_dispatch', 'finance', 'read_only'],
        'catalog_pricing_write' => ['super_admin', 'ops_dispatch', 'finance'],
        'support' => ['super_admin', 'support', 'ops_dispatch'],
        'safety' => ['super_admin', 'ops_dispatch', 'support'],
        'governance' => ['super_admin', 'ops_dispatch', 'kyc_reviewer', 'finance', 'support', 'read_only'],
        'super_admin' => ['super_admin'],
    ];

    public static function hasRole(?array $admin, array|string $allowedRoles): bool
    {
        if (!$admin || empty($admin['role'])) {
            return false;
        }
        $role = (string) $admin['role'];
        if ($role === 'super_admin') {
            return true;
        }
        $allowed = is_array($allowedRoles) ? $allowedRoles : [$allowedRoles];

        return in_array($role, $allowed, true);
    }

    public static function canAccess(?array $admin, string $area): bool
    {
        $roles = self::ROLE_ACCESS[$area] ?? ['super_admin'];

        return self::hasRole($admin, $roles);
    }

    public static function hasPermission(?array $admin, string $permission): bool
    {
        if (!$admin) {
            return false;
        }
        if (($admin['role'] ?? '') === 'super_admin') {
            return true;
        }
        $perms = $admin['permissions'] ?? [];
        if (in_array('*', $perms, true) || in_array('all', $perms, true)) {
            return true;
        }

        return in_array($permission, $perms, true);
    }

    /**
     * Sidebar navigation structure matching admin-web Layout SIDEBAR_GROUPS.
     */
    public static function sidebarGroups(): array
    {
        return [
            [
                'id' => 'overview',
                'label' => 'Dashboard',
                'area' => 'dashboard',
                'items' => [
                    ['label' => 'Operations Overview', 'route' => 'dashboard', 'path' => '/'],
                ],
            ],
            [
                'id' => 'ops-reports',
                'label' => 'Operations & Reports',
                'area' => 'operations',
                'items' => [
                    ['label' => 'Live Rides & Dispatch', 'route' => 'live-rides', 'path' => '/live-rides'],
                    ['label' => 'Daily Ride Reports', 'route' => 'reports.daily-rides', 'path' => '/reports/daily-rides'],
                    ['label' => 'Ride History Ledger', 'route' => 'rides.index', 'path' => '/rides'],
                ],
            ],
            [
                'id' => 'outstation',
                'label' => 'Outstation Reports',
                'area' => 'operations',
                'items' => [
                    ['label' => 'All Requests & Bids', 'route' => 'outstation.requests', 'path' => '/outstation/requests'],
                    ['label' => 'Booked / Active', 'route' => 'outstation.requests', 'query' => ['status' => 'booked'], 'path' => '/outstation/requests?status=booked'],
                ],
            ],
            [
                'id' => 'pool',
                'label' => 'Pool Rides',
                'area' => 'operations',
                'items' => [
                    ['label' => 'Shared Pool Reports', 'route' => 'reports.pool-rides', 'path' => '/reports/pool-rides'],
                    ['label' => 'Service Categories', 'route' => 'services.index', 'path' => '/services'],
                ],
            ],
            [
                'id' => 'rental',
                'label' => 'Rental & Corporate',
                'area' => 'operations',
                'items' => [
                    ['label' => 'Rental & Corp Policies', 'route' => 'services.index', 'path' => '/services'],
                ],
            ],
            [
                'id' => 'fleet-config',
                'label' => 'Fleet & Vehicle Config',
                'area' => 'catalog_pricing',
                'items' => [
                    ['label' => 'Manage Segments', 'route' => 'vehicles.segments', 'path' => '/vehicles/segments'],
                    ['label' => 'Segment Grouping', 'route' => 'vehicles.grouping', 'path' => '/vehicles/grouping'],
                    ['label' => 'Vehicle Types', 'route' => 'vehicles.types', 'path' => '/vehicles/types'],
                    ['label' => 'Outstation Vehicle Types', 'route' => 'vehicles.outstation-types', 'path' => '/vehicles/outstation-types'],
                ],
            ],
            [
                'id' => 'subs-ads',
                'label' => 'Subscriptions & Ads',
                'area' => 'catalog_pricing',
                'items' => [
                    ['label' => 'Vehicle Subscriptions', 'route' => 'vehicles.subscriptions', 'path' => '/vehicles/subscriptions'],
                    ['label' => 'Outstation Subscriptions', 'route' => 'vehicles.outstation-subscriptions', 'path' => '/vehicles/outstation-subscriptions'],
                    ['label' => 'Ads Subscriptions', 'route' => 'vehicles.ads-subscriptions', 'path' => '/vehicles/ads-subscriptions'],
                    ['label' => 'Outstation Ads', 'route' => 'ads.index', 'path' => '/ads'],
                ],
            ],
            [
                'id' => 'parcel',
                'label' => 'Parcel & Logistics',
                'area' => 'operations',
                'items' => [
                    ['label' => 'Shipments & Dispatch', 'route' => 'parcels.index', 'path' => '/parcels'],
                    ['label' => 'Parcel Claims', 'route' => 'claims.index', 'path' => '/claims', 'area' => 'finance'],
                ],
            ],
            [
                'id' => 'drivers-kyc',
                'label' => 'Drivers & KYC',
                'area' => 'drivers_kyc',
                'items' => [
                    ['label' => 'Drivers Directory', 'route' => 'drivers.index', 'path' => '/drivers'],
                    ['label' => 'Daily KYC Queue', 'route' => 'kyc.index', 'path' => '/kyc', 'badge' => 'pendingKyc'],
                    ['label' => 'Outstation KYC Queue', 'route' => 'kyc.outstation', 'path' => '/kyc/outstation'],
                    ['label' => 'Vehicle Inspection', 'route' => 'vehicles.index', 'path' => '/vehicles', 'badge' => 'pendingVehicles'],
                ],
            ],
            [
                'id' => 'customers',
                'label' => 'Customers & Riders',
                'area' => 'riders_read',
                'items' => [
                    ['label' => 'Riders Directory', 'route' => 'riders.index', 'path' => '/riders'],
                ],
            ],
            [
                'id' => 'locations-pricing',
                'label' => 'Locations & Pricing',
                'area' => 'catalog_pricing',
                'items' => [
                    ['label' => 'Countries & Dzongkhags', 'route' => 'locations.hierarchy', 'path' => '/locations/hierarchy'],
                    ['label' => 'Regions & GeoJSON', 'route' => 'regions.index', 'path' => '/regions'],
                    ['label' => 'Pricing & Tariffs', 'route' => 'pricing.index', 'path' => '/pricing'],
                ],
            ],
            [
                'id' => 'promotions-rewards',
                'label' => 'Promotions & Rewards',
                'area' => 'catalog_pricing',
                'items' => [
                    ['label' => 'Promotions & Coupons', 'route' => 'promotions.index', 'path' => '/promotions'],
                    ['label' => 'Rewards & Ride Pass', 'route' => 'rewards.index', 'path' => '/rewards'],
                ],
            ],
            [
                'id' => 'analytics-logs',
                'label' => 'Analytics & Logs',
                'area' => 'analytics_read',
                'items' => [
                    ['label' => 'System Analytics', 'route' => 'analytics.system', 'path' => '/analytics/system'],
                    ['label' => 'Customer Retention', 'route' => 'analytics.retention', 'path' => '/analytics/retention'],
                    ['label' => 'Revenue Analytics', 'route' => 'analytics.revenue', 'path' => '/analytics/revenue'],
                    ['label' => 'Payment Gateway Logs', 'route' => 'analytics.payment-logs', 'path' => '/analytics/payment-logs'],
                    ['label' => 'System Logs (17)', 'route' => 'analytics.system-logs', 'path' => '/analytics/system-logs'],
                ],
            ],
            [
                'id' => 'finance-payouts',
                'label' => 'Finance & Payouts',
                'area' => 'finance',
                'items' => [
                    ['label' => 'Payments & Refunds', 'route' => 'payments.index', 'path' => '/payments'],
                    ['label' => 'Wallets & Ledger', 'route' => 'wallets.index', 'path' => '/wallets'],
                    ['label' => 'Driver Earnings', 'route' => 'driver-earnings.index', 'path' => '/driver-earnings'],
                    ['label' => 'Driver Payouts', 'route' => 'payouts.index', 'path' => '/payouts', 'badge' => 'pendingPayouts'],
                    ['label' => 'Finance CSV Exports', 'route' => 'reports.index', 'path' => '/reports'],
                ],
            ],
            [
                'id' => 'support-safety',
                'label' => 'Support & Safety',
                'area' => 'safety',
                'items' => [
                    ['label' => 'Support & Cancel Reasons', 'route' => 'support.reasons', 'path' => '/support/reasons', 'area' => 'support'],
                    ['label' => 'Support Tickets', 'route' => 'support.index', 'path' => '/support', 'area' => 'support'],
                    ['label' => 'Required Actions', 'route' => 'required-actions.index', 'path' => '/required-actions'],
                    ['label' => 'Push Notifications', 'route' => 'notifications.index', 'path' => '/notifications', 'area' => 'support'],
                    ['label' => 'Safety & SOS Alerts', 'route' => 'safety.index', 'path' => '/safety'],
                ],
            ],
            [
                'id' => 'content-comms',
                'label' => 'Content & Comms',
                'area' => 'catalog_pricing',
                'items' => [
                    ['label' => 'Manage Site Content', 'route' => 'content.index', 'path' => '/content'],
                    ['label' => 'Email Templates', 'route' => 'admin.email-templates', 'path' => '/admin/email-templates'],
                ],
            ],
            [
                'id' => 'system-admin',
                'label' => 'System Administration',
                'area' => 'governance',
                'items' => [
                    ['label' => 'Admin Users', 'route' => 'admin-users.index', 'path' => '/admin-users', 'area' => 'super_admin'],
                    ['label' => 'Roles & Permissions', 'route' => 'roles.index', 'path' => '/roles', 'area' => 'super_admin'],
                    ['label' => 'Audit Logs', 'route' => 'audit-logs.index', 'path' => '/audit-logs'],
                    ['label' => 'System Information', 'route' => 'admin.system-info', 'path' => '/admin/system-info', 'area' => 'super_admin'],
                    ['label' => 'Cache Management', 'route' => 'admin.cache', 'path' => '/admin/cache', 'area' => 'super_admin'],
                    ['label' => 'Dev Ride Generator', 'route' => 'admin.ride-generator', 'path' => '/admin/ride-generator', 'area' => 'super_admin'],
                    ['label' => 'Settings & Security', 'route' => 'settings.index', 'path' => '/settings'],
                ],
            ],
        ];
    }
}
