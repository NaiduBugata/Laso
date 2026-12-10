<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function index(Request $request): View
    {
        $preset = (string) $request->query('preset', '30d');
        $countryCode = (string) $request->query('countryCode', '');
        $regionSlug = (string) $request->query('regionSlug', '');
        $includeTest = $request->boolean('includeTest');

        $overview = null;
        $regions = [];
        $pageError = null;

        try {
            $overview = $this->api->get('/admin/dashboard/overview', [
                'preset' => $preset,
                'countryCode' => $countryCode ?: null,
                'regionSlug' => $regionSlug ?: null,
                'includeTest' => $includeTest ? 'true' : null,
            ]);
            $regionsRes = $this->api->get('/admin/regions');
            $regions = is_array($regionsRes) ? $regionsRes : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('dashboard.index', [
            'overview' => $overview,
            'regions' => $regions,
            'preset' => $preset,
            'countryCode' => $countryCode,
            'regionSlug' => $regionSlug,
            'includeTest' => $includeTest,
            'pageError' => $pageError,
        ]);
    }
}
