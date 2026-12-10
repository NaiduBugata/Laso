@extends('layouts.app')

@section('title', 'Operations Dashboard — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Operations Dashboard</h1>
        <p class="page-subtitle">Live MongoDB aggregates across Rides, Riders, Fleet, Logistics & Currency-Separated Revenue</p>
    </div>

    <form method="GET" action="{{ route('dashboard') }}" class="toolbar" style="margin:0;">
        <select name="preset" class="select" style="width:135px;" aria-label="Date preset">
            @foreach (['today' => 'Today', 'yesterday' => 'Yesterday', '7d' => 'Last 7 days', '30d' => 'Last 30 days', '90d' => 'Last 90 days'] as $val => $label)
                <option value="{{ $val }}" @selected($preset === $val)>{{ $label }}</option>
            @endforeach
        </select>

        <select name="countryCode" class="select" style="width:130px;" aria-label="Country filter">
            <option value="">All Countries</option>
            <option value="BT" @selected($countryCode === 'BT')>Bhutan (BT)</option>
            <option value="IN" @selected($countryCode === 'IN')>India (IN)</option>
        </select>

        <select name="regionSlug" class="select" style="width:155px;" aria-label="Region filter">
            <option value="">All Regions</option>
            @foreach ($regions as $r)
                <option value="{{ $r['slug'] ?? '' }}" @selected($regionSlug === ($r['slug'] ?? ''))>{{ $r['name'] ?? $r['slug'] ?? '' }}</option>
            @endforeach
        </select>

        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--text-muted);">
            <input type="checkbox" name="includeTest" value="1" @checked($includeTest)>
            Include Synthetic
        </label>

        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
    </form>
</div>

@if ($overview)
    @php
        $rides = $overview['rides'] ?? [];
        $riders = $overview['riders'] ?? [];
        $drivers = $overview['drivers'] ?? [];
        $logistics = $overview['logistics'] ?? [];
        $ops = $overview['operations'] ?? [];
        $financials = $overview['financialsByCurrency'] ?? [];
        $pendingPayoutsCount = array_sum(array_map(fn ($c) => (int) ($c['pendingPayoutsCount'] ?? 0), $financials));
        $liveRidesCount = (int) ($rides['ongoing'] ?? 0) + (int) ($rides['accepted'] ?? 0) + (int) ($rides['requested'] ?? 0);
        $activeParcelsCount = (int) ($logistics['searching'] ?? 0) + (int) ($logistics['inTransit'] ?? 0);
        $trends = $overview['dailyTrends'] ?? [];
    @endphp

    {{-- Quick Actions Strip --}}
    <div class="card" style="padding:10px 14px;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <a href="{{ route('kyc.index') }}" class="btn btn-sm btn-navy">Pending KYC ({{ $drivers['pendingKyc'] ?? 0 }})</a>
                <a href="{{ route('vehicles.index') }}" class="btn btn-sm">Vehicle Approvals ({{ $drivers['pendingVehicles'] ?? 0 }})</a>
                <a href="{{ route('live-rides') }}" class="btn btn-sm">Live Rides ({{ $liveRidesCount }})</a>
                <a href="{{ route('parcels.index') }}" class="btn btn-sm">Active Deliveries ({{ $activeParcelsCount }})</a>
                <a href="{{ route('payouts.index') }}" class="btn btn-sm">Payout Queue ({{ $pendingPayoutsCount }})</a>
                <a href="{{ route('support.index') }}" class="btn btn-sm">Support Tickets ({{ $ops['pendingTickets'] ?? 0 }})</a>
                <a href="{{ route('safety.index') }}" class="btn btn-sm btn-danger">SOS Alerts ({{ $ops['activeSos'] ?? 0 }})</a>
            </div>
            <span style="font-size:11px;color:var(--text-muted);">{{ $overview['scopeNote'] ?? '' }}</span>
        </div>
    </div>

    {{-- Ride Summary --}}
    <h2 style="margin:12px 0 8px;font-size:14px;font-weight:700;">Ride Summary</h2>
    <div class="kpi-grid">
        <x-kpi-card label="Total Requests" :value="$rides['total'] ?? 0" :href="route('reports.daily-rides')" />
        <x-kpi-card label="Completed Rides" :value="$rides['completed'] ?? 0" :foot="($rides['completionRate'] ?? 0) . '% completion'" :href="route('reports.daily-rides', ['cat' => 'completed'])" />
        <x-kpi-card label="Ongoing Rides" :value="$rides['ongoing'] ?? 0" :href="route('reports.daily-rides', ['cat' => 'ongoing'])" />
        <x-kpi-card label="Requested / Searching" :value="$rides['requested'] ?? 0" :href="route('reports.daily-rides', ['cat' => 'requested'])" />
        <x-kpi-card label="Accepted / Arrived" :value="$rides['accepted'] ?? 0" :href="route('reports.daily-rides', ['cat' => 'accepted'])" />
        <x-kpi-card label="Cancelled" :value="$rides['cancelled'] ?? 0" :foot="($rides['cancellationRate'] ?? 0) . '% cancel · ' . ($rides['noDriver'] ?? 0) . ' no-driver'" :href="route('reports.daily-rides', ['cat' => 'cancelled'])" />
    </div>

    {{-- Rider / Driver / Logistics Summaries --}}
    <div class="grid-3">
        <div class="card">
            <h3 class="card-title">Rider Summary</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;">
                <div>Total Registered: <strong>{{ $riders['total'] ?? 0 }}</strong></div>
                <div>Active Riders: <strong>{{ $riders['active'] ?? 0 }}</strong></div>
                <div>Blocked: <strong>{{ $riders['blocked'] ?? 0 }}</strong></div>
                <div>Repeat Customers: <strong>{{ $riders['repeatCustomers'] ?? 0 }}</strong></div>
                <div>Joined Today: <strong>{{ $riders['joinedToday'] ?? 0 }}</strong></div>
                <div>Joined 7d: <strong>{{ $riders['joinedWeek'] ?? 0 }}</strong></div>
            </div>
        </div>

        <div class="card">
            <h3 class="card-title">Driver Summary</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;">
                <div>Total Drivers: <strong>{{ $drivers['total'] ?? 0 }}</strong></div>
                <div>Approved KYC: <strong>{{ $drivers['approved'] ?? 0 }}</strong></div>
                <div>Pending KYC: <strong>{{ $drivers['pendingKyc'] ?? 0 }}</strong></div>
                <div>Rejected: <strong>{{ $drivers['rejected'] ?? 0 }}</strong></div>
                <div>Online / Available: <strong>{{ $drivers['online'] ?? 0 }} / {{ $drivers['available'] ?? 0 }}</strong></div>
                <div>On Trip / Pend Veh: <strong>{{ $drivers['onTrip'] ?? 0 }} / {{ $drivers['pendingVehicles'] ?? 0 }}</strong></div>
            </div>
        </div>

        <div class="card">
            <h3 class="card-title">Parcel & Logistics Summary</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;">
                <div>Total Shipments: <strong>{{ $logistics['total'] ?? 0 }}</strong></div>
                <div>Delivered: <strong>{{ $logistics['delivered'] ?? 0 }}</strong></div>
                <div>Searching / Matched: <strong>{{ $logistics['searching'] ?? 0 }} / {{ $logistics['assigned'] ?? 0 }}</strong></div>
                <div>Picked Up / Transit: <strong>{{ $logistics['pickedUp'] ?? 0 }} / {{ $logistics['inTransit'] ?? 0 }}</strong></div>
                <div>Cancelled: <strong>{{ $logistics['cancelled'] ?? 0 }}</strong></div>
                <div>Pending Claims: <strong>{{ $logistics['pendingClaims'] ?? 0 }}</strong></div>
            </div>
        </div>
    </div>

    {{-- Currency-Separated Financials --}}
    <div class="card">
        <h3 class="card-title">Financial Summary by Currency (Zero Unconverted Cross-Currency Mixing)</h3>
        @if ($financials === [])
            <x-empty-state message="No completed ride revenue in this filter window." />
        @else
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Currency</th>
                            <th>Gross Booking</th>
                            <th>Platform Commission</th>
                            <th>Driver Earnings</th>
                            <th>Parcel Revenue</th>
                            <th>Subscriptions</th>
                            <th>Ads</th>
                            <th>Refunds</th>
                            <th>Pending Payouts</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($financials as $c)
                            @php $cur = $c['currencyCode'] ?? 'BTN'; @endphp
                            <tr>
                                <td><strong>{{ $cur }}</strong></td>
                                <td>{{ \App\Support\Format::money($c['grossBookingMinor'] ?? 0, $cur) }}</td>
                                <td style="color:var(--green);font-weight:600;">{{ \App\Support\Format::money($c['platformCommissionMinor'] ?? 0, $cur) }}</td>
                                <td>{{ \App\Support\Format::money($c['driverEarningsMinor'] ?? 0, $cur) }}</td>
                                <td>{{ \App\Support\Format::money($c['parcelRevenueMinor'] ?? 0, $cur) }}</td>
                                <td>{{ \App\Support\Format::money($c['subscriptionRevenueMinor'] ?? 0, $cur) }}</td>
                                <td>{{ \App\Support\Format::money($c['advertisementRevenueMinor'] ?? 0, $cur) }}</td>
                                <td style="color:var(--danger);">{{ \App\Support\Format::money($c['refundsMinor'] ?? 0, $cur) }}</td>
                                <td>{{ $c['pendingPayoutsCount'] ?? 0 }} ({{ \App\Support\Format::money($c['pendingPayoutsMinor'] ?? 0, $cur) }})</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>

    {{-- 14-Day Chart.js + Live Socket.IO Feed --}}
    <div class="grid-2">
        <div class="card">
            <h3 class="card-title">14-Day Completed vs Cancelled Ride Trends</h3>
            <div style="height:240px;">
                <canvas id="dashboard-trends-chart"></canvas>
            </div>
        </div>

        <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <h3 class="card-title" style="margin:0;">Live Socket.IO Activity</h3>
                <span style="font-size:11px;color:var(--text-muted);">Room: admin:ops</span>
            </div>
            <div id="live-socket-feed-empty" class="empty-state" style="padding:18px;">
                Waiting for live ride, driver location, KYC, or parcel updates.
            </div>
            <div class="table-wrap" style="max-height:220px;overflow-y:auto;">
                <table>
                    <thead><tr><th>Event</th><th>Summary</th><th>Time</th></tr></thead>
                    <tbody id="live-socket-feed-body"></tbody>
                </table>
            </div>
        </div>
    </div>
@endif
@endsection

@push('scripts')
@if (!empty($trends))
<script>
document.addEventListener('DOMContentLoaded', function () {
    var trends = @json($trends);
    LasoAdmin.renderBarChart(
        'dashboard-trends-chart',
        trends.map(function (t) { return t.date; }),
        [
            { label: 'Completed', data: trends.map(function (t) { return t.completed || 0; }), backgroundColor: '#087A3E' },
            { label: 'Cancelled', data: trends.map(function (t) { return t.cancelled || 0; }), backgroundColor: '#B42318' }
        ]
    );
});
</script>
@endif
@endpush
