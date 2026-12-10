<?php

namespace App\Services\Auth;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use Illuminate\Support\Facades\Cache;

class AdminAuthService
{
    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function login(string $email, string $password, ?string $totpCode = null): array
    {
        $payload = [
            'email' => trim($email),
            'password' => $password,
        ];
        if ($totpCode !== null && trim($totpCode) !== '') {
            $payload['totpCode'] = trim($totpCode);
        }

        $result = $this->api->post('/admin/auth/login', $payload, [], false, false);
        if (!is_array($result) || empty($result['accessToken']) || empty($result['admin'])) {
            throw new LasoApiException('Unexpected authentication response from backend.', 502, 'AUTH_RESPONSE_INVALID');
        }

        session()->regenerate();
        $this->api->storeTokens($result);

        return $result;
    }

    public function me(bool $forceRefresh = false): array
    {
        $cached = session('laso_admin');
        if (!$forceRefresh && is_array($cached) && !empty($cached['id'])) {
            return $cached;
        }

        $me = $this->api->get('/admin/auth/me');
        if (is_array($me)) {
            session(['laso_admin' => $me]);
        }

        return is_array($me) ? $me : [];
    }

    public function logout(): void
    {
        try {
            if ($this->api->getSessionAccessToken()) {
                $this->api->post('/admin/auth/logout', [
                    'refreshToken' => session('laso_refresh_token'),
                ]);
            }
        } catch (\Throwable) {
            // Clear local Laravel session cleanly even if backend token already expired.
        } finally {
            $this->clearSidebarCache();
            $this->api->clearAuthSession();
            session()->invalidate();
            session()->regenerateToken();
        }
    }

    public function logoutAll(): void
    {
        try {
            $this->api->post('/admin/auth/logout-all');
        } finally {
            $this->clearSidebarCache();
            $this->api->clearAuthSession();
            session()->invalidate();
            session()->regenerateToken();
        }
    }

    public function sessions(): array
    {
        $res = $this->api->get('/admin/auth/sessions');

        return is_array($res) ? $res : [];
    }

    public function changePassword(string $currentPassword, string $newPassword): mixed
    {
        return $this->api->post('/admin/auth/change-password', [
            'currentPassword' => $currentPassword,
            'newPassword' => $newPassword,
        ]);
    }

    public function setupMfa(): array
    {
        $res = $this->api->post('/admin/auth/mfa/setup');

        return is_array($res) ? $res : [];
    }

    public function verifyMfa(string $totpCode): array
    {
        $res = $this->api->post('/admin/auth/mfa/verify', ['totpCode' => trim($totpCode)]);
        $this->me(true);

        return is_array($res) ? $res : [];
    }

    public function requestRecovery(string $email): mixed
    {
        return $this->api->post('/admin/auth/recovery/request', ['email' => trim($email)], [], false);
    }

    public function confirmRecovery(string $email, string $recoveryToken, string $newPassword): mixed
    {
        return $this->api->post('/admin/auth/recovery/confirm', [
            'email' => trim($email),
            'recoveryToken' => trim($recoveryToken),
            'newPassword' => $newPassword,
        ], [], false);
    }

    public function clearSidebarCache(): void
    {
        $id = session('laso_admin.id') ?? 'anon';
        Cache::forget("laso_sidebar_counts_{$id}");
    }
}
