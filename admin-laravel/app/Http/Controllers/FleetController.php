<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class FleetController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function segments(): View
    {
        $segments = [];
        $pageError = null;
        try {
            $segments = $this->api->get('/admin/vehicle-categories');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('fleet.segments', [
            'segments' => is_array($segments) ? $segments : [],
            'pageError' => $pageError,
        ]);
    }

    public function upsertSegment(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'slug' => ['required', 'string', 'max:64'],
            'displayName' => ['required', 'string', 'max:120'],
            'groupSlug' => ['nullable', 'string', 'max:64'],
            'passengerCapacity' => ['nullable', 'integer', 'min:0', 'max:60'],
            'maxWeightKg' => ['nullable', 'integer', 'min:0', 'max:50000'],
            'toggleField' => ['nullable', 'in:isActive,subscriptionEnabled'],
            'toggleValue' => ['nullable', 'in:0,1'],
        ]);

        $slug = trim($validated['slug']);

        try {
            if (!empty($validated['toggleField'])) {
                $payload = [$validated['toggleField'] => ($validated['toggleValue'] ?? '0') === '1'];
            } else {
                $payload = [
                    'displayName' => $validated['displayName'],
                    'groupSlug' => $validated['groupSlug'] ?: 'standard',
                    'passengerCapacity' => (int) ($validated['passengerCapacity'] ?? 4),
                    'maxWeightKg' => (int) ($validated['maxWeightKg'] ?? 40),
                    'isActive' => $request->boolean('isActive', true),
                    'subscriptionEnabled' => $request->boolean('subscriptionEnabled'),
                ];
            }

            $this->api->put("/admin/vehicle-categories/{$slug}", $payload);

            return back()->with('success', "Vehicle segment {$slug} saved.");
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function reorderSegments(Request $request): RedirectResponse
    {
        $slugs = $request->input('orderedSlugs', []);
        if (!is_array($slugs) || $slugs === []) {
            return back()->with('error', 'Missing segment order sequence.');
        }

        try {
            $this->api->patch('/admin/vehicle-categories/reorder', [
                'orderedSlugs' => array_values($slugs),
            ]);

            return back()->with('success', 'Segment display order saved to MongoDB.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function grouping(): View
    {
        $groups = [];
        $pageError = null;
        try {
            $groups = $this->api->get('/admin/vehicle-groups');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('fleet.grouping', [
            'groups' => is_array($groups) ? $groups : [],
            'pageError' => $pageError,
        ]);
    }

    public function upsertGroup(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'slug' => ['required', 'string', 'max:64'],
            'displayName' => ['required', 'string', 'max:120'],
            'parentSlug' => ['nullable', 'string', 'max:64'],
            'sortOrder' => ['nullable', 'integer', 'min:0'],
            'childCategorySlugs' => ['nullable', 'string'],
        ]);

        $children = array_values(array_filter(array_map('trim', explode(',', (string) ($validated['childCategorySlugs'] ?? '')))));

        try {
            $this->api->put('/admin/vehicle-groups', [
                'slug' => trim($validated['slug']),
                'displayName' => trim($validated['displayName']),
                'parentSlug' => !empty($validated['parentSlug']) ? trim($validated['parentSlug']) : null,
                'sortOrder' => (int) ($validated['sortOrder'] ?? 10),
                'childCategorySlugs' => $children,
            ]);

            return back()->with('success', 'Segment group saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function vehicleTypes(): View
    {
        return $this->renderVehicleModels(false);
    }

    public function outstationVehicleTypes(): View
    {
        return $this->renderVehicleModels(true);
    }

    private function renderVehicleModels(bool $isOutstation): View
    {
        $models = [];
        $pageError = null;
        try {
            $models = $this->api->get('/admin/vehicle-models', $isOutstation ? ['isOutstation' => 'true'] : []);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('fleet.vehicle-models', [
            'isOutstation' => $isOutstation,
            'models' => is_array($models) ? $models : [],
            'pageError' => $pageError,
        ]);
    }

    public function createVehicleModel(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'manufacturer' => ['required', 'string', 'max:100'],
            'model' => ['required', 'string', 'max:100'],
            'segmentSlug' => ['required', 'string', 'max:64'],
            'wheels' => ['nullable', 'integer', 'min:2', 'max:18'],
            'fuelType' => ['required', 'in:petrol,diesel,electric,hybrid,cng'],
            'passengerCapacity' => ['required', 'integer', 'min:1', 'max:60'],
            'cargoCapacityKg' => ['nullable', 'integer', 'min:0'],
            'isOutstationModel' => ['nullable', 'boolean'],
        ]);

        try {
            $this->api->post('/admin/vehicle-models', [
                'name' => trim($validated['manufacturer'] . ' ' . $validated['model']),
                'manufacturer' => trim($validated['manufacturer']),
                'model' => trim($validated['model']),
                'segmentSlug' => trim($validated['segmentSlug']),
                'wheels' => (int) ($validated['wheels'] ?? 4),
                'fuelType' => $validated['fuelType'],
                'passengerCapacity' => (int) $validated['passengerCapacity'],
                'cargoCapacityKg' => (int) ($validated['cargoCapacityKg'] ?? 50),
                'isOutstationModel' => $request->boolean('isOutstationModel'),
            ]);

            return back()->with('success', 'Vehicle model catalog entry saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function updateVehicleModelStatus(Request $request, string $id): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,inactive,archived'],
        ]);

        try {
            $this->api->patch("/admin/vehicle-models/{$id}/status", [
                'status' => $validated['status'],
            ]);

            return back()->with('success', "Vehicle model marked {$validated['status']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function subscriptions(): View
    {
        return $this->renderSubscriptions('daily_segment', 'Vehicle Subscriptions');
    }

    public function outstationSubscriptions(): View
    {
        return $this->renderSubscriptions('outstation', 'Outstation Subscriptions');
    }

    public function adsSubscriptions(): View
    {
        return $this->renderSubscriptions('ads', 'Ads Subscriptions');
    }

    private function renderSubscriptions(string $category, string $title): View
    {
        $plans = [];
        $pageError = null;
        try {
            $plans = $this->api->get('/admin/subscriptions/plans', ['planCategory' => $category]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('fleet.subscriptions', [
            'category' => $category,
            'title' => $title,
            'plans' => is_array($plans) ? $plans : [],
            'pageError' => $pageError,
        ]);
    }

    public function upsertSubPlan(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'planCategory' => ['required', 'in:daily_segment,outstation,ads'],
            'code' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:120'],
            'subtitle' => ['nullable', 'string', 'max:200'],
            'durationDays' => ['required', 'integer', 'min:1'],
            'baseAmountMinor' => ['required', 'integer', 'min:0'],
            'taxMinor' => ['nullable', 'integer', 'min:0'],
            'currencyCode' => ['required', 'string', 'max:6'],
            'placement' => ['nullable', 'string', 'max:50'],
            'isActive' => ['nullable'],
            'appVisible' => ['nullable'],
        ]);

        try {
            $this->api->put('/admin/subscriptions/plans', [
                'planCategory' => $validated['planCategory'],
                'code' => trim($validated['code']),
                'name' => trim($validated['name']),
                'subtitle' => $validated['subtitle'] ?? '',
                'durationDays' => (int) $validated['durationDays'],
                'baseAmountMinor' => (int) $validated['baseAmountMinor'],
                'taxMinor' => (int) ($validated['taxMinor'] ?? 0),
                'currencyCode' => strtoupper(trim($validated['currencyCode'])),
                'placement' => $validated['placement'] ?: 'outstation',
                'isActive' => $request->has('isActive') ? $request->boolean('isActive') : true,
                'appVisible' => $request->has('appVisible') ? $request->boolean('appVisible') : true,
            ]);

            return back()->with('success', 'Subscription plan saved with backend-calculated final amount.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function ads(): View
    {
        $ads = [];
        $pageError = null;
        try {
            $ads = $this->api->get('/admin/ads');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('fleet.ads', [
            'ads' => is_array($ads) ? $ads : [],
            'pageError' => $pageError,
        ]);
    }

    public function createAd(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'agencyName' => ['required', 'string', 'max:120'],
            'title' => ['required', 'string', 'max:160'],
            'adLevel' => ['required', 'integer', 'min:1', 'max:3'],
            'placement' => ['nullable', 'string', 'max:60'],
        ]);

        try {
            $this->api->post('/admin/ads', [
                'agencyName' => trim($validated['agencyName']),
                'title' => trim($validated['title']),
                'adLevel' => (int) $validated['adLevel'],
                'placement' => $validated['placement'] ?: 'outstation',
            ]);

            return back()->with('success', 'Advertisement saved as pending review.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function reviewAd(Request $request, string $adId): RedirectResponse
    {
        $validated = $request->validate([
            'approvalStatus' => ['required', 'in:approved,rejected'],
        ]);

        try {
            $this->api->post("/admin/ads/{$adId}/review", [
                'approvalStatus' => $validated['approvalStatus'],
                'isActive' => $validated['approvalStatus'] === 'approved',
            ]);

            return back()->with('success', "Ad campaign {$validated['approvalStatus']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
