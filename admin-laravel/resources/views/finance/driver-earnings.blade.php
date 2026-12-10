@extends('layouts.app')

@section('title', 'Driver Earnings & Trip Performance — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Driver Earnings & Trip Performance</h1>
        <p class="page-subtitle">Approved fleet trip volume, ratings & reliability metrics</p>
    </div>
</div>

<div class="card">
    @if ($drivers === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Driver</th><th>Region</th><th>Completed Trips</th><th>Rating</th><th>Acceptance / Cancel</th></tr></thead>
                <tbody>
                    @foreach ($drivers as $d)
                        <tr>
                            <td><strong>{{ $d['fullName'] ?? '' }}</strong></td>
                            <td>{{ $d['serviceRegionSlug'] ?? '—' }}</td>
                            <td>{{ $d['totalTrips'] ?? 0 }}</td>
                            <td>★ {{ number_format((float) ($d['ratingAvg'] ?? 5), 2) }}</td>
                            <td>{{ $d['acceptanceRate'] ?? 100 }}% / {{ $d['cancellationRate'] ?? 0 }}%</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
