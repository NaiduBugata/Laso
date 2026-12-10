@extends('layouts.app')

@section('title', 'System Settings & Security — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">System Settings & Admin Security</h1>
        <p class="page-subtitle">Manage TOTP MFA, account password, active sessions and platform feature flags</p>
    </div>
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Account Security ({{ $admin['email'] ?? '' }})</h3>
        <p><strong>MFA Status:</strong> <x-badge :status="!empty($admin['mfaEnabled']) ? 'active' : 'pending'" /></p>

        @if (empty($admin['mfaEnabled']) && !$mfaSecret)
            <form method="POST" action="{{ route('settings.mfa.setup') }}" style="margin-bottom:14px;">
                @csrf
                <button type="submit" class="btn btn-navy btn-sm">Enable TOTP MFA</button>
            </form>
        @endif

        @if ($mfaSecret)
            <form method="POST" action="{{ route('settings.mfa.verify') }}" class="card" style="padding:12px;">
                @csrf
                <div style="font-size:12px;">Add secret to Authenticator App: <code>{{ $mfaSecret }}</code></div>
                <div style="display:flex;gap:8px;margin-top:8px;">
                    <input name="totpCode" class="input" placeholder="6-digit TOTP" required>
                    <button type="submit" class="btn btn-primary btn-sm">Verify MFA</button>
                </div>
            </form>
        @endif

        <form method="POST" action="{{ route('settings.change-password') }}">
            @csrf
            <div class="form-field"><label class="form-label">Current Password</label><input name="currentPassword" type="password" class="input" required></div>
            <div class="form-field"><label class="form-label">New Password (min 12 chars)</label><input name="newPassword" type="password" minlength="12" class="input" required></div>
            <button type="submit" class="btn btn-primary btn-sm">Update Password</button>
        </form>

        <h4 style="margin-top:18px;">Active Sessions ({{ count($sessions) }})</h4>
        @if ($sessions === [])
            <p style="font-size:12px;color:var(--text-muted);">No active session details available.</p>
        @else
            <ul style="font-size:12px;padding-left:18px;">
                @foreach (array_slice($sessions, 0, 8) as $s)
                    <li>{{ $s['userAgent'] ?? 'Web Session' }} · IP: {{ $s['ipAddress'] ?? '—' }} · {{ \App\Support\Format::date($s['createdAt'] ?? null) }}</li>
                @endforeach
            </ul>
        @endif
    </div>

    <div class="card">
        <h3 class="card-title">Platform App Config Records ({{ count($configs) }})</h3>
        @if ($configs === [])
            <x-empty-state message="No app configuration records returned or visible for current role." />
        @else
            @foreach ($configs as $cfg)
                <div style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">
                    <strong>{{ $cfg['key'] ?? '' }}</strong>
                    <pre style="margin:4px 0 0;font-size:11px;white-space:pre-wrap;">{{ json_encode($cfg['value'] ?? $cfg, JSON_PRETTY_PRINT) }}</pre>
                </div>
            @endforeach
        @endif
    </div>
</div>
@endsection
