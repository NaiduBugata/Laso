<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PortalScreensAndCsvExportTest extends TestCase
{
    private function actAsSuperAdmin(): void
    {
        $this->withSession([
            'laso_access_token' => 'valid-jwt-token',
            'laso_refresh_token' => 'valid-refresh-token',
            'laso_token_expires_at' => time() + 900,
            'laso_admin' => [
                'id' => 'sup1',
                'fullName' => 'Naidu Bugata',
                'email' => 'super@laso.test',
                'role' => 'super_admin',
                'mfaEnabled' => true,
            ],
        ]);
    }

    public function test_all_core_admin_pages_render_with_backend_payloads(): void
    {
        $this->actAsSuperAdmin();

        Http::fake([
            '*/admin/dashboard/overview*' => Http::response(['success' => true, 'data' => [
                'rides' => ['total' => 5, 'completed' => 4],
                'riders' => ['total' => 3],
                'drivers' => ['total' => 2, 'pendingKyc' => 1, 'pendingVehicles' => 1],
                'logistics' => ['total' => 1],
                'operations' => ['pendingTickets' => 0, 'activeSos' => 0],
                'financialsByCurrency' => [['currencyCode' => 'BTN', 'grossBookingMinor' => 15000, 'platformCommissionMinor' => 2250]],
                'dailyTrends' => [['date' => '2026-12-10', 'completed' => 4, 'cancelled' => 0]],
            ]], 200),
            '*/admin/regions' => Http::response(['success' => true, 'data' => [['slug' => 'thimphu', 'name' => 'Thimphu', 'countryCode' => 'BT', 'currencyCode' => 'BTN', 'boundary' => ['coordinates' => [[[89.6, 27.4], [89.7, 27.5]]]]]]], 200),
            '*/admin/countries' => Http::response(['success' => true, 'data' => [['iso2' => 'BT', 'name' => 'Bhutan', 'callingCode' => '+975', 'currencyCode' => 'BTN', 'isServiceActive' => true]]], 200),
            '*/admin/drivers*' => Http::response(['success' => true, 'data' => ['items' => [['_id' => 'd1', 'fullName' => 'Karma Dorji', 'kycStatus' => 'pending', 'onlineStatus' => 'offline']], 'total' => 1]], 200),
            '*/admin/riders*' => Http::response(['success' => true, 'data' => ['items' => [['_id' => 'u1', 'fullName' => 'Sonam', 'status' => 'active']], 'total' => 1]], 200),
            '*/admin/vehicles*' => Http::response(['success' => true, 'data' => ['items' => [], 'total' => 0]], 200),
            '*/admin/vehicle-categories*' => Http::response(['success' => true, 'data' => [['slug' => 'laso-mini', 'displayName' => 'Mini', 'isActive' => true]]], 200),
            '*/admin/service-categories*' => Http::response(['success' => true, 'data' => [['slug' => 'daily', 'displayName' => 'Daily', 'isActive' => true]]], 200),
            '*/admin/vehicle-groups*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/vehicle-models*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/subscriptions/plans*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/ads*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/rides*' => Http::response(['success' => true, 'data' => ['items' => [], 'total' => 0]], 200),
            '*/admin/outstation/requests*' => Http::response(['success' => true, 'data' => ['summary' => [], 'items' => []]], 200),
            '*/admin/parcels/claims' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/parcels*' => Http::response(['success' => true, 'data' => ['items' => [], 'total' => 0]], 200),
            '*/admin/payments/logs*' => Http::response(['success' => true, 'data' => ['items' => []]], 200),
            '*/admin/payments*' => Http::response(['success' => true, 'data' => ['items' => []]], 200),
            '*/admin/refunds' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/wallets*' => Http::response(['success' => true, 'data' => ['items' => []]], 200),
            '*/admin/ledger/transactions*' => Http::response(['success' => true, 'data' => ['items' => []]], 200),
            '*/admin/payouts*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/locations/subdivisions*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/pricing-rules*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/promotions*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/rewards/overview*' => Http::response(['success' => true, 'data' => ['plans' => [], 'activePasses' => [], 'referrals' => [], 'rewardTransactions' => []]], 200),
            '*/admin/analytics/system*' => Http::response(['success' => true, 'data' => ['rideMetrics' => [], 'completedBySegment' => [], 'cancellations' => []]], 200),
            '*/admin/analytics/retention*' => Http::response(['success' => true, 'data' => ['summary' => [], 'hourlyDemand' => [], 'topRegions' => []]], 200),
            '*/admin/analytics/revenue*' => Http::response(['success' => true, 'data' => ['byCurrency' => [], 'dailySeries' => []]], 200),
            '*/admin/system/logs/summary*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/system/logs*' => Http::response(['success' => true, 'data' => ['items' => []]], 200),
            '*/admin/system/info*' => Http::response(['success' => true, 'data' => ['runtime' => [], 'memory' => [], 'cpu' => [], 'storage' => [], 'services' => []]], 200),
            '*/admin/system/cache*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/dev/ride-generator/runs*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/support/reasons*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/support/tickets*' => Http::response(['success' => true, 'data' => ['items' => [], 'total' => 0]], 200),
            '*/admin/required-actions*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/notifications*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/sos*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/site-content*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/email-templates*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/admin-users*' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/reports/daily-rides/export*' => Http::response("Ride,Rider\nLASO-1,=HYPERLINK(\"http://bad\")\n", 200),
            '*/admin/reports/daily-rides*' => Http::response(['success' => true, 'data' => ['summary' => [], 'items' => [], 'total' => 0, 'page' => 1, 'limit' => 15]], 200),
            '*/admin/reports/pool-rides*' => Http::response(['success' => true, 'data' => ['sharedTripTotals' => [], 'passengerBookingTotals' => [], 'items' => []]], 200),
            '*/admin/reports/export*' => Http::response("ID,Formula\n1,+1+1\n", 200),
            '*/admin/reports/summary*' => Http::response(['success' => true, 'data' => ['rideByStatus' => [], 'categoryUsage' => []]], 200),
            '*/admin/roles' => Http::response(['success' => true, 'data' => [['role' => 'super_admin', 'permissions' => ['*']]]], 200),
            '*/admin/audit-logs*' => Http::response(['success' => true, 'data' => ['items' => [], 'total' => 0]], 200),
            '*/admin/auth/sessions' => Http::response(['success' => true, 'data' => []], 200),
            '*/admin/app-configs' => Http::response(['success' => true, 'data' => []], 200),
        ]);

        foreach ([
            '/', '/live-rides', '/rides', '/reports/daily-rides', '/outstation/requests', '/reports/pool-rides',
            '/services', '/vehicles/segments', '/vehicles/grouping', '/vehicles/types', '/vehicles/outstation-types',
            '/vehicles/subscriptions', '/vehicles/outstation-subscriptions', '/vehicles/ads-subscriptions', '/ads',
            '/parcels', '/claims', '/drivers', '/kyc', '/kyc/outstation', '/vehicles', '/riders',
            '/locations/hierarchy', '/regions', '/pricing', '/promotions', '/rewards',
            '/analytics/system', '/analytics/retention', '/analytics/revenue', '/analytics/payment-logs', '/analytics/system-logs',
            '/payments', '/wallets', '/driver-earnings', '/payouts', '/reports',
            '/support/reasons', '/support', '/required-actions', '/notifications', '/safety',
            '/content', '/admin/email-templates', '/admin-users', '/roles', '/audit-logs',
            '/admin/system-info', '/admin/cache', '/admin/ride-generator', '/settings',
        ] as $route) {
            $this->get($route)->assertStatus(200);
        }

        $csv = $this->get('/reports/daily-rides/export');
        $csv->assertStatus(200);
        $this->assertStringContainsString("'=HYPERLINK", $csv->getContent());

        $csv2 = $this->get('/reports/export/rides');
        $csv2->assertStatus(200);
        $this->assertStringContainsString("'+1+1", $csv2->getContent());
    }
}
