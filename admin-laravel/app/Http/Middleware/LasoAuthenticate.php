<?php

namespace App\Http\Middleware;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoSessionExpiredException;
use App\Services\Auth\AdminAuthService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class LasoAuthenticate
{
    public function __construct(
        private readonly LasoApiClient $api,
        private readonly AdminAuthService $auth,
    ) {
    }

    public function handle(Request $request, Closure $next): Response
    {
        if (!$this->api->getSessionAccessToken()) {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Authentication required.'], 401);
            }

            return redirect()->route('login')->with('error', 'Please sign in with your administrator credentials.');
        }

        if (!session('laso_admin')) {
            try {
                $this->auth->me(true);
            } catch (LasoSessionExpiredException) {
                if ($request->expectsJson()) {
                    return response()->json(['message' => 'Session expired.'], 401);
                }

                return redirect()->route('login')->with('error', 'Session expired. Please sign in again.');
            }
        }

        return $next($request);
    }
}
