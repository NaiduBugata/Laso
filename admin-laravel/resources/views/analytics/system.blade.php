@extends('layouts.app')

@section('title', 'System Analytics — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">System Analytics</h1>
        <p class="page-subtitle">Reconciles Gross Ride Booking Value vs Recognized Platform Revenue by segment & cancellation taxonomy</p>
    </div>
    <form method="GET" action="{{ route('analytics.system') }}" style="display:flex;gap:8px;align-items:center;">
        <label style="font-size:12px;display:inline-flex;gap:5px;align-items:center;">
            <input type="checkbox" name="includeTest" value="1" @checked($includeTest) onchange="this.form.submit()"> Include Synthetic Rides
        </label>
    </form>
</div>

@if ($data)
@php $rm = $data['rideMetrics'] ?? []; @endphp
<div class="kpi-grid">
    <x-kpi-card label="Total Ride Requests" :value="$rm['totalRequests'] ?? 0" />
    <x-kpi-card label="Completed Rides" :value="$rm['completedCount'] ?? 0" :foot="($rm['completionPct'] ?? 0) . '% completion'" />
    <x-kpi-card label="Cancelled Rides" :value="$rm['cancelledCount'] ?? 0" :foot="($rm['cancellationPct'] ?? 0) . '% cancel'" />
    <x-kpi-card label="Active / Searching" :value="($rm['activeCount'] ?? 0) . ' / ' . ($rm['searchingCount'] ?? 0)" />
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Completed Rides & Recognized Revenue by Segment</h3>
        @if (empty($data['completedBySegment']))
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Segment</th><th>Completed</th><th>Share</th><th>Gross Booking</th><th>Platform Rev</th><th>Avg Dist</th></tr></thead>
                    <tbody>
                        @foreach ($data['completedBySegment'] as $s)
                            @php $cur = $s['currencyCode'] ?? 'BTN'; @endphp
                            <tr>
                                <td><strong>{{ $s['segmentSlug'] ?? '' }}</strong> ({{ $cur }})</td>
                                <td>{{ $s['completed'] ?? 0 }}</td>
                                <td>{{ $s['sharePct'] ?? 0 }}%</td>
                                <td>{{ \App\Support\Format::money($s['grossRevenueMinor'] ?? 0, $cur) }}</td>
                                <td style="color:var(--green);font-weight:600;">{{ \App\Support\Format::money($s['recognizedPlatformRevenueMinor'] ?? 0, $cur) }}</td>
                                <td>{{ $s['avgDistanceKm'] ?? 0 }} km</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>

    <div class="card">
        <h3 class="card-title">Cancellation & No-Driver Breakdown</h3>
        @if (empty($data['cancellations']))
            <x-empty-state message="No cancellations recorded." />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Status Code</th><th>Reason Code</th><th>Count</th></tr></thead>
                    <tbody>
                        @foreach ($data['cancellations'] as $c)
                            <tr>
                                <td><x-badge :status="(int)($c['statusCode'] ?? 0) === 20 ? 'NO_DRIVER' : ('CODE_' . ($c['statusCode'] ?? ''))" /></td>
                                <td><code>{{ $c['reasonCode'] ?? '' }}</code></td>
                                <td><strong>{{ $c['count'] ?? 0 }}</strong></td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>
</div>
@endif
@endsection
