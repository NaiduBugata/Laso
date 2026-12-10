@extends('layouts.app')

@section('title', 'Reports & Finance Exports — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Reports & Analytics Exports</h1>
        <p class="page-subtitle">MongoDB aggregated KPIs, currency-isolated financials and CSV formula-safe exports</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a href="{{ route('reports.export', 'rides') }}" class="btn btn-primary btn-sm">Export Rides CSV</a>
        <a href="{{ route('reports.export', 'parcels') }}" class="btn btn-navy btn-sm">Export Parcels CSV</a>
        <a href="{{ route('reports.export', 'payments') }}" class="btn btn-sm">Export Payments CSV</a>
        <a href="{{ route('reports.export', 'audit_logs') }}" class="btn btn-sm">Export Audit CSV</a>
    </div>
</div>

@if ($report)
<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Rides by Lifecycle Status</h3>
        <div class="table-wrap">
            <table>
                <thead><tr><th>Status</th><th>Count</th></tr></thead>
                <tbody>
                    @foreach ($report['rideByStatus'] ?? [] as $r)
                        <tr><td>{{ $r['_id'] ?? '—' }}</td><td><strong>{{ $r['count'] ?? 0 }}</strong></td></tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>

    <div class="card">
        <h3 class="card-title">Vehicle Category Utilization</h3>
        <div class="table-wrap">
            <table>
                <thead><tr><th>Vehicle Category</th><th>Trips</th></tr></thead>
                <tbody>
                    @foreach ($report['categoryUsage'] ?? [] as $c)
                        <tr><td><code>{{ $c['_id'] ?? '—' }}</code></td><td><strong>{{ $c['count'] ?? 0 }}</strong></td></tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>
</div>
@endif
@endsection
