<?php

use App\Http\Middleware\LasoAuthenticate;
use App\Http\Middleware\LasoRequireRole;
use App\Http\Middleware\LasoSecurityHeaders;
use App\Services\Api\LasoApiException;
use App\Services\Api\LasoSessionExpiredException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        commands: __DIR__ . '/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(LasoSecurityHeaders::class);
        $middleware->alias([
            'laso.auth' => LasoAuthenticate::class,
            'laso.role' => LasoRequireRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (LasoSessionExpiredException $e, Request $request) {
            if ($request->expectsJson()) {
                return response()->json(['message' => $e->getMessage(), 'code' => $e->errorCode], 401);
            }

            return redirect()->route('login')->with('error', $e->getMessage());
        });

        $exceptions->render(function (LasoApiException $e, Request $request) {
            if ($request->expectsJson()) {
                return response()->json([
                    'message' => $e->getMessage(),
                    'code' => $e->errorCode,
                    'details' => $e->details,
                ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 502);
            }

            if ($request->isMethod('GET')) {
                return null;
            }

            return back()->withInput()->with('error', $e->getMessage());
        });
    })->create();
