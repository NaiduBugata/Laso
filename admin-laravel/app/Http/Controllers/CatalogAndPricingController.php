<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class CatalogAndPricingController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function locationsHierarchy(): View
    {
        $items = [];
        $pageError = null;

        try {
            $items = $this->api->get('/admin/locations/subdivisions');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('catalog.locations', [
            'items' => is_array($items) ? $items : [],
            'pageError' => $pageError,
        ]);
    }

    public function upsertSubdivision(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'countryCode' => ['required', 'string', 'max:4'],
            'level' => ['required', 'in:district,state,city'],
            'code' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:120'],
            'parentCode' => ['nullable', 'string', 'max:64'],
        ]);

        try {
            $this->api->put('/admin/locations/subdivisions', [
                'countryCode' => strtoupper(trim($validated['countryCode'])),
                'level' => $validated['level'],
                'code' => trim($validated['code']),
                'name' => trim($validated['name']),
                'parentCode' => trim((string) ($validated['parentCode'] ?? '')),
            ]);

            return back()->with('success', 'Administrative subdivision saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function regions(Request $request): View
    {
        $selectedSlug = (string) $request->query('region', '');
        $countries = [];
        $regions = [];
        $selectedRegion = null;
        $pageError = null;

        try {
            $countries = $this->api->get('/admin/countries');
            $regions = $this->api->get('/admin/regions');
            $regions = is_array($regions) ? $regions : [];
            if ($selectedSlug !== '') {
                foreach ($regions as $rg) {
                    if (($rg['slug'] ?? '') === $selectedSlug) {
                        $selectedRegion = $rg;
                        break;
                    }
                }
            }
            if (!$selectedRegion && $regions !== []) {
                $selectedRegion = $regions[0];
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('catalog.regions', [
            'countries' => is_array($countries) ? $countries : [],
            'regions' => $regions,
            'selectedRegion' => $selectedRegion,
            'pageError' => $pageError,
        ]);
    }

    public function upsertCountry(Request $request, string $iso2): RedirectResponse
    {
        try {
            $this->api->put('/admin/countries/' . strtoupper($iso2), [
                'isServiceActive' => $request->boolean('nextActive'),
            ]);

            return back()->with('success', 'Updated country ' . strtoupper($iso2) . '.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function upsertRegion(Request $request, string $regionSlug): RedirectResponse
    {
        $validated = $request->validate([
            'coordsJson' => ['required', 'string'],
            'isActive' => ['nullable'],
        ]);

        $ring = json_decode($validated['coordsJson'], true);
        if (!is_array($ring)) {
            return back()->withInput()->with('error', 'Coordinates must be a valid GeoJSON JSON array [[lng, lat], ...].');
        }

        try {
            $this->api->put("/admin/regions/{$regionSlug}", [
                'boundary' => ['type' => 'Polygon', 'coordinates' => [$ring]],
                'isActive' => $request->has('isActive') ? $request->boolean('isActive') : true,
            ]);

            return redirect()->route('regions.index', ['region' => $regionSlug])->with('success', "Saved GeoJSON boundary for {$regionSlug}.");
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function pricing(Request $request): View
    {
        $regionFilter = (string) $request->query('region', '');
        $rules = [];
        $farePreview = null;
        $pageError = null;

        try {
            $rules = $this->api->get('/admin/pricing-rules', ['regionSlug' => $regionFilter ?: null]);
            if ($request->filled('previewKm')) {
                $farePreview = $this->api->get('/admin/pricing-rules/preview', [
                    'regionSlug' => (string) $request->query('previewRegion', 'thimphu'),
                    'vehicleCategorySlug' => (string) $request->query('previewVehicle', 'laso-mini'),
                    'distanceMeters' => (int) round(((float) $request->query('previewKm', 5)) * 1000),
                    'durationSeconds' => (int) round(((float) $request->query('previewMin', 12)) * 60),
                ]);
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('catalog.pricing', [
            'rules' => is_array($rules) ? $rules : [],
            'regionFilter' => $regionFilter,
            'farePreview' => $farePreview,
            'pageError' => $pageError,
        ]);
    }

    public function publishPricing(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'regionSlug' => ['required', 'string', 'max:64'],
            'vehicleCategorySlug' => ['required', 'string', 'max:64'],
            'rideType' => ['required', 'integer'],
            'currencyCode' => ['nullable', 'string', 'max:6'],
            'baseFareMinor' => ['required', 'integer', 'min:0'],
            'perKmMinor' => ['required', 'integer', 'min:0'],
            'perMinMinor' => ['required', 'integer', 'min:0'],
            'minimumFareMinor' => ['required', 'integer', 'min:0'],
            'commissionBps' => ['required', 'integer', 'min:0', 'max:10000'],
        ]);

        try {
            $this->api->put('/admin/pricing-rules', [
                'regionSlug' => trim($validated['regionSlug']),
                'vehicleCategorySlug' => trim($validated['vehicleCategorySlug']),
                'rideType' => (int) $validated['rideType'],
                'currencyCode' => strtoupper($validated['currencyCode'] ?? 'BTN'),
                'baseFareMinor' => (int) $validated['baseFareMinor'],
                'perKmMinor' => (int) $validated['perKmMinor'],
                'perMinMinor' => (int) $validated['perMinMinor'],
                'minimumFareMinor' => (int) $validated['minimumFareMinor'],
                'commissionBps' => (int) $validated['commissionBps'],
                'taxBps' => 0,
            ]);

            return back()->with('success', 'Published new versioned pricing tariff.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function togglePricing(Request $request, string $ruleId): RedirectResponse
    {
        try {
            $nextActive = $request->boolean('nextActive');
            $this->api->patch("/admin/pricing-rules/{$ruleId}/status", [
                'isActive' => $nextActive,
            ]);

            return back()->with('success', 'Pricing rule ' . ($nextActive ? 'activated.' : 'deactivated.'));
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function promotions(): View
    {
        $promos = [];
        $pageError = null;
        try {
            $promos = $this->api->get('/admin/promotions');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('catalog.promotions', [
            'promos' => is_array($promos) ? $promos : [],
            'pageError' => $pageError,
        ]);
    }

    public function createPromo(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40'],
            'discountType' => ['required', 'in:percentage,flat'],
            'discountValue' => ['required', 'integer', 'min:1'],
            'maxUses' => ['nullable', 'integer', 'min:1'],
        ]);

        try {
            $this->api->post('/admin/promotions', [
                'code' => strtoupper(trim($validated['code'])),
                'discountType' => $validated['discountType'],
                'discountValue' => (int) $validated['discountValue'],
                'maxUses' => (int) ($validated['maxUses'] ?? 1000),
                'isActive' => true,
            ]);

            return back()->with('success', 'Promo code created.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function togglePromo(Request $request, string $promoId): RedirectResponse
    {
        try {
            $this->api->patch("/admin/promotions/{$promoId}", [
                'isActive' => $request->boolean('nextActive'),
            ]);

            return back()->with('success', 'Promo code status updated.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function rewards(): View
    {
        $data = null;
        $pageError = null;
        try {
            $data = $this->api->get('/admin/rewards/overview');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('catalog.rewards', [
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function upsertRidePassPlan(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'slug' => ['required', 'string', 'max:64'],
            'name' => ['nullable', 'string', 'max:120'],
            'priceMinor' => ['required', 'integer', 'min:1'],
            'validityDays' => ['nullable', 'integer', 'min:1'],
            'ridesIncluded' => ['nullable', 'integer', 'min:1'],
        ]);

        try {
            $this->api->put('/admin/ride-passes/plans', [
                'planCode' => strtoupper(trim($validated['slug'])),
                'name' => trim($validated['name'] ?? '') ?: 'LaSO Ride Pass',
                'priceMinor' => (int) $validated['priceMinor'],
                'validityDays' => (int) ($validated['validityDays'] ?? 30),
                'ridesIncluded' => (int) ($validated['ridesIncluded'] ?? 20),
                'currencyCode' => 'BTN',
                'isActive' => true,
            ]);

            return back()->with('success', 'Ride Pass plan saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }
}
