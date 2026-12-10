@extends('layouts.app')

@section('title', 'Versioned Pricing Engine — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Versioned Pricing Engine</h1>
        <p class="page-subtitle">Publish tariff versions with minor-unit rates & preview server fare calculation</p>
    </div>
</div>

<div class="grid-2">
    <div>
        @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <div class="card">
            <h3 class="card-title">Publish New Tariff Version</h3>
            <form method="POST" action="{{ route('pricing.publish') }}">
                @csrf
                <div class="grid-2">
                    <div class="form-field"><label class="form-label">Region Slug</label><input name="regionSlug" class="input" value="{{ old('regionSlug', 'thimphu') }}" required></div>
                    <div class="form-field"><label class="form-label">Vehicle Category</label><input name="vehicleCategorySlug" class="input" value="{{ old('vehicleCategorySlug', 'laso-mini') }}" required></div>
                    <div class="form-field"><label class="form-label">Ride Type (10/11/12/20)</label><input name="rideType" type="number" class="input" value="{{ old('rideType', 10) }}" required></div>
                    <div class="form-field"><label class="form-label">Base Fare (Minor)</label><input name="baseFareMinor" type="number" class="input" value="{{ old('baseFareMinor', 5000) }}" required></div>
                    <div class="form-field"><label class="form-label">Per Km (Minor)</label><input name="perKmMinor" type="number" class="input" value="{{ old('perKmMinor', 2200) }}" required></div>
                    <div class="form-field"><label class="form-label">Per Min (Minor)</label><input name="perMinMinor" type="number" class="input" value="{{ old('perMinMinor', 200) }}" required></div>
                    <div class="form-field"><label class="form-label">Minimum Fare (Minor)</label><input name="minimumFareMinor" type="number" class="input" value="{{ old('minimumFareMinor', 6000) }}" required></div>
                    <div class="form-field"><label class="form-label">Commission (bps, 1500=15%)</label><input name="commissionBps" type="number" class="input" value="{{ old('commissionBps', 1500) }}" required></div>
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Publish Tariff Version</button>
            </form>
        </div>
        @endif

        <div class="card">
            <h3 class="card-title">Fare Preview Simulator</h3>
            <form method="GET" action="{{ route('pricing.index') }}" class="toolbar">
                <input type="hidden" name="region" value="{{ $regionFilter }}">
                <input name="previewRegion" class="input" style="width:120px;" value="{{ request('previewRegion', 'thimphu') }}" placeholder="Region">
                <input name="previewVehicle" class="input" style="width:125px;" value="{{ request('previewVehicle', 'laso-mini') }}" placeholder="Category">
                <input name="previewKm" type="number" step="0.5" class="input" style="width:85px;" value="{{ request('previewKm', '5') }}" placeholder="Km">
                <input name="previewMin" type="number" class="input" style="width:85px;" value="{{ request('previewMin', '12') }}" placeholder="Min">
                <button type="submit" class="btn btn-navy btn-sm">Preview Fare</button>
            </form>
            @if ($farePreview)
                <div style="font-size:13px;background:var(--surface-alt);padding:10px;border-radius:8px;">
                    <strong>Estimated Total:</strong> {{ \App\Support\Format::money($farePreview['totalFareMinor'] ?? $farePreview['estimatedFareMinor'] ?? 0, $farePreview['currencyCode'] ?? 'BTN') }} ·
                    Base: {{ \App\Support\Format::money($farePreview['baseFareMinor'] ?? 0, $farePreview['currencyCode'] ?? 'BTN') }} ·
                    Distance: {{ \App\Support\Format::money($farePreview['distanceFareMinor'] ?? 0, $farePreview['currencyCode'] ?? 'BTN') }}
                </div>
            @endif
        </div>
    </div>

    <div class="card">
        <h3 class="card-title">Published Pricing Rules ({{ count($rules) }})</h3>
        <form method="GET" action="{{ route('pricing.index') }}" class="toolbar">
            <input name="region" class="input" style="max-width:210px;" placeholder="Filter by region slug" value="{{ $regionFilter }}">
            <button type="submit" class="btn btn-sm">Filter</button>
        </form>
        @if ($rules === [])
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Region / Cat</th><th>Ver</th><th>Base / Km</th><th>Min / Comm</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        @foreach ($rules as $r)
                            @php $cur = $r['currencyCode'] ?? 'BTN'; @endphp
                            <tr>
                                <td>{{ $r['regionSlug'] ?? '' }} · {{ $r['vehicleCategorySlug'] ?? '' }} (RT {{ $r['rideType'] ?? '' }})</td>
                                <td>v{{ $r['version'] ?? 1 }}</td>
                                <td>{{ \App\Support\Format::money($r['baseFareMinor'] ?? 0, $cur) }} + {{ \App\Support\Format::money($r['perKmMinor'] ?? 0, $cur) }}/km</td>
                                <td>{{ \App\Support\Format::money($r['minimumFareMinor'] ?? 0, $cur) }} · {{ (($r['commissionBps'] ?? 0) / 100) }}%</td>
                                <td><x-badge :status="!empty($r['isActive']) ? 'active' : 'inactive'" /></td>
                                <td>
                                    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                        <form method="POST" action="{{ route('pricing.toggle', $r['_id']) }}" style="margin:0;">
                                            @csrf
                                            <input type="hidden" name="nextActive" value="{{ empty($r['isActive']) ? '1' : '0' }}">
                                            <button type="submit" class="btn btn-sm">{{ !empty($r['isActive']) ? 'Deactivate' : 'Activate' }}</button>
                                        </form>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>
</div>
@endsection
