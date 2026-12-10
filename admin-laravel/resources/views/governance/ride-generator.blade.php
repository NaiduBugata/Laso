@extends('layouts.app')

@section('title', 'Development Ride Generator — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Development Ride Generator</h1>
        <p class="page-subtitle">Strictly isolated synthetic rides (disabled in staging/production; excluded from commercial totals by default)</p>
    </div>
</div>

<div class="card">
    <form method="POST" action="{{ route('admin.ride-generator.generate') }}" class="toolbar">
        @csrf
        <input name="count" type="number" min="1" max="25" class="input" style="width:90px;" value="3">
        <select name="segmentSlug" class="select" style="width:145px;">
            <option value="laso-sedan">Sedan</option>
            <option value="laso-mini">Mini</option>
            <option value="laso-suv">SUV</option>
            <option value="laso-bike">Bike</option>
        </select>
        <select name="scenario" class="select" style="width:165px;">
            <option value="completed">Completed</option>
            <option value="requested">Requested</option>
            <option value="user_cancelled">User Cancelled</option>
            <option value="no_driver">No Driver</option>
        </select>
        <input name="regionSlug" class="input" style="width:130px;" value="thimphu">
        <button type="submit" class="btn btn-primary btn-sm">Generate Synthetic Rides</button>
    </form>

    @if ($runs === [])
        <x-empty-state message="No synthetic test runs created." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Run ID</th><th>Scenario</th><th>Segment</th><th>Count</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($runs as $r)
                        @php $rid = $r['runId'] ?? ''; @endphp
                        <tr>
                            <td><code>{{ $rid }}</code></td>
                            <td>{{ $r['scenario'] ?? '' }}</td>
                            <td>{{ $r['segmentSlug'] ?? '' }}</td>
                            <td>{{ $r['generatedCount'] ?? 0 }} / {{ $r['requestedCount'] ?? 0 }}</td>
                            <td><x-badge :status="$r['status'] ?? ''" /></td>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($r['createdAt'] ?? null) }}</td>
                            <td>
                                @if (($r['status'] ?? '') !== 'cleaned')
                                    <form method="POST" action="{{ route('admin.ride-generator.cleanup', $rid) }}" style="margin:0;">
                                        @csrf
                                        <button type="submit" class="btn btn-sm btn-danger">Clean Up Run</button>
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
@endsection
