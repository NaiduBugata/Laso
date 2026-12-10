<?php

namespace Tests\Feature;

use App\Services\Api\LasoApiClient;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AuthAndMiddlewareTest extends TestCase
{
    public function test_unauthenticated_routes_redirect_to_login(): void
    {
        foreach (['/', '/rides', '/kyc', '/payouts', '/admin-users', '/settings'] as $uri) {
            $this->get($uri)->assertRedirect('/login');
        }
    }

    public function test_login_stores_tokens_server_side_only_and_hides_from_html(): void
    {
        Http::fake([
            '*/admin/auth/login' => Http::response([
                'success' => true,
                'data' => [
                    'accessToken' => 'secret.access.jwt.token',
                    'refreshToken' => 'secret.refresh.token.value',
                    'expiresIn' => 900,
                    'admin' => [
                        'id' => 'adm1',
                        'email' => 'admin@laso.test',
                        'fullName' => 'Test Super Admin',
                        'role' => 'super_admin',
                        'mfaEnabled' => true,
                    ],
                ],
            ], 200),
            '*/admin/dashboard/overview*' => Http::response(['success' => true, 'data' => [
                'rides' => [], 'riders' => [], 'drivers' => [], 'logistics' => [], 'operations' => [],
                'financialsByCurrency' => [], 'dailyTrends' => [],
            ]], 200),
            '*/admin/regions' => Http::response(['success' => true, 'data' => []], 200),
        ]);

        $response = $this->post('/login', [
            'email' => 'admin@laso.test',
            'password' => 'StrongPass1234!',
            'totpCode' => '123456',
        ]);

        $response->assertRedirect('/');
        $this->assertSame('secret.access.jwt.token', session('laso_access_token'));
        $this->assertSame('secret.refresh.token.value', session('laso_refresh_token'));

        $dash = $this->get('/');
        $dash->assertStatus(200);
        $dash->assertDontSee('secret.refresh.token.value');
        $dash->assertDontSee('secret.access.jwt.token');
    }

    public function test_mfa_error_flashes_mfa_required_flag(): void
    {
        Http::fake([
            '*/admin/auth/login' => Http::response([
                'success' => false,
                'error' => ['code' => 'ADMIN_MFA_INVALID', 'message' => 'Valid TOTP MFA code required.'],
            ], 401),
        ]);

        $res = $this->from('/login')->post('/login', [
            'email' => 'admin@laso.test',
            'password' => 'StrongPass1234!',
        ]);

        $res->assertRedirect('/login');
        $res->assertSessionHas('mfa_required', true);
    }

    public function test_rbac_blocks_unauthorized_roles_with_403(): void
    {
        Http::fake([
            '*' => Http::response(['success' => true, 'data' => []], 200),
        ]);

        $this->withSession([
            'laso_access_token' => 'tok',
            'laso_refresh_token' => 'ref',
            'laso_token_expires_at' => time() + 900,
            'laso_admin' => ['id' => 'ro1', 'fullName' => 'Viewer', 'email' => 'ro@laso.test', 'role' => 'read_only', 'mfaEnabled' => false],
        ]);

        $this->get('/')->assertStatus(200);
        $this->get('/payouts')->assertStatus(403);
        $this->get('/admin-users')->assertStatus(403);
        $this->post('/rides/r1/cancel', ['reason' => 'test'])->assertStatus(403);
    }

    public function test_proactive_refresh_and_proxy_ssrf_allowlist(): void
    {
        Http::fake([
            '*/admin/auth/token/refresh' => Http::response([
                'success' => true,
                'data' => [
                    'accessToken' => 'refreshed.access.jwt',
                    'refreshToken' => 'rotated.refresh.jwt',
                    'expiresIn' => 900,
                ],
            ], 200),
            '*/admin/payouts/p1/approve' => Http::response(['success' => true, 'data' => ['ok' => true]], 200),
        ]);

        $this->withSession([
            'laso_access_token' => 'expiring.jwt',
            'laso_refresh_token' => 'initial.refresh.jwt',
            'laso_token_expires_at' => time() + 10, // Under 60s threshold -> proactive refresh before POST!
            'laso_admin' => ['id' => 'fin1', 'fullName' => 'Finance', 'email' => 'fin@laso.test', 'role' => 'finance', 'mfaEnabled' => true],
        ]);

        $client = app(LasoApiClient::class);
        $res = $client->post('/admin/payouts/p1/approve');
        $this->assertTrue($res['ok']);
        $this->assertSame('refreshed.access.jwt', session('laso_access_token'));
        $this->assertSame('rotated.refresh.jwt', session('laso_refresh_token'));

        // Asset proxy SSRF protection
        $this->get('/proxy/storage?url=' . urlencode('http://169.254.169.254/latest/meta-data/'))
            ->assertStatus(403);
    }
}
