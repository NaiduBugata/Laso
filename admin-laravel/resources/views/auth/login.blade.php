@extends('layouts.guest')

@section('title', 'Sign In — LaSO Admin Portal')

@section('content')
<div class="login-card">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
        <img src="{{ asset('laso-logo.png') }}" alt="LaSO" style="width:44px;height:44px;object-fit:contain;border-radius:8px;border:1px solid var(--border);padding:3px;background:#fff;">
        <div>
            <h1 style="margin:0;font-size:20px;font-weight:700;color:var(--text);">LaSO Admin Portal</h1>
            <div style="font-size:12px;color:var(--text-muted);">Laravel Operations Console · Shared Node.js Auth & MFA</div>
        </div>
    </div>

    <x-alerts />

    @if (session('mfa_required'))
        <div class="alert alert-success" style="border-color:var(--navy);">
            <strong>MFA Verification Required:</strong> Re-enter your password and the 6-digit TOTP Authenticator code below.
        </div>
    @endif

    <form method="POST" action="{{ route('login.submit') }}">
        @csrf
        <div class="form-field">
            <label class="form-label" for="email">Administrator Email</label>
            <input id="email" name="email" type="email" class="input" required autofocus autocomplete="email"
                   value="{{ old('email') }}" placeholder="admin@laso.example">
        </div>

        <div class="form-field">
            <label class="form-label" for="password">Password</label>
            <div style="display:flex;gap:6px;">
                <input id="password" name="password" type="password" class="input" required autocomplete="current-password" minlength="8">
                <button type="button" class="btn btn-sm" data-toggle-password="password">Show</button>
            </div>
        </div>

        <div class="form-field">
            <label class="form-label" for="totpCode">Authenticator TOTP Code (Required if MFA is enabled)</label>
            <input id="totpCode" name="totpCode" type="text" class="input" inputmode="numeric" maxlength="12"
                   autocomplete="one-time-code" placeholder="6-digit code (e.g. 123456)">
        </div>

        <button type="submit" class="btn btn-primary" style="width:100%;margin-top:4px;">Sign In</button>
    </form>

    <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-muted);">
        <span>Secured by Argon2id + Ed25519 JWT + TOTP</span>
        <button type="button" class="btn btn-sm" onclick="LasoAdmin.openModal('recovery-modal')">Password Recovery</button>
    </div>
</div>

{{-- Password Recovery Modal --}}
<div id="recovery-modal" class="modal-backdrop {{ session('recovery_open') || session('recovery_requested') ? 'open' : '' }}">
    <div class="modal-panel" style="max-width:460px;">
        <div class="modal-header">
            <h3 style="margin:0;">Administrator Password Recovery</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('recovery-modal')">Close</button>
        </div>

        <form method="POST" action="{{ route('recovery.request') }}" style="margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--border);">
            @csrf
            <div class="form-field">
                <label class="form-label" for="recoveryEmail">Step 1: Administrator Email</label>
                <input id="recoveryEmail" name="recoveryEmail" type="email" class="input" required value="{{ old('recoveryEmail') }}">
            </div>
            <button type="submit" class="btn btn-navy btn-sm">Request Recovery Token</button>
        </form>

        <form method="POST" action="{{ route('recovery.confirm') }}">
            @csrf
            <div class="form-field">
                <label class="form-label" for="confirmEmail">Step 2: Confirm Administrator Email</label>
                <input id="confirmEmail" name="confirmEmail" type="email" class="input" required value="{{ old('confirmEmail') }}">
            </div>
            <div class="form-field">
                <label class="form-label" for="recoveryToken">Recovery Token</label>
                <input id="recoveryToken" name="recoveryToken" type="text" class="input" required>
            </div>
            <div class="form-field">
                <label class="form-label" for="recoveryNewPassword">New Password (min 12 chars)</label>
                <input id="recoveryNewPassword" name="newPassword" type="password" class="input" minlength="12" required>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Reset Password</button>
        </form>
    </div>
</div>
@endsection
