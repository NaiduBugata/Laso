<?php

namespace App\Services\Api;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class LasoApiClient
{
    public function baseUrl(): string
    {
        return rtrim((string) config('laso.api_base_url'), '/');
    }

    public function socketUrl(): string
    {
        return rtrim((string) config('laso.socket_url'), '/');
    }

    /**
     * Perform an authenticated JSON REST call to the shared Node.js backend.
     * Proactively refreshes expiring tokens before non-idempotent mutations so
     * POST requests are never ambiguously retried.
     */
    public function request(
        string $method,
        string $path,
        array $query = [],
        ?array $json = null,
        bool $authenticated = true,
        bool $idempotentRetryOn401 = false,
    ): mixed {
        $method = strtoupper($method);
        $cleanQuery = array_filter($query, static fn ($v) => $v !== null && $v !== '');

        if ($authenticated) {
            $this->ensureFreshAccessTokenIfNeeded();
        }

        $response = $this->sendHttp($method, $path, $cleanQuery, $json, $authenticated);

        if ($response->status() === 401 && $authenticated && ($method === 'GET' || $method === 'HEAD' || $idempotentRetryOn401)) {
            $this->refreshAccessToken();
            $response = $this->sendHttp($method, $path, $cleanQuery, $json, true);
        } elseif ($response->status() === 401 && $authenticated) {
            $this->clearAuthSession();
            throw new LasoSessionExpiredException();
        }

        return $this->unwrapJsonResponse($response);
    }

    public function get(string $path, array $query = [], bool $authenticated = true): mixed
    {
        return $this->request('GET', $path, $query, null, $authenticated, true);
    }

    public function post(string $path, array $json = [], array $query = [], bool $authenticated = true, bool $idempotent = false): mixed
    {
        return $this->request('POST', $path, $query, $json, $authenticated, $idempotent);
    }

    public function patch(string $path, array $json = [], array $query = [], bool $authenticated = true): mixed
    {
        return $this->request('PATCH', $path, $query, $json, $authenticated, false);
    }

    public function put(string $path, array $json = [], array $query = [], bool $authenticated = true): mixed
    {
        return $this->request('PUT', $path, $query, $json, $authenticated, false);
    }

    public function delete(string $path, array $query = [], bool $authenticated = true): mixed
    {
        return $this->request('DELETE', $path, $query, null, $authenticated, false);
    }

    public function rawText(string $path, array $query = []): string
    {
        $this->ensureFreshAccessTokenIfNeeded();
        $cleanQuery = array_filter($query, static fn ($v) => $v !== null && $v !== '');
        $response = $this->sendHttp('GET', $path, $cleanQuery, null, true, false);

        if ($response->status() === 401) {
            $this->refreshAccessToken();
            $response = $this->sendHttp('GET', $path, $cleanQuery, null, true, false);
        }

        if (!$response->successful()) {
            $this->unwrapJsonResponse($response);
        }

        return $response->body();
    }

    /**
     * Safely proxy a backend-hosted uploaded file / storage URL without exposing
     * administrator Bearer tokens to the browser.
     */
    public function proxyBackendAsset(string $targetPathOrUrl): Response
    {
        $this->ensureFreshAccessTokenIfNeeded();
        $resolvedUrl = $this->resolveAllowlistedAssetUrl($targetPathOrUrl);

        $response = $this->buildClient(true, false)->get($resolvedUrl);
        if ($response->status() === 401) {
            $this->refreshAccessToken();
            $response = $this->buildClient(true, false)->get($resolvedUrl);
        }

        return $response;
    }

    public function getSessionAccessToken(): ?string
    {
        $token = session('laso_access_token');

        return is_string($token) && $token !== '' ? $token : null;
    }

    public function storeTokens(array $payload): void
    {
        $accessToken = !empty($payload['accessToken']) ? (string) $payload['accessToken'] : null;
        if ($accessToken !== null) {
            session(['laso_access_token' => $accessToken]);
        }
        if (!empty($payload['refreshToken'])) {
            session(['laso_refresh_token' => (string) $payload['refreshToken']]);
        }
        $expiresAt = $this->resolveExpiresAt($accessToken, $payload['expiresIn'] ?? 900);
        session(['laso_token_expires_at' => $expiresAt]);
        if (!empty($payload['admin']) && is_array($payload['admin'])) {
            session(['laso_admin' => $payload['admin']]);
        }
    }

    private function resolveExpiresAt(?string $jwt, mixed $expiresIn): int
    {
        if (is_string($jwt) && substr_count($jwt, '.') >= 2) {
            $parts = explode('.', $jwt);
            $decoded = json_decode((string) base64_decode(strtr($parts[1], '-_', '+/'), true), true);
            if (is_array($decoded) && !empty($decoded['exp']) && is_numeric($decoded['exp'])) {
                return (int) $decoded['exp'];
            }
        }

        return time() + $this->parseDurationSeconds($expiresIn);
    }

    private function parseDurationSeconds(mixed $raw): int
    {
        if (is_int($raw) || is_float($raw) || ctype_digit((string) $raw)) {
            return max(60, (int) $raw);
        }
        if (is_string($raw) && preg_match('/^(\d+)\s*(s|m|h|d)$/i', trim($raw), $m)) {
            $n = (int) $m[1];
            return max(60, match (strtolower($m[2])) {
                's' => $n,
                'm' => $n * 60,
                'h' => $n * 3600,
                'd' => $n * 86400,
                default => 900,
            });
        }

        return 900;
    }

    public function clearAuthSession(): void
    {
        session()->forget([
            'laso_access_token',
            'laso_refresh_token',
            'laso_token_expires_at',
            'laso_admin',
        ]);
    }

    public function refreshAccessToken(): array
    {
        $refreshToken = session('laso_refresh_token');
        if (!is_string($refreshToken) || $refreshToken === '') {
            $this->clearAuthSession();
            throw new LasoSessionExpiredException();
        }

        $lockKey = 'laso_refresh_' . sha1((string) session()->getId());

        return Cache::lock($lockKey, 10)->block(8, function () use ($refreshToken): array {
            $latestRefresh = session('laso_refresh_token');
            $expiresAt = (int) session('laso_token_expires_at', 0);
            if ($latestRefresh !== $refreshToken && $expiresAt > time() + 60) {
                return [
                    'accessToken' => session('laso_access_token'),
                    'refreshToken' => $latestRefresh,
                ];
            }

            $response = $this->buildClient(false, true)
                ->post($this->baseUrl() . '/admin/auth/token/refresh', [
                    'refreshToken' => $latestRefresh ?: $refreshToken,
                ]);

            if (!$response->successful()) {
                $this->clearAuthSession();
                throw new LasoSessionExpiredException();
            }

            $data = $this->unwrapJsonResponse($response);
            if (!is_array($data) || empty($data['accessToken'])) {
                $this->clearAuthSession();
                throw new LasoSessionExpiredException();
            }

            $this->storeTokens($data);

            return $data;
        });
    }

    private function ensureFreshAccessTokenIfNeeded(): void
    {
        $token = $this->getSessionAccessToken();
        $expiresAt = (int) session('laso_token_expires_at', 0);
        if (!$token) {
            throw new LasoSessionExpiredException();
        }
        if ($expiresAt > 0 && ($expiresAt - time()) < 60 && session('laso_refresh_token')) {
            $this->refreshAccessToken();
        }
    }

    private function sendHttp(
        string $method,
        string $path,
        array $query,
        ?array $json,
        bool $authenticated,
        bool $expectJson = true,
    ): Response {
        $url = $this->baseUrl() . '/' . ltrim($path, '/');
        if ($query !== []) {
            $url .= '?' . http_build_query($query);
        }

        try {
            $client = $this->buildClient($authenticated, $expectJson);

            return match ($method) {
                'GET' => $client->get($url),
                'HEAD' => $client->head($url),
                'POST' => $client->post($url, $json ?? []),
                'PUT' => $client->put($url, $json ?? []),
                'PATCH' => $client->patch($url, $json ?? []),
                'DELETE' => $client->delete($url, $json ?? []),
                default => throw new LasoApiException("Unsupported HTTP method: {$method}", 400),
            };
        } catch (ConnectionException $e) {
            throw new LasoApiException(
                'Unable to reach the LaSO Node.js backend service. Verify the backend is running.',
                503,
                'BACKEND_UNREACHABLE',
                ['detail' => $e->getMessage()],
            );
        }
    }

    private function buildClient(bool $authenticated, bool $expectJson): PendingRequest
    {
        $client = Http::timeout((int) config('laso.timeout', 30))
            ->connectTimeout(8);

        if ($expectJson) {
            $client = $client->acceptJson()->asJson();
        }

        if ($authenticated) {
            $token = $this->getSessionAccessToken();
            if ($token) {
                $client = $client->withToken($token);
            }
        }

        return $client;
    }

    private function unwrapJsonResponse(Response $response): mixed
    {
        $decoded = $response->json();

        if ($response->successful()) {
            if (is_array($decoded) && array_key_exists('success', $decoded)) {
                if ($decoded['success'] === false) {
                    $err = $decoded['error'] ?? [];
                    throw new LasoApiException(
                        $this->formatErrorMessage($err, $response->status()),
                        $response->status(),
                        (string) ($err['code'] ?? 'API_ERROR'),
                        is_array($err['details'] ?? null) ? $err['details'] : [],
                    );
                }

                return $decoded['data'] ?? $decoded;
            }

            return $decoded ?? [];
        }

        $err = is_array($decoded) ? ($decoded['error'] ?? $decoded) : [];
        $code = (string) ($err['code'] ?? 'HTTP_' . $response->status());
        $message = $this->formatErrorMessage($err, $response->status());

        throw new LasoApiException(
            $message,
            $response->status(),
            $code,
            is_array($err['details'] ?? null) ? $err['details'] : [],
        );
    }

    private function formatErrorMessage(array $err, int $status): string
    {
        $msg = $err['message'] ?? null;
        if (is_array($msg)) {
            return implode('; ', array_map('strval', $msg));
        }
        if (is_string($msg) && $msg !== '') {
            return $msg;
        }

        return "Backend request failed with HTTP {$status}.";
    }

    private function resolveAllowlistedAssetUrl(string $target): string
    {
        $trimmed = trim($target);
        $apiOrigin = preg_replace('#/api/v1$#', '', $this->baseUrl()) ?: $this->baseUrl();

        if (str_starts_with($trimmed, '/')) {
            return $apiOrigin . $trimmed;
        }

        $parsed = parse_url($trimmed);
        $apiParsed = parse_url($apiOrigin);

        if (!$parsed || empty($parsed['host'])) {
            throw new LasoApiException('Invalid asset URL.', 400, 'INVALID_ASSET_URL');
        }

        $allowedHosts = array_filter([
            '127.0.0.1',
            'localhost',
            $apiParsed['host'] ?? null,
        ]);

        if (!in_array(strtolower($parsed['host']), array_map('strtolower', $allowedHosts), true)) {
            throw new LasoApiException('Blocked non-backend asset host.', 403, 'FORBIDDEN_ASSET_HOST');
        }

        $path = ($parsed['path'] ?? '/') . (isset($parsed['query']) ? '?' . $parsed['query'] : '');

        return $apiOrigin . $path;
    }
}
