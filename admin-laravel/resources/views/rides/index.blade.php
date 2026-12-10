@extends('layouts.app')

@section('title', ($liveOnly ? 'Live Rides & Dispatch' : 'Ride History Ledger') . ' — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">{{ $liveOnly ? 'Live Rides & Dispatch Monitor' : 'Ride History Ledger' }}</h1>
        <p class="page-subtitle">{{ $liveOnly ? 'Active & searching rides synchronized via Socket.IO' : 'All rides with OTP protection and full timeline audit' }}</p>
    </div>
    <a href="{{ request()->fullUrl() }}" class="btn btn-navy btn-sm">Refresh</a>
</div>

@if ($liveOnly)
<div class="card">
    <h3 class="card-title">Live Dispatch Map Overview ({{ count($items) }} active rides · {{ count($onlineDrivers) }} online drivers)</h3>
    <svg viewBox="0 0 600 180" style="width:100%;height:180px;background:var(--surface-alt);border-radius:8px;border:1px solid var(--border);">
        <text x="14" y="22" font-size="11" fill="var(--text-muted)">Bhutan & Regional Telemetry Overlay (GeoJSON [lng, lat])</text>
        @foreach ($onlineDrivers as $idx => $d)
            @php
                $lng = $d['currentLocation']['coordinates'][0] ?? 89.6393;
                $lat = $d['currentLocation']['coordinates'][1] ?? 27.4728;
                $x = min(580, max(20, 300 + ($lng - 89.6393) * 800 + ($idx % 5) * 14));
                $y = min(160, max(30, 95 - ($lat - 27.4728) * 800));
            @endphp
            <g>
                <circle cx="{{ round($x, 1) }}" cy="{{ round($y, 1) }}" r="6" fill="#087A3E" />
                <title>{{ $d['fullName'] ?? 'Driver' }} ({{ number_format($lat, 4) }}, {{ number_format($lng, 4) }})</title>
            </g>
        @endforeach
        @foreach ($items as $idx => $r)
            @php
                $lng = $r['pickup']['location']['coordinates'][0] ?? 89.635;
                $lat = $r['pickup']['location']['coordinates'][1] ?? 27.475;
                $x = min(580, max(20, 300 + ($lng - 89.6393) * 800 + $idx * 10));
                $y = min(160, max(30, 95 - ($lat - 27.4728) * 800));
            @endphp
            <g>
                <rect x="{{ round($x - 5, 1) }}" y="{{ round($y - 5, 1) }}" width="10" height="10" rx="2" fill="#0B2B57" />
                <title>{{ $r['rideNumber'] ?? '' }} — {{ $r['statusName'] ?? '' }}</title>
            </g>
        @endforeach
    </svg>
</div>
@endif

<div class="card">
    <form method="GET" action="{{ $liveOnly ? route('live-rides') : route('rides.index') }}" class="toolbar">
        <select name="statusCode" class="select" style="max-width:190px;">
            <option value="">All Status Codes</option>
            @foreach ([12 => '12 — Searching', 14 => '14 — Accepted', 15 => '15 — Driver Arrived', 16 => '16 — Ongoing', 18 => '18 — Completed', 10 => '10 — Canceled (Rider)', 11 => '11 — Canceled (Driver)', 20 => '20 — No Driver'] as $code => $label)
                <option value="{{ $code }}" @selected($statusCode === (string) $code)>{{ $label }}</option>
            @endforeach
        </select>
        <input name="regionSlug" class="input" style="max-width:190px;" placeholder="Region slug (thimphu)" value="{{ $regionSlug }}">
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state message="No rides matched your filter." />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Ride #</th>
                        <th>Category</th>
                        <th>Route</th>
                        <th>Fare</th>
                        <th>Status</th>
                        <th>Created</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($items as $r)
                        @php $id = $r['_id'] ?? $r['id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $r['rideNumber'] ?? $id }}</strong></td>
                            <td>{{ $r['vehicleCategorySlug'] ?? '—' }}</td>
                            <td style="font-size:12px;">{{ $r['pickup']['address'] ?? '—' }} → {{ $r['destination']['address'] ?? '—' }}</td>
                            <td>{{ \App\Support\Format::money($r['finalFareMinor'] ?? $r['estimatedFareMinor'] ?? 0, $r['currencyCode'] ?? 'BTN') }}</td>
                            <td><x-badge :status="$r['statusName'] ?? \App\Support\Format::rideStatusLabel($r['statusCode'] ?? null)" /></td>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($r['createdAt'] ?? null) }}</td>
                            <td style="display:flex;gap:6px;flex-wrap:wrap;">
                                <a href="{{ request()->fullUrlWithQuery(['inspect' => $id]) }}" class="btn btn-sm btn-navy">Timeline</a>
                                @if (in_array((int) ($r['statusCode'] ?? 0), [12, 13, 14, 15, 16], true) && \App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
                                    <form method="POST" action="{{ route('rides.cancel', $id) }}" data-confirm="Confirm operations ride cancellation? Any wallet hold will be released atomically." style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="reason" value="Operations cancellation">
                                        <button type="submit" class="btn btn-sm btn-danger">Cancel</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        @if (!$liveOnly)
            <x-pagination :page="$page" :limit="$limit" :total="$total" />
        @endif
    @endif
</div>

@if ($detail)
<div id="ride-detail-modal" class="modal-backdrop open">
    <div class="modal-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Ride Detail: {{ $detail['rideNumber'] ?? '' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>
        <p><strong>Status:</strong> <x-badge :status="$detail['statusName'] ?? ''" /> · <strong>Fare:</strong> {{ \App\Support\Format::money($detail['finalFareMinor'] ?? 0, $detail['currencyCode'] ?? 'BTN') }}</p>
        <p><strong>Pickup:</strong> {{ $detail['pickup']['address'] ?? '—' }} → <strong>Drop:</strong> {{ $detail['destination']['address'] ?? '—' }}</p>

        @if (in_array((int) ($detail['statusCode'] ?? 0), [12, 13, 14, 15], true) && \App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
            <div class="card" style="padding:12px;">
                <form method="POST" action="{{ route('rides.reassign', $detail['_id'] ?? $detail['id']) }}">
                    @csrf
                    <label class="form-label">Reassign Ride to Eligible Online Driver</label>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <select name="driverId" class="select" required style="flex:1;min-width:220px;">
                            <option value="">Select Online Driver...</option>
                            @foreach ($onlineDrivers as $d)
                                <option value="{{ $d['_id'] }}">{{ $d['fullName'] ?? '' }} ({{ $d['serviceRegionSlug'] ?? '' }})</option>
                            @endforeach
                        </select>
                        <button type="submit" class="btn btn-primary btn-sm">Reassign</button>
                    </div>
                </form>
            </div>
        @endif

        <h4>State Events Timeline</h4>
        <ul style="font-size:12.5px;">
            @foreach ($detail['events'] ?? [] as $ev)
                <li>#{{ $ev['sequenceNumber'] ?? '' }}: {{ $ev['fromStatusCode'] ?? 'init' }} → {{ $ev['toStatusCode'] ?? '' }} ({{ $ev['actorType'] ?? '' }}) at {{ \App\Support\Format::date($ev['createdAt'] ?? null) }}</li>
            @endforeach
        </ul>

        <h4>Dispatch Offers ({{ count($detail['offers'] ?? []) }})</h4>
        <ul style="font-size:12.5px;">
            @foreach ($detail['offers'] ?? [] as $o)
                <li>Driver {{ $o['driverId'] ?? '' }} — Wave {{ $o['waveNumber'] ?? '' }} — <x-badge :status="$o['offerStatus'] ?? ''" /></li>
            @endforeach
        </ul>
    </div>
</div>
@endif
@endsection
