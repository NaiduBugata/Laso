<?php

namespace App\Http\Middleware;

use App\Support\Rbac;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class LasoRequireRole
{
    public function handle(Request $request, Closure $next, string $area): Response
    {
        $admin = session('laso_admin');
        if (!Rbac::canAccess($admin, $area)) {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Forbidden: insufficient role permissions.'], 403);
            }

            abort(403, 'Access Restricted — This module is restricted to authorized administrator roles.');
        }

        return $next($request);
    }
}
