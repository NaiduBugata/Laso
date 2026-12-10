<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogAndPricingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FinanceAndAnalyticsController;
use App\Http\Controllers\FleetController;
use App\Http\Controllers\GovernanceAndSystemController;
use App\Http\Controllers\PeopleAndKycController;
use App\Http\Controllers\ProxyController;
use App\Http\Controllers\RealtimeController;
use App\Http\Controllers\RideOperationsController;
use Illuminate\Support\Facades\Route;

// Public Authentication Routes
Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:20,1')->name('login.submit');
Route::post('/auth/recovery/request', [AuthController::class, 'requestRecovery'])->middleware('throttle:10,1')->name('recovery.request');
Route::post('/auth/recovery/confirm', [AuthController::class, 'confirmRecovery'])->middleware('throttle:10,1')->name('recovery.confirm');

// Authenticated Admin Portal Routes
Route::middleware(['laso.auth'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
    Route::post('/logout-all', [AuthController::class, 'logoutAll'])->name('logout-all');

    Route::post('/preferences/theme', [GovernanceAndSystemController::class, 'updatePreferenceTheme'])->name('preferences.theme');
    Route::post('/realtime/socket-auth', [RealtimeController::class, 'socketAuth'])->name('realtime.socket-auth');
    Route::get('/realtime/poll', [RealtimeController::class, 'poll'])->name('realtime.poll');
    Route::get('/proxy/storage', [ProxyController::class, 'storage'])->name('proxy.storage');

    // Dashboard
    Route::get('/', [DashboardController::class, 'index'])
        ->middleware('laso.role:dashboard')
        ->name('dashboard');

    // Operations, Rides, Outstation, Pool & Service Categories
    Route::middleware(['laso.role:operations'])->group(function () {
        Route::get('/live-rides', [RideOperationsController::class, 'liveRides'])->name('live-rides');
        Route::get('/rides', [RideOperationsController::class, 'rides'])->name('rides.index');
        Route::get('/reports/daily-rides', [RideOperationsController::class, 'dailyRideReports'])->name('reports.daily-rides');
        Route::get('/reports/daily-rides/export', [RideOperationsController::class, 'exportDailyRidesCsv'])->name('reports.daily-rides.export');
        Route::get('/outstation/requests', [RideOperationsController::class, 'outstationRequests'])->name('outstation.requests');
        Route::get('/reports/pool-rides', [RideOperationsController::class, 'poolRideReports'])->name('reports.pool-rides');
        Route::get('/services', [RideOperationsController::class, 'services'])->name('services.index');
        Route::get('/parcels', [PeopleAndKycController::class, 'parcels'])->name('parcels.index');
    });

    Route::middleware(['laso.role:operations_write'])->group(function () {
        Route::post('/rides/{rideId}/reassign', [RideOperationsController::class, 'reassignRide'])->name('rides.reassign');
        Route::post('/rides/{rideId}/cancel', [RideOperationsController::class, 'cancelRide'])->name('rides.cancel');
        Route::post('/outstation/requests', [RideOperationsController::class, 'createOutstationRequest'])->name('outstation.create');
        Route::post('/outstation/requests/{requestId}/bids/{bidId}/accept', [RideOperationsController::class, 'acceptOutstationBid'])->name('outstation.accept-bid');
        Route::post('/parcels/{parcelId}/assign-driver', [PeopleAndKycController::class, 'assignParcelDriver'])->name('parcels.assign-driver');
    });

    // Fleet, Vehicle Segments, Models, Subscriptions & Ads
    Route::middleware(['laso.role:catalog_pricing'])->group(function () {
        Route::get('/vehicles/segments', [FleetController::class, 'segments'])->name('vehicles.segments');
        Route::get('/vehicles/grouping', [FleetController::class, 'grouping'])->name('vehicles.grouping');
        Route::get('/vehicles/types', [FleetController::class, 'vehicleTypes'])->name('vehicles.types');
        Route::get('/vehicles/outstation-types', [FleetController::class, 'outstationVehicleTypes'])->name('vehicles.outstation-types');
        Route::get('/vehicles/subscriptions', [FleetController::class, 'subscriptions'])->name('vehicles.subscriptions');
        Route::get('/vehicles/outstation-subscriptions', [FleetController::class, 'outstationSubscriptions'])->name('vehicles.outstation-subscriptions');
        Route::get('/vehicles/ads-subscriptions', [FleetController::class, 'adsSubscriptions'])->name('vehicles.ads-subscriptions');
        Route::get('/ads', [FleetController::class, 'ads'])->name('ads.index');
        Route::get('/locations/hierarchy', [CatalogAndPricingController::class, 'locationsHierarchy'])->name('locations.hierarchy');
        Route::get('/regions', [CatalogAndPricingController::class, 'regions'])->name('regions.index');
        Route::get('/pricing', [CatalogAndPricingController::class, 'pricing'])->name('pricing.index');
        Route::get('/promotions', [CatalogAndPricingController::class, 'promotions'])->name('promotions.index');
        Route::get('/rewards', [CatalogAndPricingController::class, 'rewards'])->name('rewards.index');
        Route::get('/content', [GovernanceAndSystemController::class, 'content'])->name('content.index');
        Route::get('/admin/email-templates', [GovernanceAndSystemController::class, 'emailTemplates'])->name('admin.email-templates');
    });

    Route::middleware(['laso.role:catalog_pricing_write'])->group(function () {
        Route::post('/services/service/{slug}/toggle', [RideOperationsController::class, 'toggleServiceCategory'])->name('services.toggle-service');
        Route::post('/services/vehicle/{slug}/toggle', [RideOperationsController::class, 'toggleVehicleCategory'])->name('services.toggle-vehicle');
        Route::post('/vehicles/segments', [FleetController::class, 'upsertSegment'])->name('vehicles.segments.upsert');
        Route::post('/vehicles/segments/reorder', [FleetController::class, 'reorderSegments'])->name('vehicles.segments.reorder');
        Route::post('/vehicles/grouping', [FleetController::class, 'upsertGroup'])->name('vehicles.grouping.upsert');
        Route::post('/vehicles/models', [FleetController::class, 'createVehicleModel'])->name('vehicles.models.create');
        Route::post('/vehicles/models/{id}/status', [FleetController::class, 'updateVehicleModelStatus'])->name('vehicles.models.status');
        Route::post('/vehicles/subscriptions', [FleetController::class, 'upsertSubPlan'])->name('vehicles.subscriptions.upsert');
        Route::post('/ads', [FleetController::class, 'createAd'])->name('ads.create');
        Route::post('/ads/{adId}/review', [FleetController::class, 'reviewAd'])->name('ads.review');
        Route::post('/locations/subdivisions', [CatalogAndPricingController::class, 'upsertSubdivision'])->name('locations.subdivisions.upsert');
        Route::post('/regions/countries/{iso2}', [CatalogAndPricingController::class, 'upsertCountry'])->name('regions.country.upsert');
        Route::post('/regions/{regionSlug}', [CatalogAndPricingController::class, 'upsertRegion'])->name('regions.upsert');
        Route::post('/pricing', [CatalogAndPricingController::class, 'publishPricing'])->name('pricing.publish');
        Route::post('/pricing/{ruleId}/toggle', [CatalogAndPricingController::class, 'togglePricing'])->name('pricing.toggle');
        Route::post('/promotions', [CatalogAndPricingController::class, 'createPromo'])->name('promotions.create');
        Route::post('/promotions/{promoId}/toggle', [CatalogAndPricingController::class, 'togglePromo'])->name('promotions.toggle');
        Route::post('/rewards/pass-plans', [CatalogAndPricingController::class, 'upsertRidePassPlan'])->name('rewards.pass-plans.upsert');
        Route::post('/content', [GovernanceAndSystemController::class, 'upsertContent'])->name('content.upsert');
        Route::post('/admin/email-templates', [GovernanceAndSystemController::class, 'upsertEmailTemplate'])->name('admin.email-templates.upsert');
    });

    // Riders, Drivers, KYC & Vehicles
    Route::middleware(['laso.role:riders_read'])->group(function () {
        Route::get('/riders', [PeopleAndKycController::class, 'riders'])->name('riders.index');
    });
    Route::middleware(['laso.role:riders_write'])->group(function () {
        Route::post('/riders/{userId}/status', [PeopleAndKycController::class, 'updateRiderStatus'])->name('riders.status');
    });

    Route::middleware(['laso.role:drivers_kyc'])->group(function () {
        Route::get('/drivers', [PeopleAndKycController::class, 'drivers'])->name('drivers.index');
        Route::get('/kyc', [PeopleAndKycController::class, 'dailyKyc'])->name('kyc.index');
        Route::get('/kyc/outstation', [PeopleAndKycController::class, 'outstationKyc'])->name('kyc.outstation');
        Route::get('/vehicles', [PeopleAndKycController::class, 'vehicles'])->name('vehicles.index');
    });

    Route::middleware(['laso.role:drivers_kyc_write'])->group(function () {
        Route::post('/drivers/{driverId}/kyc-review', [PeopleAndKycController::class, 'reviewKyc'])->name('drivers.kyc-review');
        Route::post('/drivers/{driverId}/documents/{docId}/review', [PeopleAndKycController::class, 'reviewDoc'])->name('drivers.doc-review');
        Route::post('/drivers/{driverId}/suspend', [PeopleAndKycController::class, 'suspendDriver'])->name('drivers.suspend');
        Route::post('/vehicles/{vehicleId}/review', [PeopleAndKycController::class, 'reviewVehicle'])->name('vehicles.review');
        Route::post('/vehicles/bulk-review', [PeopleAndKycController::class, 'bulkReviewVehicles'])->name('vehicles.bulk-review');
    });

    // Analytics & Logs
    Route::middleware(['laso.role:analytics_read'])->group(function () {
        Route::get('/analytics/system', [FinanceAndAnalyticsController::class, 'systemAnalytics'])->name('analytics.system');
        Route::get('/analytics/retention', [FinanceAndAnalyticsController::class, 'retentionAnalytics'])->name('analytics.retention');
        Route::get('/analytics/revenue', [FinanceAndAnalyticsController::class, 'revenueAnalytics'])->name('analytics.revenue');
        Route::get('/analytics/payment-logs', [FinanceAndAnalyticsController::class, 'paymentLogs'])->name('analytics.payment-logs');
        Route::get('/analytics/system-logs', [FinanceAndAnalyticsController::class, 'systemLogs'])->name('analytics.system-logs');
    });

    // Finance, Claims, Wallets, Payouts & Reports
    Route::middleware(['laso.role:finance'])->group(function () {
        Route::get('/claims', [PeopleAndKycController::class, 'claims'])->name('claims.index');
        Route::post('/claims/{claimId}/resolve', [PeopleAndKycController::class, 'resolveClaim'])->name('claims.resolve');
        Route::get('/payments', [FinanceAndAnalyticsController::class, 'payments'])->name('payments.index');
        Route::post('/payments/refund', [FinanceAndAnalyticsController::class, 'createRefund'])->name('payments.refund');
        Route::get('/wallets', [FinanceAndAnalyticsController::class, 'wallets'])->name('wallets.index');
        Route::post('/wallets/adjust', [FinanceAndAnalyticsController::class, 'adjustWallet'])->name('wallets.adjust');
        Route::get('/driver-earnings', [FinanceAndAnalyticsController::class, 'driverEarnings'])->name('driver-earnings.index');
        Route::get('/payouts', [FinanceAndAnalyticsController::class, 'payouts'])->name('payouts.index');
        Route::post('/payouts/batch', [FinanceAndAnalyticsController::class, 'batchPayouts'])->name('payouts.batch');
        Route::post('/payouts/{payoutId}/approve', [FinanceAndAnalyticsController::class, 'approvePayout'])->name('payouts.approve');
        Route::post('/payouts/{payoutId}/reject', [FinanceAndAnalyticsController::class, 'rejectPayout'])->name('payouts.reject');
        Route::get('/reports', [FinanceAndAnalyticsController::class, 'reports'])->name('reports.index');
        Route::get('/reports/export/{dataset}', [FinanceAndAnalyticsController::class, 'exportDatasetCsv'])->name('reports.export');
    });

    // Support & Safety
    Route::middleware(['laso.role:support'])->group(function () {
        Route::get('/support/reasons', [GovernanceAndSystemController::class, 'supportReasons'])->name('support.reasons');
        Route::post('/support/reasons', [GovernanceAndSystemController::class, 'upsertSupportReason'])->name('support.reasons.upsert');
        Route::get('/support', [GovernanceAndSystemController::class, 'supportTickets'])->name('support.index');
        Route::post('/support/{ticketId}/reply', [GovernanceAndSystemController::class, 'replyTicket'])->name('support.reply');
        Route::post('/support/{ticketId}/status', [GovernanceAndSystemController::class, 'updateTicket'])->name('support.update');
        Route::get('/notifications', [GovernanceAndSystemController::class, 'notifications'])->name('notifications.index');
        Route::post('/notifications', [GovernanceAndSystemController::class, 'sendNotification'])->name('notifications.send');
    });

    Route::middleware(['laso.role:safety'])->group(function () {
        Route::get('/required-actions', [GovernanceAndSystemController::class, 'requiredActions'])->name('required-actions.index');
        Route::post('/required-actions', [GovernanceAndSystemController::class, 'upsertRequiredAction'])->name('required-actions.upsert');
        Route::get('/safety', [GovernanceAndSystemController::class, 'safety'])->name('safety.index');
        Route::post('/safety/{incidentId}/acknowledge', [GovernanceAndSystemController::class, 'acknowledgeSos'])->name('safety.ack');
        Route::post('/safety/{incidentId}/resolve', [GovernanceAndSystemController::class, 'resolveSos'])->name('safety.resolve');
    });

    // Governance & Settings
    Route::middleware(['laso.role:governance'])->group(function () {
        Route::get('/audit-logs', [GovernanceAndSystemController::class, 'auditLogs'])->name('audit-logs.index');
        Route::get('/settings', [GovernanceAndSystemController::class, 'settings'])->name('settings.index');
        Route::post('/settings/change-password', [GovernanceAndSystemController::class, 'changePassword'])->name('settings.change-password');
        Route::post('/settings/mfa/setup', [GovernanceAndSystemController::class, 'setupMfa'])->name('settings.mfa.setup');
        Route::post('/settings/mfa/verify', [GovernanceAndSystemController::class, 'verifyMfa'])->name('settings.mfa.verify');
    });

    // Super Admin System Administration
    Route::middleware(['laso.role:super_admin'])->group(function () {
        Route::get('/admin-users', [GovernanceAndSystemController::class, 'adminUsers'])->name('admin-users.index');
        Route::post('/admin-users', [GovernanceAndSystemController::class, 'createAdminUser'])->name('admin-users.create');
        Route::post('/admin-users/{adminId}', [GovernanceAndSystemController::class, 'updateAdminUser'])->name('admin-users.update');
        Route::get('/roles', [GovernanceAndSystemController::class, 'roles'])->name('roles.index');
        Route::get('/admin/system-info', [GovernanceAndSystemController::class, 'systemInfo'])->name('admin.system-info');
        Route::get('/admin/cache', [GovernanceAndSystemController::class, 'cache'])->name('admin.cache');
        Route::post('/admin/cache/{namespace}/invalidate', [GovernanceAndSystemController::class, 'invalidateCache'])->name('admin.cache.invalidate');
        Route::get('/admin/ride-generator', [GovernanceAndSystemController::class, 'rideGenerator'])->name('admin.ride-generator');
        Route::post('/admin/ride-generator/generate', [GovernanceAndSystemController::class, 'generateTestRides'])->name('admin.ride-generator.generate');
        Route::post('/admin/ride-generator/{runId}/cleanup', [GovernanceAndSystemController::class, 'cleanupTestRides'])->name('admin.ride-generator.cleanup');
    });
});
