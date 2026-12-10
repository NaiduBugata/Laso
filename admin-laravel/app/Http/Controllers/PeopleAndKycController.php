<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use App\Services\Auth\AdminAuthService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PeopleAndKycController extends Controller
{
    public function __construct(
        private readonly LasoApiClient $api,
        private readonly AdminAuthService $auth,
    ) {
    }

    public function riders(Request $request): View
    {
        $search = (string) $request->query('search', '');
        $statusFilter = (string) $request->query('status', '');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $detail = null;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/riders', [
                'search' => $search ?: null,
                'status' => $statusFilter ?: null,
                'page' => $page,
                'limit' => 20,
            ]);
            $items = $res['items'] ?? [];
            $total = (int) ($res['total'] ?? count($items));

            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/riders/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('riders.index', [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'search' => $search,
            'statusFilter' => $statusFilter,
            'detail' => $detail,
            'pageError' => $pageError,
        ]);
    }

    public function updateRiderStatus(Request $request, string $userId): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,suspended,deleted'],
        ]);

        try {
            $this->api->patch("/admin/riders/{$userId}/status", [
                'status' => $validated['status'],
            ]);

            return back()->with('success', "Updated rider status to {$validated['status']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function drivers(Request $request): View
    {
        return $this->renderDrivers($request, false, 'daily');
    }

    public function dailyKyc(Request $request): View
    {
        return $this->renderDrivers($request, true, 'daily');
    }

    public function outstationKyc(Request $request): View
    {
        return $this->renderDrivers($request, true, 'outstation');
    }

    private function renderDrivers(Request $request, bool $initialKycOnly, string $kycScope): View
    {
        $defaultKyc = $initialKycOnly ? 'pending' : '';
        $kycStatus = $request->has('kycStatus') ? (string) $request->query('kycStatus', '') : $defaultKyc;
        $onlineStatus = (string) $request->query('onlineStatus', '');
        $search = (string) $request->query('search', '');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $detail = null;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/drivers', [
                'kycStatus' => ($kycScope === 'daily' && $kycStatus !== '') ? $kycStatus : null,
                'outstationKycStatus' => ($kycScope === 'outstation' && $kycStatus !== '') ? $kycStatus : null,
                'onlineStatus' => $onlineStatus ?: null,
                'search' => $search ?: null,
                'page' => $page,
                'limit' => 20,
            ]);
            $items = $res['items'] ?? [];
            $total = (int) ($res['total'] ?? count($items));

            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/drivers/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('drivers.index', [
            'initialKycOnly' => $initialKycOnly,
            'kycScope' => $kycScope,
            'kycStatus' => $kycStatus,
            'onlineStatus' => $onlineStatus,
            'search' => $search,
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'detail' => $detail,
            'pageError' => $pageError,
        ]);
    }

    public function reviewKyc(Request $request, string $driverId): RedirectResponse
    {
        $validated = $request->validate([
            'scope' => ['required', 'in:daily,outstation,all'],
            'decision' => ['required', 'in:approved,rejected,resubmission_required,in_review'],
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        if (in_array($validated['decision'], ['rejected', 'resubmission_required'], true) && empty(trim((string) ($validated['reason'] ?? '')))) {
            return back()->with('error', 'Enter a rejection or resubmission reason first.');
        }

        try {
            $this->api->post("/admin/drivers/{$driverId}/scoped-kyc-review", [
                'scope' => $validated['scope'],
                'decision' => $validated['decision'],
                'notes' => trim((string) ($validated['reason'] ?? '')) ?: null,
            ]);
            $this->auth->clearSidebarCache();

            return back()->with('success', "Driver {$validated['scope']} KYC updated to {$validated['decision']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function reviewDoc(Request $request, string $driverId, string $docId): RedirectResponse
    {
        $validated = $request->validate([
            'decision' => ['required', 'in:approved,rejected,resubmission_required'],
            'rejectionReason' => ['nullable', 'string', 'max:300'],
        ]);

        try {
            $this->api->post("/admin/drivers/{$driverId}/documents/{$docId}/review", [
                'decision' => $validated['decision'],
                'rejectionReason' => trim((string) ($validated['rejectionReason'] ?? '')) ?: 'Reviewed by KYC officer',
            ]);

            return back()->with('success', "Document updated: {$validated['decision']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function suspendDriver(Request $request, string $driverId): RedirectResponse
    {
        $suspend = $request->boolean('suspend');
        $reason = (string) $request->input('reason', 'Admin moderation action');

        try {
            $this->api->patch("/admin/drivers/{$driverId}/status", [
                'suspend' => $suspend,
                'reason' => $reason ?: 'Admin moderation action',
            ]);
            $this->auth->clearSidebarCache();

            return back()->with('success', $suspend ? 'Driver suspended.' : 'Driver reactivated.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function vehicles(Request $request): View
    {
        $status = (string) $request->query('status', '');
        $categorySlug = (string) $request->query('categorySlug', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/vehicles', [
                'status' => $status ?: null,
                'categorySlug' => $categorySlug ?: null,
                'page' => $page,
                'limit' => 50,
            ]);
            $items = $res['items'] ?? [];
            $total = (int) ($res['total'] ?? count($items));
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('drivers.vehicles', [
            'status' => $status,
            'categorySlug' => $categorySlug,
            'page' => $page,
            'items' => $items,
            'total' => $total,
            'pageError' => $pageError,
        ]);
    }

    public function reviewVehicle(Request $request, string $vehicleId): RedirectResponse
    {
        $validated = $request->validate([
            'decision' => ['required', 'in:approved,rejected'],
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        try {
            $this->api->post("/admin/vehicles/{$vehicleId}/review", [
                'decision' => $validated['decision'],
                'rejectionReason' => $validated['decision'] === 'rejected'
                    ? (trim((string) ($validated['reason'] ?? '')) ?: 'Failed safety inspection')
                    : null,
            ]);
            $this->auth->clearSidebarCache();

            return back()->with('success', "Vehicle {$validated['decision']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function bulkReviewVehicles(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'vehicleIds' => ['required', 'array', 'min:1'],
            'vehicleIds.*' => ['string'],
            'decision' => ['required', 'in:approved,rejected'],
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        try {
            $res = $this->api->post('/admin/vehicles/bulk-review', [
                'vehicleIds' => $validated['vehicleIds'],
                'decision' => $validated['decision'],
                'reason' => $validated['decision'] === 'rejected'
                    ? ($validated['reason'] ?: 'Bulk compliance rejection')
                    : null,
            ]);
            $this->auth->clearSidebarCache();

            $ok = count($res['succeeded'] ?? []);
            $fail = count($res['failed'] ?? []);

            return back()->with('success', "Bulk {$validated['decision']}: {$ok} succeeded, {$fail} rejected by compliance guard.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function parcels(Request $request): View
    {
        $status = (string) $request->query('status', '');
        $scope = (string) $request->query('scope', '');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $drivers = [];
        $detail = null;
        $pageError = null;

        try {
            $pRes = $this->api->get('/admin/parcels', [
                'status' => $status ?: null,
                'scope' => $scope ?: null,
                'page' => $page,
                'limit' => 50,
            ]);
            $items = $pRes['items'] ?? [];
            $total = (int) ($pRes['total'] ?? count($items));

            $dRes = $this->api->get('/admin/drivers', ['kycStatus' => 'approved', 'limit' => 50]);
            $drivers = $dRes['items'] ?? [];

            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/parcels/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('parcels.index', [
            'status' => $status,
            'scope' => $scope,
            'page' => $page,
            'items' => $items,
            'total' => $total,
            'drivers' => $drivers,
            'detail' => $detail,
            'pageError' => $pageError,
        ]);
    }

    public function assignParcelDriver(Request $request, string $parcelId): RedirectResponse
    {
        $validated = $request->validate([
            'driverId' => ['required', 'string'],
        ]);

        try {
            $this->api->post("/admin/parcels/{$parcelId}/assign-driver", [
                'driverId' => $validated['driverId'],
            ]);

            return back()->with('success', 'Driver assigned to parcel after capacity verification.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function claims(): View
    {
        $items = [];
        $pageError = null;

        try {
            $items = $this->api->get('/admin/parcels/claims');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('parcels.claims', [
            'items' => is_array($items) ? $items : [],
            'pageError' => $pageError,
        ]);
    }

    public function resolveClaim(Request $request, string $claimId): RedirectResponse
    {
        $validated = $request->validate([
            'approvedAmountMinor' => ['required', 'integer', 'min:0'],
            'notes' => ['required', 'string', 'max:400'],
        ]);

        try {
            $this->api->post("/admin/parcels/claims/{$claimId}/resolve", [
                'approvedAmountMinor' => (int) $validated['approvedAmountMinor'],
                'notes' => trim($validated['notes']),
            ]);

            return back()->with('success', 'Parcel claim resolved.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
