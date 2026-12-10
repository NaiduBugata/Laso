@extends('layouts.app')

@section('title', $title . ' — LaSO Admin')

@section('content')
@php
    $activeCount = count(array_filter($plans, fn ($p) => !empty($p['isActive'])));
    $visibleCount = count(array_filter($plans, fn ($p) => !empty($p['appVisible'])));
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">{{ $title }}</h1>
        <p class="page-subtitle">Backend-computed plan validity & pricing (sandbox payments only until commercial gateway integration)</p>
    </div>
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <button type="button" class="btn btn-primary btn-sm" onclick="LasoAdmin.openModal('sub-plan-modal')">+ Add Plan</button>
    @endif
</div>

<div class="kpi-grid">
    <x-kpi-card label="Total Plans" :value="count($plans)" />
    <x-kpi-card label="Active Plans" :value="$activeCount" />
    <x-kpi-card label="Visible in App" :value="$visibleCount" />
</div>

@if ($plans === [])
    <div class="card"><x-empty-state /></div>
@else
    <div class="grid-2">
        @foreach ($plans as $p)
            <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                    <div>
                        <strong>{{ $p['name'] ?? '' }}</strong> <code style="font-size:11px;">{{ $p['code'] ?? '' }}</code>
                        <div style="font-size:12px;color:var(--text-muted);">{{ $p['durationDays'] ?? 30 }} days · {{ $p['subtitle'] ?? '' }}</div>
                    </div>
                    <x-badge :status="!empty($p['isActive']) ? 'active' : 'inactive'" />
                </div>
                <div style="font-size:18px;font-weight:700;margin-top:8px;">{{ \App\Support\Format::money($p['finalAmountMinor'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</div>
                <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">App Visible: {{ !empty($p['appVisible']) ? 'Yes' : 'Hidden' }} · Region: {{ $p['regionSlug'] ?? 'all' }}</div>

                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                <div style="display:flex;gap:6px;margin-top:10px;">
                    <form method="POST" action="{{ route('vehicles.subscriptions.upsert') }}" style="margin:0;">
                        @csrf
                        <input type="hidden" name="planCategory" value="{{ $category }}">
                        <input type="hidden" name="code" value="{{ $p['code'] ?? '' }}">
                        <input type="hidden" name="name" value="{{ $p['name'] ?? '' }}">
                        <input type="hidden" name="durationDays" value="{{ $p['durationDays'] ?? 30 }}">
                        <input type="hidden" name="baseAmountMinor" value="{{ $p['baseAmountMinor'] ?? 0 }}">
                        <input type="hidden" name="currencyCode" value="{{ $p['currencyCode'] ?? 'BTN' }}">
                        <input type="hidden" name="isActive" value="{{ empty($p['isActive']) ? '1' : '0' }}">
                        <input type="hidden" name="appVisible" value="{{ !empty($p['appVisible']) ? '1' : '0' }}">
                        <button type="submit" class="btn btn-sm">{{ !empty($p['isActive']) ? 'Deactivate' : 'Activate' }}</button>
                    </form>
                    <form method="POST" action="{{ route('vehicles.subscriptions.upsert') }}" style="margin:0;">
                        @csrf
                        <input type="hidden" name="planCategory" value="{{ $category }}">
                        <input type="hidden" name="code" value="{{ $p['code'] ?? '' }}">
                        <input type="hidden" name="name" value="{{ $p['name'] ?? '' }}">
                        <input type="hidden" name="durationDays" value="{{ $p['durationDays'] ?? 30 }}">
                        <input type="hidden" name="baseAmountMinor" value="{{ $p['baseAmountMinor'] ?? 0 }}">
                        <input type="hidden" name="currencyCode" value="{{ $p['currencyCode'] ?? 'BTN' }}">
                        <input type="hidden" name="isActive" value="{{ !empty($p['isActive']) ? '1' : '0' }}">
                        <input type="hidden" name="appVisible" value="{{ empty($p['appVisible']) ? '1' : '0' }}">
                        <button type="submit" class="btn btn-sm">{{ !empty($p['appVisible']) ? 'Hide in App' : 'Show in App' }}</button>
                    </form>
                </div>
                @endif
            </div>
        @endforeach
    </div>
@endif

<div id="sub-plan-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:520px;">
        <div class="modal-header">
            <h3 style="margin:0;">Create {{ $title }}</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('sub-plan-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('vehicles.subscriptions.upsert') }}">
            @csrf
            <input type="hidden" name="planCategory" value="{{ $category }}">
            <div class="grid-2">
                <div class="form-field"><label class="form-label">Plan Code</label><input name="code" class="input" required></div>
                <div class="form-field"><label class="form-label">Plan Name</label><input name="name" class="input" required></div>
            </div>
            <div class="grid-3">
                <div class="form-field"><label class="form-label">Duration (days)</label><input name="durationDays" type="number" class="input" value="30" required></div>
                <div class="form-field"><label class="form-label">Base Amount (minor)</label><input name="baseAmountMinor" type="number" class="input" value="25000" required></div>
                <div class="form-field"><label class="form-label">Currency</label><input name="currencyCode" class="input" value="BTN" required></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Plan</button>
        </form>
    </div>
</div>
@endsection
