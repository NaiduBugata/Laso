@extends('layouts.app')

@section('title', 'Rewards & Ride Pass — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Rewards, Referrals & Ride Pass</h1>
        <p class="page-subtitle">Manage Ride Pass plans, active subscriptions, referrals and LaSO Coins ledger</p>
    </div>
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Upsert Ride Pass Plan</h3>
        @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <form method="POST" action="{{ route('rewards.pass-plans.upsert') }}">
            @csrf
            <div class="form-field"><label class="form-label">Plan Slug / Code</label><input name="slug" class="input" value="{{ old('slug', 'monthly-saver') }}" required></div>
            <div class="form-field"><label class="form-label">Plan Name</label><input name="name" class="input" value="{{ old('name', 'LaSO Monthly Saver') }}" required></div>
            <div class="form-field"><label class="form-label">Price (Minor Units)</label><input name="priceMinor" type="number" class="input" value="{{ old('priceMinor', 19900) }}" required></div>
            <button type="submit" class="btn btn-primary btn-sm">Save Plan</button>
        </form>
        @endif

        <h4>Plans ({{ count($data['plans'] ?? []) }})</h4>
        <ul style="font-size:12.5px;">
            @foreach ($data['plans'] ?? [] as $pl)
                <li><strong>{{ $pl['planCode'] ?? '' }}</strong> — {{ \App\Support\Format::money($pl['priceMinor'] ?? 0, $pl['currencyCode'] ?? 'BTN') }} · {{ $pl['ridesIncluded'] ?? $pl['ridesQuota'] ?? 0 }} rides</li>
            @endforeach
        </ul>
    </div>

    <div class="card">
        <h3 class="card-title">Referrals & Active Passes</h3>
        <p>Active Subscriptions: <strong>{{ count($data['activePasses'] ?? []) }}</strong> · Referral Records: <strong>{{ count($data['referrals'] ?? []) }}</strong></p>

        <h4>Recent Coin / Reward Ledger</h4>
        @if (empty($data['rewardTransactions']))
            <x-empty-state message="No reward transactions recorded yet." />
        @else
            <ul style="font-size:12.5px;">
                @foreach (array_slice($data['rewardTransactions'], 0, 12) as $rt)
                    <li>{{ $rt['sourceType'] ?? '' }} · {{ ($rt['coinsDelta'] ?? 0) > 0 ? '+' . $rt['coinsDelta'] : ($rt['coinsDelta'] ?? 0) }} coins — {{ $rt['note'] ?? '' }}</li>
                @endforeach
            </ul>
        @endif
    </div>
</div>
@endsection
