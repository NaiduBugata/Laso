<!DOCTYPE html>
<html lang="en" data-theme="{{ $lasoTheme ?? 'light' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'LaSO Admin Portal')</title>
    <link rel="icon" type="image/png" href="{{ asset('laso-logo.png') }}">
    <link rel="stylesheet" href="{{ asset('css/laso-admin.css') }}">
    <script src="{{ asset('vendor/chart.umd.min.js') }}"></script>
    <script src="{{ asset('vendor/socket.io.min.js') }}"></script>
</head>
<body>
<div class="app-shell" id="laso-app-shell">
    <aside class="sidebar" id="laso-sidebar" aria-label="Primary Navigation">
        <div class="sidebar-header">
            <img src="{{ asset('laso-logo.png') }}" alt="LaSO" class="sidebar-logo">
            <div>
                <div class="sidebar-brand-title">LaSO Admin</div>
                <div class="sidebar-brand-sub">Laravel Operations Portal</div>
            </div>
        </div>

        <div class="sidebar-search-wrap">
            <input type="search" id="sidebar-filter-input" class="sidebar-search-input" placeholder="Filter menu..." aria-label="Filter sidebar menu">
        </div>

        <nav class="sidebar-nav">
            @foreach ($sidebarGroups as $group)
                <div class="nav-group" data-group-id="{{ $group['id'] }}">
                    <button type="button" class="nav-group-btn" data-sidebar-group-toggle="{{ $group['id'] }}">
                        <span>{{ $group['label'] }}</span>
                        <span>▾</span>
                    </button>
                    <div class="nav-group-items">
                        @foreach ($group['items'] as $item)
                            @php
                                $itemPath = parse_url($item['path'], PHP_URL_PATH) ?: '/';
                                $currentPath = '/' . ltrim(request()->path(), '/');
                                if ($currentPath === '//') { $currentPath = '/'; }
                                $queryMatch = true;
                                if (!empty($item['query'])) {
                                    foreach ($item['query'] as $qk => $qv) {
                                        if (request()->query($qk) !== $qv) { $queryMatch = false; }
                                    }
                                } elseif (request()->path() === 'outstation/requests' && request()->has('status')) {
                                    $queryMatch = false;
                                }
                                $isActive = ($itemPath === $currentPath) && $queryMatch;
                                $badgeCount = isset($item['badge']) ? (int) ($sidebarBadges[$item['badge']] ?? 0) : 0;
                            @endphp
                            <a href="{{ url($item['path']) }}" class="nav-link {{ $isActive ? 'active' : '' }}">
                                <span>{{ $item['label'] }}</span>
                                @if ($badgeCount > 0)
                                    <span class="nav-badge">{{ $badgeCount }}</span>
                                @endif
                            </a>
                        @endforeach
                    </div>
                </div>
            @endforeach
        </nav>

        <div class="sidebar-footer">
            <div><strong>{{ $lasoAdmin['fullName'] ?? 'Administrator' }}</strong></div>
            <div>Role: {{ $lasoAdmin['role'] ?? 'unknown' }}</div>
            <div>MFA: {{ !empty($lasoAdmin['mfaEnabled']) ? 'Enabled' : 'Pending' }}</div>
        </div>
    </aside>

    <div class="main-area">
        <header class="topbar">
            <div class="topbar-left">
                <button type="button" id="sidebar-mobile-toggle" class="btn btn-sm mobile-toggle" aria-label="Toggle Menu">Menu</button>
                <div class="quick-jump">
                    <input id="quick-jump-input" list="quick-jump-options" class="input" placeholder="Quick jump (e.g. Rides, KYC, Payouts)..." aria-label="Quick jump search">
                    <datalist id="quick-jump-options">
                        @foreach ($quickJumpLinks as $qLink)
                            <option value="{{ $qLink['label'] }}" data-url="{{ url($qLink['path']) }}">{{ $qLink['group'] }}</option>
                        @endforeach
                    </datalist>
                </div>
            </div>

            <div class="topbar-right">
                <span class="badge badge-info" style="display:inline-flex;align-items:center;gap:6px;">
                    <span id="socket-status-dot" class="socket-dot"></span>
                    <span id="socket-status-label">Connecting</span>
                </span>

                @if (($sidebarBadges['activeSos'] ?? 0) > 0)
                    <a href="{{ route('safety.index') }}" class="badge badge-danger">
                        SOS ({{ $sidebarBadges['activeSos'] }})
                    </a>
                @endif

                <button type="button" id="theme-toggle-btn" class="btn btn-sm">
                    {{ ($lasoTheme ?? 'light') === 'dark' ? 'Light Mode' : 'Dark Mode' }}
                </button>

                <button type="button" class="btn btn-sm" onclick="LasoAdmin.openDrawer('site-access-drawer')">
                    Access Control
                </button>

                <a href="{{ route('settings.index') }}" class="btn btn-sm">Settings</a>

                <form method="POST" action="{{ route('logout') }}" style="margin:0;">
                    @csrf
                    <button type="submit" class="btn btn-sm btn-danger">Logout</button>
                </form>
            </div>
        </header>

        <div class="breadcrumb-bar">
            <div class="breadcrumb-trail">
                @foreach ($breadcrumbs as $idx => $crumb)
                    @if ($idx > 0)
                        <span>/</span>
                    @endif
                    @if (!empty($crumb['url']))
                        <a href="{{ url($crumb['url']) }}">{{ $crumb['label'] }}</a>
                    @else
                        <span>{{ $crumb['label'] }}</span>
                    @endif
                @endforeach
            </div>
            <div>Connected to shared LaSO Node.js API & MongoDB Atlas</div>
        </div>

        <main class="content">
            <x-alerts :pageError="$pageError ?? null" />
            @yield('content')
        </main>

        <footer class="app-footer">
            <span>LaSO Operations Portal — Laravel Blade + PHP {{ PHP_VERSION }}</span>
            <span>Role: <strong>{{ $lasoAdmin['role'] ?? 'admin' }}</strong> · Server-side session tokens enabled</span>
        </footer>
    </div>
</div>

{{-- Site Access Control Drawer --}}
<div id="site-access-drawer" class="drawer-backdrop" aria-hidden="true">
    <div class="drawer-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Site Access & Session Summary</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeDrawer('site-access-drawer')">Close</button>
        </div>
        <p><strong>Signed in as:</strong> {{ $lasoAdmin['fullName'] ?? '' }} ({{ $lasoAdmin['email'] ?? '' }})</p>
        <p><strong>Role:</strong> <x-badge :status="$lasoAdmin['role'] ?? 'read_only'" /></p>
        <p><strong>TOTP MFA:</strong> <x-badge :status="!empty($lasoAdmin['mfaEnabled']) ? 'active' : 'pending'" /></p>

        <h4>Permitted Modules</h4>
        <ul style="font-size:12.5px;padding-left:18px;">
            @foreach ($sidebarGroups as $g)
                <li><strong>{{ $g['label'] }}</strong> ({{ count($g['items']) }} views)</li>
            @endforeach
        </ul>

        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;">
            <a href="{{ route('settings.index') }}" class="btn btn-navy btn-sm">Security & Active Sessions</a>
            <form method="POST" action="{{ route('logout-all') }}" style="margin:0;">
                @csrf
                <button type="submit" class="btn btn-danger btn-sm">Logout All Devices</button>
            </form>
        </div>
    </div>
</div>

<div id="laso-toasts" class="toast-container" aria-live="polite"></div>

<script src="{{ asset('js/laso-admin.js') }}"></script>
@stack('scripts')
</body>
</html>
