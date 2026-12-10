<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Http\JsonResponse;

class RealtimeController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    /**
     * Issue the short-lived session access token to an authenticated same-origin JS
     * request solely in memory for Socket.IO connection on `admin:ops`.
     * Refresh tokens remain strictly inside Laravel server-side encrypted session.
     */
    public function socketAuth(): JsonResponse
    {
        $token = $this->api->getSessionAccessToken();
        if (!$token) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        return response()->json([
            'socketUrl' => $this->api->socketUrl(),
            'token' => $token,
        ]);
    }

    public function poll(): JsonResponse
    {
        try {
            $overview = $this->api->get('/admin/dashboard/overview', ['preset' => 'today']);

            return response()->json(['overview' => $overview]);
        } catch (LasoApiException $e) {
            return response()->json(['message' => $e->getMessage()], $e->statusCode);
        }
    }
}
