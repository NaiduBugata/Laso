@extends('layouts.app')

@section('title', 'Daily Ride Reports — LaSO Admin')

@section('content')
@php
    $sum = $report['summary'] ?? [];
    $items = $report['items'] ?? [];
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">Daily Ride Reports</h1>
        <p class="page-subtitle">Server-paginated ride reports with clickable status filters, masked PII & CSV export</p>
    </div>
    <a href="{{ route('reports.daily-rides.export', request()->only(['cat', 'rideId', 'riderQuery', 'driverQuery', 'from', 'to', 'includeTest'])) }}" class="btn btn-navy btn-sm">
        Export CSV
    </a>
</div>

<div class="kpi-grid">
    <x-kpi-card label="All Rides" :value="$sum['totalAllStatuses'] ?? 0" :active="$category === 'all'" :href="request()->fullUrlWithQuery(['cat' => 'all', 'page' => 1])" />
    <x-kpi-card label="Completed (18)" :value="$sum['completed'] ?? 0" :active="$category === 'completed'" :href="request()->fullUrlWithQuery(['cat' => 'completed', 'page' => 1])" />
    <x-kpi-card label="Ongoing (16)" :value="$sum['ongoing'] ?? 0" :active="$category === 'ongoing'" :href="request()->fullUrlWithQuery(['cat' => 'ongoing', 'page' => 1])" />
    <x-kpi-card label="Requested (12)" :value="$sum['requested'] ?? 0" :active="$category === 'requested'" :href="request()->fullUrlWithQuery(['cat' => 'requested', 'page' => 1])" />
    <x-kpi-card label="Accepted (14/15)" :value="$sum['accepted'] ?? 0" :active="$category === 'accepted'" :href="request()->fullUrlWithQuery(['cat' => 'accepted', 'page' => 1])" />
    <x-kpi-card label="User Cancelled (10)" :value="$sum['userCancelled'] ?? 0" :active="$category === 'user_cancelled'" :href="request()->fullUrlWithQuery(['cat' => 'user_cancelled', 'page' => 1])" />
    <x-kpi-card label="Driver Cancelled (11)" :value="$sum['driverCancelled'] ?? 0" :active="$category === 'driver_cancelled'" :href="request()->fullUrlWithQuery(['cat' => 'driver_cancelled', 'page' => 1])" />
    <x-kpi-card label="No Driver (20)" :value="$sum['noDriver'] ?? 0" :active="$category === 'no_driver'" :href="request()->fullUrlWithQuery(['cat' => 'no_driver', 'page' => 1])" />
</div>

<div class="card">
    <form method="GET" action="{{ route('reports.daily-rides') }}" class="toolbar">
        <input type="hidden" name="cat" value="{{ $category }}">
        <input name="rideId" class="input" style="width:165px;" placeholder="Ride ID / LASO-..." value="{{ $rideId }}">
        <input name="riderQuery" class="input" style="width:165px;" placeholder="Rider name / ID / phone" value="{{ $riderQuery }}">
        <input name="driverQuery" class="input" style="width:165px;" placeholder="Driver name / ID / phone" value="{{ $driverQuery }}">
        <select name="vehicleCategorySlug" class="select" style="width:135px;">
            <option value="">All Segments</option>
            @foreach (['laso-bike' => 'Bike', 'laso-auto' => 'Auto', 'laso-mini' => 'Mini', 'laso-sedan' => 'Sedan', 'laso-suv' => 'SUV'] as $slug => $lbl)
                <option value="{{ $slug }}" @selected($vehicleCategorySlug === $slug)>{{ $lbl }}</option>
            @endforeach
        </select>
        <select name="paymentMethod" class="select" style="width:130px;">
            <option value="">All Payments</option>
            @foreach (['cash' => 'Cash', 'wallet' => 'Wallet', 'card' => 'Card'] as $pm => $lbl)
                <option value="{{ $pm }}" @selected($paymentMethod === $pm)>{{ $lbl }}</option>
            @endforeach
        </select>
        <input name="from" type="date" class="input" style="width:140px;" value="{{ $from }}" aria-label="Start date">
        <input name="to" type="date" class="input" style="width:140px;" value="{{ $to }}" aria-label="End date">
        <label style="font-size:12px;display:inline-flex;gap:5px;align-items:center;">
            <input type="checkbox" name="includeTest" value="1" @checked($includeTest)> Synthetic Rides
        </label>
        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
        <a href="{{ route('reports.daily-rides') }}" class="btn btn-sm">Reset</a>
    </form>
    <div style="font-size:11px;color:var(--text-muted);">
        Summary scope: counts above reflect all ride statuses matching non-status filters (OTPs are never exposed).
    </div>
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Ride ID & Status</th>
                        <th>Pickup & Destination</th>
                        <th>Distance / Time</th>
                        <th>Rider</th>
                        <th>Driver</th>
                        <th>Vehicle</th>
                        <th>Fare & Payment</th>
                        <th>Timestamps</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($items as $r)
                        @php $rid = $r['id'] ?? $r['_id'] ?? ''; @endphp
                        <tr>
                            <td>
                                <strong>{{ $r['rideNumber'] ?? $rid }}</strong>
                                <div style="font-size:11px;color:var(--text-muted);">{{ $r['publicId'] ?? '' }}</div>
                                <div style="margin-top:4px;"><x-badge :status="$r['statusName'] ?? ''" /></div>
                            </td>
                            <td style="min-width:200px;font-size:12px;">
                                <div><span style="color:#087A3E;font-weight:700;">●</span> {{ $r['pickup']['address'] ?? '—' }}</div>
                                <div style="margin-top:3px;"><span style="color:#B42318;font-weight:700;">●</span> {{ $r['destination']['address'] ?? '—' }}</div>
                            </td>
                            <td style="font-size:12px;">
                                <div>{{ number_format((($r['actualDistanceMeters'] ?? $r['estimatedDistanceMeters'] ?? 0)) / 1000, 2) }} km</div>
                                <div style="color:var(--text-muted);">{{ round((($r['actualDurationSeconds'] ?? $r['estimatedDurationSeconds'] ?? 0)) / 60) }} min</div>
                            </td>
                            <td style="font-size:12px;">
                                @if (!empty($r['rider']))
                                    <div><strong>{{ $r['rider']['fullName'] ?? '—' }}</strong></div>
                                    <div style="color:var(--text-muted);">{{ $r['rider']['phoneMasked'] ?? '' }}</div>
                                @else — @endif
                            </td>
                            <td style="font-size:12px;">
                                @if (!empty($r['driver']))
                                    <div><strong>{{ $r['driver']['fullName'] ?? '—' }}</strong> ({{ $r['driver']['ratingAvg'] ?? 5 }}★)</div>
                                    <div style="color:var(--text-muted);">{{ $r['driver']['phoneMasked'] ?? '' }}</div>
                                @else
                                    <span style="color:var(--text-muted);">Not Assigned</span>
                                @endif
                            </td>
                            <td style="font-size:12px;">
                                <div>{{ $r['vehicleCategorySlug'] ?? '—' }}</div>
                                <div style="color:var(--text-muted);">{{ !empty($r['vehicle']) ? (($r['vehicle']['makeModel'] ?? '') . ' · ' . ($r['vehicle']['plateNumber'] ?? '')) : '—' }}</div>
                            </td>
                            <td style="font-size:12px;">
                                <div><strong>{{ \App\Support\Format::money($r['finalFareMinor'] ?? 0, $r['currencyCode'] ?? 'BTN') }}</strong></div>
                                <div style="color:var(--text-muted);">Fee {{ \App\Support\Format::money($r['platformFeeMinor'] ?? 0, $r['currencyCode'] ?? 'BTN') }} · {{ $r['paymentMethod'] ?? 'cash' }}/{{ $r['paymentStatus'] ?? 'pending' }}</div>
                            </td>
                            <td style="font-size:11px;">
                                <div>Req: {{ \App\Support\Format::date($r['requestedAt'] ?? null) }}</div>
                                @if (!empty($r['completedAt']))<div>Done: {{ \App\Support\Format::date($r['completedAt']) }}</div>@endif
                                @if (!empty($r['canceledAt']))<div>Cancel: {{ \App\Support\Format::date($r['canceledAt']) }}</div>@endif
                            </td>
                            <td>
                                <a href="{{ request()->fullUrlWithQuery(['inspect' => $rid]) }}" class="btn btn-sm btn-navy">View Ride</a>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$report['page'] ?? 1" :limit="$report['limit'] ?? 15" :total="$report['total'] ?? 0" />
    @endif
</div>

@if ($detail)
<div class="drawer-backdrop open">
    <div class="drawer-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Ride {{ $detail['rideNumber'] ?? '' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>
        <p><strong>Status:</strong> <x-badge :status="$detail['statusName'] ?? ''" /> (Code {{ $detail['statusCode'] ?? '' }})</p>
        <p><strong>Pickup:</strong> {{ $detail['pickup']['address'] ?? '—' }}</p>
        <p><strong>Destination:</strong> {{ $detail['destination']['address'] ?? '—' }}</p>
        <p><strong>Fare:</strong> {{ \App\Support\Format::money($detail['finalFareMinor'] ?? 0, $detail['currencyCode'] ?? 'BTN') }} (Commission: {{ \App\Support\Format::money($detail['platformFeeMinor'] ?? 0, $detail['currencyCode'] ?? 'BTN') }})</p>
        <p><strong>Polyline:</strong> <code style="word-break:break-all;font-size:11px;">{{ $detail['encodedPolyline'] ?? 'N/A' }}</code></p>

        <h4>State Timeline</h4>
        <ul style="font-size:12.5px;">
            @foreach ($detail['events'] ?? [] as $ev)
                <li>{{ $ev['fromStatusCode'] ?? 'init' }} → {{ $ev['toStatusCode'] ?? '' }} ({{ $ev['actorType'] ?? '' }}) · {{ \App\Support\Format::date($ev['createdAt'] ?? null) }}</li>
            @endforeach
        </ul>

        @if (in_array((int) ($detail['statusCode'] ?? 0), [12, 14, 15, 16], true) && \App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
            <div class="card" style="margin-top:14px;">
                <form method="POST" action="{{ route('rides.cancel', $detail['_id'] ?? $detail['id']) }}">
                    @csrf
                    <div class="form-field">
                        <label class="form-label">Authorized Cancellation Reason</label>
                        <input name="reason" class="input" value="ADMIN_INTERVENTION" required>
                    </div>
                    <button type="submit" class="btn btn-danger btn-sm">Cancel Ride (Audited)</button>
                </form>
            </div>
        @endif
    </div>
</div>
@endif
@endsection
