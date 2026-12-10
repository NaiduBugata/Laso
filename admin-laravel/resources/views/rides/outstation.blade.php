@extends('layouts.app')

@section('title', 'Outstation Reports & Bidding — LaSO Admin')

@section('content')
@php
    $sum = $data['summary'] ?? [];
    $items = $data['items'] ?? [];
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">Outstation Reports & Bidding</h1>
        <p class="page-subtitle">Intercity requests separate from completed ride ledger, with atomic driver bid acceptance</p>
    </div>
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
        <button type="button" class="btn btn-primary btn-sm" onclick="LasoAdmin.openModal('outstation-create-modal')">+ Create Outstation Request</button>
    @endif
</div>

<div class="kpi-grid">
    <x-kpi-card label="Total Requests" :value="$sum['total'] ?? 0" :active="$status === ''" :href="route('outstation.requests')" />
    <x-kpi-card label="Created" :value="$sum['created'] ?? 0" :active="$status === 'created'" :href="route('outstation.requests', ['status' => 'created'])" />
    <x-kpi-card label="On Hold" :value="$sum['onHold'] ?? 0" :active="$status === 'on_hold'" :href="route('outstation.requests', ['status' => 'on_hold'])" />
    <x-kpi-card label="Booked" :value="$sum['booked'] ?? 0" :active="$status === 'booked'" :href="route('outstation.requests', ['status' => 'booked'])" />
    <x-kpi-card label="Completed" :value="$sum['completed'] ?? 0" :active="$status === 'completed'" :href="route('outstation.requests', ['status' => 'completed'])" />
    <x-kpi-card label="Cancelled" :value="$sum['cancelled'] ?? 0" :active="$status === 'cancelled'" :href="route('outstation.requests', ['status' => 'cancelled'])" />
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state message="No outstation requests match this filter." />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr><th>Request ID</th><th>Route</th><th>Type / Vehicle</th><th>Budget</th><th>Bids</th><th>Status</th><th>Scheduled</th></tr>
                </thead>
                <tbody>
                    @foreach ($items as $r)
                        @php $reqId = $r['id'] ?? $r['_id'] ?? ''; @endphp
                        <tr>
                            <td>
                                <strong>{{ $r['publicId'] ?? $reqId }}</strong>
                                <div style="font-size:11px;color:var(--text-muted);">By {{ $r['postedByRole'] ?? 'user' }}</div>
                            </td>
                            <td style="font-size:12px;">{{ $r['pickup']['address'] ?? '—' }} → {{ $r['destination']['address'] ?? '—' }}</td>
                            <td style="font-size:12px;">{{ $r['tripMode'] ?? '' }} · {{ $r['requestedVehicleSlug'] ?? '' }} ({{ $r['passengerCount'] ?? 1 }} pax)</td>
                            <td>{{ \App\Support\Format::money($r['budgetMinor'] ?? 0, $r['currencyCode'] ?? 'BTN') }}</td>
                            <td style="font-size:12px;">
                                {{ $r['bidCount'] ?? count($r['bids'] ?? []) }} bids
                                @foreach ($r['bids'] ?? [] as $b)
                                    <div style="margin-top:4px;display:flex;align-items:center;gap:6px;">
                                        <span>{{ \App\Support\Format::money($b['amountMinor'] ?? 0, $b['currencyCode'] ?? 'BTN') }}</span>
                                        <x-badge :status="$b['status'] ?? 'pending'" />
                                        @if (($b['status'] ?? '') === 'pending' && ($r['status'] ?? '') === 'created' && \App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
                                            <form method="POST" action="{{ route('outstation.accept-bid', [$reqId, $b['id'] ?? $b['_id']]) }}" style="margin:0;">
                                                @csrf
                                                <button type="submit" class="btn btn-sm btn-primary">Accept</button>
                                            </form>
                                        @endif
                                    </div>
                                @endforeach
                            </td>
                            <td><x-badge :status="$r['status'] ?? ''" /></td>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($r['scheduledAt'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

<div id="outstation-create-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:520px;">
        <div class="modal-header">
            <h3 style="margin:0;">Create Outstation Request</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('outstation-create-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('outstation.create') }}">
            @csrf
            <div class="form-field"><label class="form-label">Pickup Address</label><input name="pickupAddress" class="input" value="{{ old('pickupAddress', 'Clock Tower, Thimphu') }}" required></div>
            <div class="form-field"><label class="form-label">Destination Address</label><input name="destinationAddress" class="input" value="{{ old('destinationAddress', 'Paro Town Center') }}" required></div>
            <div class="grid-2">
                <div class="form-field">
                    <label class="form-label">Trip Mode</label>
                    <select name="tripMode" class="select">
                        <option value="one_way">One-Way</option>
                        <option value="round_trip">Round Trip</option>
                    </select>
                </div>
                <div class="form-field">
                    <label class="form-label">Vehicle Segment</label>
                    <select name="requestedVehicleSlug" class="select">
                        <option value="laso-sedan">Sedan</option>
                        <option value="laso-suv">SUV</option>
                        <option value="laso-tempo">Tempo Traveller</option>
                    </select>
                </div>
            </div>
            <div class="form-field"><label class="form-label">Budget (Minor Units)</label><input name="budgetMinor" type="number" min="100" class="input" value="{{ old('budgetMinor', 250000) }}" required></div>
            <button type="submit" class="btn btn-primary">Create Request</button>
        </form>
    </div>
</div>
@endsection
