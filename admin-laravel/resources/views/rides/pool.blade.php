@extends('layouts.app')

@section('title', 'Pool Ride Reports — LaSO Admin')

@section('content')
@php
    $st = $data['sharedTripTotals'] ?? [];
    $pt = $data['passengerBookingTotals'] ?? [];
    $items = $data['items'] ?? [];
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">Pool Ride Reports</h1>
        <p class="page-subtitle">Tracks shared vehicle trips separately from passenger bookings to avoid double-counting</p>
    </div>
</div>

<div class="kpi-grid">
    <x-kpi-card label="Shared Vehicle Trips" :value="$st['sharedTripsCount'] ?? 0" :active="$cat === 'all'" :href="route('reports.pool-rides', ['cat' => 'all'])" />
    <x-kpi-card label="Completed Shared Trips" :value="$st['completedTrips'] ?? 0" :active="$cat === 'completed'" :href="route('reports.pool-rides', ['cat' => 'completed'])" />
    <x-kpi-card label="Ongoing Shared Trips" :value="$st['ongoingTrips'] ?? 0" :active="$cat === 'ongoing'" :href="route('reports.pool-rides', ['cat' => 'ongoing'])" />
    <x-kpi-card label="Passenger Bookings" :value="$pt['totalPassengerBookings'] ?? 0" :foot="($pt['totalBookedSeats'] ?? 0) . '/' . ($pt['totalAvailableCapacitySeats'] ?? 0) . ' seats'" />
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state message="No pool rides recorded yet." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Ride #</th><th>Status</th><th>Route</th><th>Seats</th><th>Fare</th><th>Requested</th></tr></thead>
                <tbody>
                    @foreach ($items as $r)
                        <tr>
                            <td><strong>{{ $r['rideNumber'] ?? '' }}</strong></td>
                            <td><x-badge :status="$r['statusName'] ?? ''" /></td>
                            <td style="font-size:12px;">{{ $r['pickup']['address'] ?? '—' }} → {{ $r['destination']['address'] ?? '—' }}</td>
                            <td>{{ $r['poolBookedSeats'] ?? 1 }} / {{ $r['poolTotalSeats'] ?? 4 }}</td>
                            <td>{{ \App\Support\Format::money($r['finalFareMinor'] ?? 0, $r['currencyCode'] ?? 'BTN') }}</td>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($r['requestedAt'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
