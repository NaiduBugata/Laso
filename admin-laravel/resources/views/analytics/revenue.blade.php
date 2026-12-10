@extends('layouts.app')

@section('title', 'Revenue Analytics & Forecasting — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Revenue Analytics & Forecasting</h1>
        <p class="page-subtitle">Multi-currency recognized platform revenue and transparent month-end projections</p>
    </div>
    <form method="GET" action="{{ route('analytics.revenue') }}" style="display:flex;gap:8px;align-items:center;">
        <label style="font-size:12px;display:inline-flex;gap:5px;align-items:center;">
            <input type="checkbox" name="includeSandbox" value="1" @checked($includeSandbox) onchange="this.form.submit()"> Include Sandbox Payments
        </label>
    </form>
</div>

@if ($data)
<div class="card" style="padding:10px 14px;font-size:12px;color:var(--text-muted);">
    {{ $data['disclaimer'] ?? '' }}
</div>

@foreach ($data['byCurrency'] ?? [] as $c)
    @php $cur = $c['currencyCode'] ?? 'BTN'; @endphp
    <div class="kpi-grid">
        <x-kpi-card :label="'Today Gross (' . $cur . ')'" :value="\App\Support\Format::money($c['todayGrossMinor'] ?? 0, $cur)" />
        <x-kpi-card :label="'This Month Platform (' . $cur . ')'" :value="\App\Support\Format::money($c['thisMonthPlatformMinor'] ?? 0, $cur)" :foot="($c['thisMonthCount'] ?? 0) . ' rides'" />
        <x-kpi-card :label="'Month-End Estimate (' . $cur . ')'" :value="\App\Support\Format::money($c['projectedMonthEndPlatformMinor'] ?? 0, $cur)" foot="Linear elapsed-day projection" />
        <x-kpi-card :label="'Next Month Forecast (' . $cur . ')'"
                    :value="($c['nextMonthForecastStatus'] ?? '') === 'estimated' ? \App\Support\Format::money($c['nextMonthForecastMinor'] ?? 0, $cur) : ($c['nextMonthForecastStatus'] ?? 'insufficient_history')"
                    :foot="($c['nextMonthForecastStatus'] ?? '') === 'estimated' ? 'Trend estimate' : 'Requires >= 2 closed months'" />
    </div>
@endforeach

<div class="card">
    <h3 class="card-title">30-Day Daily Recognized Revenue vs Gross Booking</h3>
    <div style="height:245px;"><canvas id="revenue-daily-chart"></canvas></div>
</div>
@endif
@endsection

@push('scripts')
@if (!empty($data['dailySeries']))
<script>
document.addEventListener('DOMContentLoaded', function () {
    var series = @json($data['dailySeries']);
    LasoAdmin.renderBarChart(
        'revenue-daily-chart',
        series.map(function (d) { return d.day; }),
        [
            { label: 'Gross Fare', data: series.map(function (d) { return (d.grossMinor || 0) / 100; }), backgroundColor: '#0B2B57' },
            { label: 'Platform Fee', data: series.map(function (d) { return (d.platformMinor || 0) / 100; }), backgroundColor: '#087A3E' }
        ]
    );
});
</script>
@endif
@endpush
