@extends('layouts.app')

@section('title', 'Customer Retention & Demand — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Customer Retention & Demand Analytics</h1>
        <p class="page-subtitle">Explicit sample-aware retention rates, regional hotspots & hourly booking distribution</p>
    </div>
    <form method="GET" action="{{ route('analytics.retention') }}">
        <select name="preset" class="select" style="width:155px;" onchange="this.form.submit()">
            @foreach (['7d' => 'Last 7 days', '30d' => 'Last 30 days', '90d' => 'Last 90 days'] as $val => $lbl)
                <option value="{{ $val }}" @selected($preset === $val)>{{ $lbl }}</option>
            @endforeach
        </select>
    </form>
</div>

@if ($data)
@php $sum = $data['summary'] ?? []; @endphp
<div class="card" style="padding:10px 14px;font-size:12px;color:var(--text-muted);">
    <strong>Definition:</strong> {{ $data['metricDefinition'] ?? '' }}
    @if (empty($data['sampleSufficient']))
        <span class="badge badge-warning" style="margin-left:8px;">Low Sample Size (&lt;5 unique customers)</span>
    @endif
</div>

<div class="kpi-grid">
    <x-kpi-card label="Total Requests" :value="$sum['totalRides'] ?? 0" />
    <x-kpi-card label="Unique Customers" :value="$sum['uniqueCustomers'] ?? 0" />
    <x-kpi-card label="Repeat Customers (>=2)" :value="$sum['repeatCustomers'] ?? 0" />
    <x-kpi-card label="Repeat Rate" :value="($sum['repeatRatePct'] ?? 0) . '%'" :foot="'Avg ' . ($sum['avgBookingsPerCustomer'] ?? 0) . ' / customer'" />
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Peak Booking Hours (Asia/Thimphu)</h3>
        <div style="height:230px;"><canvas id="retention-hourly-chart"></canvas></div>
    </div>

    <div class="card">
        <h3 class="card-title">Top Service Regions</h3>
        @if (empty($data['topRegions']))
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Region</th><th>Total Bookings</th></tr></thead>
                    <tbody>
                        @foreach ($data['topRegions'] as $r)
                            <tr><td>{{ $r['regionSlug'] ?? '' }}</td><td><strong>{{ $r['bookings'] ?? 0 }}</strong></td></tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>
</div>
@endif
@endsection

@push('scripts')
@if (!empty($data['hourlyDemand']))
<script>
document.addEventListener('DOMContentLoaded', function () {
    var hourly = @json($data['hourlyDemand']);
    LasoAdmin.renderBarChart(
        'retention-hourly-chart',
        hourly.map(function (h) { return String(h.hour); }),
        [{ label: 'Bookings', data: hourly.map(function (h) { return h.bookings || 0; }), backgroundColor: '#0B2B57' }]
    );
});
</script>
@endif
@endpush
