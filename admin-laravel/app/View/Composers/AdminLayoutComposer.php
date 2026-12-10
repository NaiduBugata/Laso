<?php

namespace App\View\Composers;

use App\Services\Api\LasoApiClient;
use App\Support\Rbac;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Illuminate\View\View;

class AdminLayoutComposer
{
    private static ?array $memoized = null;
    private static ?int $memoizedRequestId = null;

    public function __construct(private readonly LasoApiClient $api)
    {
    }

    public function compose(View $view): void
    {
        $reqObj = request();
        $reqId = spl_object_id($reqObj);
        $admin = session('laso_admin');

        if (self::$memoized !== null && self::$memoizedRequestId === $reqId && (self::$memoized['lasoAdmin']['id'] ?? null) === ($admin['id'] ?? null)) {
            $view->with(self::$memoized);
            return;
        }

        $theme = session('laso_theme', $reqObj->cookie('laso_theme', 'light'));
        if (!in_array($theme, ['light', 'dark'], true)) {
            $theme = 'light';
        }

        $badgeCounts = [
            'pendingKyc' => 0,
            'pendingVehicles' => 0,
            'pendingPayouts' => 0,
            'activeSos' => 0,
        ];

        $permittedGroups = [];
        $quickJumpLinks = [];

        if (is_array($admin) && !empty($admin['id'])) {
            $cacheKey = 'laso_sidebar_counts_' . $admin['id'];
            $badgeCounts = Cache::remember($cacheKey, 15, function (): array {
                try {
                    $ov = $this->api->get('/admin/dashboard/overview', ['preset' => '30d']);
                    $payoutCount = 0;
                    foreach ($ov['financialsByCurrency'] ?? [] as $cur) {
                        $payoutCount += (int) ($cur['pendingPayoutsCount'] ?? 0);
                    }

                    return [
                        'pendingKyc' => (int) ($ov['drivers']['pendingKyc'] ?? 0),
                        'pendingVehicles' => (int) ($ov['drivers']['pendingVehicles'] ?? 0),
                        'pendingPayouts' => $payoutCount,
                        'activeSos' => (int) ($ov['operations']['activeSos'] ?? 0),
                    ];
                } catch (\Throwable) {
                    return [
                        'pendingKyc' => 0,
                        'pendingVehicles' => 0,
                        'pendingPayouts' => 0,
                        'activeSos' => 0,
                    ];
                }
            });

            foreach (Rbac::sidebarGroups() as $group) {
                if (!Rbac::canAccess($admin, $group['area'])) {
                    continue;
                }
                $visibleItems = [];
                foreach ($group['items'] as $item) {
                    $itemArea = $item['area'] ?? $group['area'];
                    if (!Rbac::canAccess($admin, $itemArea)) {
                        continue;
                    }
                    $visibleItems[] = $item;
                    $quickJumpLinks[] = [
                        'label' => $item['label'],
                        'group' => $group['label'],
                        'path' => $item['path'],
                    ];
                }
                if ($visibleItems !== []) {
                    $group['items'] = $visibleItems;
                    $permittedGroups[] = $group;
                }
            }
        }

        $currentRoute = Route::currentRouteName() ?? 'dashboard';
        $breadcrumbs = $this->resolveBreadcrumbs($permittedGroups, $currentRoute, request()->getRequestUri());

        $shared = [
            'lasoAdmin' => $admin,
            'lasoTheme' => $theme,
            'sidebarGroups' => $permittedGroups,
            'sidebarBadges' => $badgeCounts,
            'quickJumpLinks' => $quickJumpLinks,
            'breadcrumbs' => $breadcrumbs,
            'lasoSocketUrl' => $this->api->socketUrl(),
        ];

        self::$memoized = $shared;
        self::$memoizedRequestId = $reqId;

        $view->with($shared);
    }

    private function resolveBreadcrumbs(array $groups, string $currentRoute, string $requestUri): array
    {
        $pathOnly = parse_url($requestUri, PHP_URL_PATH) ?: '/';
        foreach ($groups as $g) {
            foreach ($g['items'] as $it) {
                $itPath = parse_url($it['path'], PHP_URL_PATH) ?: '/';
                if ($itPath === $pathOnly || ($it['route'] === $currentRoute && empty($it['query']))) {
                    return [
                        ['label' => 'LaSO Admin', 'url' => '/'],
                        ['label' => $g['label'], 'url' => null],
                        ['label' => $it['label'], 'url' => $it['path']],
                    ];
                }
            }
        }

        return [
            ['label' => 'LaSO Admin', 'url' => '/'],
            ['label' => ucfirst(str_replace(['.', '-'], ' ', trim($pathOnly, '/') ?: 'Dashboard')), 'url' => null],
        ];
    }
}
