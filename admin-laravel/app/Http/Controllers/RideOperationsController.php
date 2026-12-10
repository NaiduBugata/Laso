<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use App\Support\Format;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

class RideOperationsController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function liveRides(Request $request): View
    {
        return $this->renderRides($request, true);
    }

    public function rides(Request $request): View
    {
        return $this->renderRides($request, false);
    }

    private function renderRides(Request $request, bool $liveOnly): View
    {
        $statusCode = (string) $request->query('statusCode', '');
        $regionSlug = (string) $request->query('regionSlug', '');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $onlineDrivers = [];
        $detail = null;
        $pageError = null;

        try {
            $ridesRes = $this->api->get('/admin/rides', [
                'statusCode' => $statusCode ?: null,
                'regionSlug' => $regionSlug ?: null,
                'page' => $page,
                'limit' => $liveOnly ? 80 : 30,
            ]);
            $rawItems = $ridesRes['items'] ?? [];
            $total = (int) ($ridesRes['total'] ?? count($rawItems));
            $items = $liveOnly
                ? array_values(array_filter($rawItems, fn ($r) => in_array((int) ($r['statusCode'] ?? 0), [12, 13, 14, 15, 16, 17], true)))
                : $rawItems;

            $drvRes = $this->api->get('/admin/drivers', ['onlineStatus' => 'online', 'limit' => 50]);
            $onlineDrivers = $drvRes['items'] ?? [];

            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/rides/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('rides.index', [
            'liveOnly' => $liveOnly,
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $liveOnly ? 80 : 30,
            'statusCode' => $statusCode,
            'regionSlug' => $regionSlug,
            'onlineDrivers' => $onlineDrivers,
            'detail' => $detail,
            'pageError' => $pageError,
        ]);
    }

    public function reassignRide(Request $request, string $rideId): RedirectResponse
    {
        $validated = $request->validate([
            'driverId' => ['required', 'string'],
            'reason' => ['nullable', 'string', 'max:250'],
        ]);

        try {
            $this->api->post("/admin/rides/{$rideId}/reassign", [
                'driverId' => $validated['driverId'],
                'reason' => $validated['reason'] ?: 'Operations dispatcher reassignment',
            ]);

            return back()->with('success', 'Ride reassigned cleanly to selected driver.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function cancelRide(Request $request, string $rideId): RedirectResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:250'],
        ]);

        try {
            $this->api->post("/admin/rides/{$rideId}/reassign-or-cancel", [
                'reason' => $validated['reason'] ?: 'ADMIN_INTERVENTION',
            ]);

            return back()->with('success', 'Ride cancelled and recorded in audit log.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function dailyRideReports(Request $request): View
    {
        $category = (string) $request->query('cat', 'all');
        $rideId = (string) $request->query('rideId', '');
        $riderQuery = (string) $request->query('riderQuery', '');
        $driverQuery = (string) $request->query('driverQuery', '');
        $vehicleCategorySlug = (string) $request->query('vehicleCategorySlug', '');
        $paymentMethod = (string) $request->query('paymentMethod', '');
        $from = (string) $request->query('from', '');
        $to = (string) $request->query('to', '');
        $includeTest = $request->boolean('includeTest');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $report = null;
        $detail = null;
        $pageError = null;

        try {
            $report = $this->api->get('/admin/reports/daily-rides', [
                'reportCategory' => $category !== 'all' ? $category : null,
                'rideId' => $rideId ?: null,
                'riderQuery' => $riderQuery ?: null,
                'driverQuery' => $driverQuery ?: null,
                'vehicleCategorySlug' => $vehicleCategorySlug ?: null,
                'paymentMethod' => $paymentMethod ?: null,
                'from' => $from ?: null,
                'to' => $to ?: null,
                'includeTest' => $includeTest ? 'true' : null,
                'page' => $page,
                'limit' => 15,
            ]);

            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/rides/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('rides.daily-reports', [
            'report' => $report,
            'detail' => $detail,
            'category' => $category,
            'rideId' => $rideId,
            'riderQuery' => $riderQuery,
            'driverQuery' => $driverQuery,
            'vehicleCategorySlug' => $vehicleCategorySlug,
            'paymentMethod' => $paymentMethod,
            'from' => $from,
            'to' => $to,
            'includeTest' => $includeTest,
            'page' => $page,
            'pageError' => $pageError,
        ]);
    }

    public function exportDailyRidesCsv(Request $request): Response
    {
        $category = (string) $request->query('cat', 'all');
        $raw = $this->api->rawText('/admin/reports/daily-rides/export', [
            'reportCategory' => $category !== 'all' ? $category : null,
            'rideId' => $request->query('rideId'),
            'riderQuery' => $request->query('riderQuery'),
            'driverQuery' => $request->query('driverQuery'),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'includeTest' => $request->boolean('includeTest') ? 'true' : null,
        ]);

        $safeCsv = Format::sanitizeCsvContent($raw);
        $safeCat = preg_replace('/[^a-z0-9_-]/i', '', $category) ?: 'all';

        return response($safeCsv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"laso-daily-rides-{$safeCat}.csv\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function outstationRequests(Request $request): View
    {
        $status = (string) $request->query('status', '');
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/outstation/requests', [
                'status' => $status ?: null,
            ]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('rides.outstation', [
            'status' => $status,
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function createOutstationRequest(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'pickupAddress' => ['required', 'string', 'max:250'],
            'destinationAddress' => ['required', 'string', 'max:250'],
            'tripMode' => ['required', 'in:one_way,round_trip'],
            'requestedVehicleSlug' => ['required', 'string', 'max:80'],
            'budgetMinor' => ['required', 'integer', 'min:100'],
        ]);

        try {
            $this->api->post('/admin/outstation/requests', [
                'pickupAddress' => $validated['pickupAddress'],
                'destinationAddress' => $validated['destinationAddress'],
                'tripMode' => $validated['tripMode'],
                'requestedVehicleSlug' => $validated['requestedVehicleSlug'],
                'budgetMinor' => (int) $validated['budgetMinor'],
                'isTestSynthetic' => false,
            ]);

            return back()->with('success', 'Outstation request created.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function acceptOutstationBid(string $requestId, string $bidId): RedirectResponse
    {
        try {
            $this->api->post("/admin/outstation/requests/{$requestId}/bids/{$bidId}/accept");

            return back()->with('success', 'Accepted outstation bid atomically.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function poolRideReports(Request $request): View
    {
        $cat = (string) $request->query('cat', 'all');
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/reports/pool-rides', [
                'reportCategory' => $cat !== 'all' ? $cat : null,
            ]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('rides.pool', [
            'cat' => $cat,
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function services(): View
    {
        $services = [];
        $vehicles = [];
        $pageError = null;

        try {
            $services = $this->api->get('/admin/service-categories');
            $vehicles = $this->api->get('/admin/vehicle-categories');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('services.index', [
            'services' => is_array($services) ? $services : [],
            'vehicles' => is_array($vehicles) ? $vehicles : [],
            'pageError' => $pageError,
        ]);
    }

    public function toggleServiceCategory(Request $request, string $slug): RedirectResponse
    {
        try {
            $this->api->put("/admin/service-categories/{$slug}", [
                'isActive' => $request->boolean('nextActive'),
                'comingSoon' => $request->boolean('comingSoon'),
            ]);

            return back()->with('success', "Service category {$slug} updated.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function toggleVehicleCategory(Request $request, string $slug): RedirectResponse
    {
        try {
            $this->api->put("/admin/vehicle-categories/{$slug}", [
                'isActive' => $request->boolean('nextActive'),
            ]);

            return back()->with('success', "Vehicle category {$slug} updated.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
