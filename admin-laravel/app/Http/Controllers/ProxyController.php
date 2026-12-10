<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ProxyController extends Controller
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function storage(Request $request): Response
    {
        $target = (string) $request->query('url', '');
        if ($target === '') {
            abort(400, 'Missing document url.');
        }

        try {
            $upstream = $this->api->proxyBackendAsset($target);
            if (!$upstream->successful()) {
                abort($upstream->status(), 'Failed to retrieve document asset.');
            }
            $contentType = $upstream->header('Content-Type') ?: 'application/octet-stream';

            return response($upstream->body(), 200, [
                'Content-Type' => $contentType,
                'Cache-Control' => 'private, max-age=120',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        } catch (LasoApiException $e) {
            abort($e->statusCode, $e->getMessage());
        }
    }
}
