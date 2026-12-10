@extends('layouts.app')

@section('title', 'Parcel & Logistics Operations — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Parcel & Logistics Operations</h1>
        <p class="page-subtitle">Domestic & international corridor shipments, payload inspection & capacity-verified dispatch</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ route('parcels.index') }}" class="toolbar">
        <select name="status" class="select" style="max-width:165px;">
            <option value="">All Statuses</option>
            @foreach (['requested' => 'Requested', 'assigned' => 'Assigned', 'picked_up' => 'Picked Up', 'in_transit' => 'In Transit', 'delivered' => 'Delivered', 'failed' => 'Failed', 'returned' => 'Returned'] as $st => $lbl)
                <option value="{{ $st }}" @selected($status === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <select name="scope" class="select" style="max-width:165px;">
            <option value="">All Scopes</option>
            @foreach (['local' => 'Local', 'intercity' => 'Intercity', 'domestic' => 'Domestic', 'international' => 'International'] as $sc => $lbl)
                <option value="{{ $sc }}" @selected($scope === $sc)>{{ $lbl }}</option>
            @endforeach
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr><th>Tracking Code</th><th>Scope / Vehicle</th><th>Weight / Qty</th><th>Fare</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                    @foreach ($items as $p)
                        @php $pid = $p['_id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $p['trackingCode'] ?? $pid }}</strong></td>
                            <td>{{ $p['distanceScope'] ?? $p['deliveryScope'] ?? 'domestic' }} · {{ $p['vehicleType'] ?? '' }}</td>
                            <td>{{ $p['totalWeightKg'] ?? 0 }} kg · {{ $p['totalQuantity'] ?? 0 }} items</td>
                            <td>{{ \App\Support\Format::money($p['totalFareMinor'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</td>
                            <td><x-badge :status="$p['status'] ?? 'requested'" /></td>
                            <td>
                                <a href="{{ request()->fullUrlWithQuery(['inspect' => $pid]) }}" class="btn btn-sm btn-navy">Inspect & Assign</a>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$page" :limit="50" :total="$total" />
    @endif
</div>

@if ($detail)
<div class="modal-backdrop open">
    <div class="modal-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Parcel {{ $detail['trackingCode'] ?? '' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>
        <p><strong>Sender:</strong> {{ $detail['senderName'] ?? '—' }} · <strong>Recipient:</strong> {{ $detail['recipientName'] ?? '—' }}</p>
        <p><strong>Required Vehicle:</strong> {{ $detail['vehicleType'] ?? '—' }} · <strong>Total Weight:</strong> {{ $detail['totalWeightKg'] ?? 0 }} kg · <strong>Status:</strong> <x-badge :status="$detail['status'] ?? ''" /></p>

        @if (in_array($detail['status'] ?? '', ['requested', 'assigned', 'searching', 'created'], true) && \App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
            <div class="card" style="padding:12px;">
                <form method="POST" action="{{ route('parcels.assign-driver', $detail['_id']) }}">
                    @csrf
                    <label class="form-label">Capacity-Verified Driver Assignment</label>
                    <div style="display:flex;gap:8px;">
                        <select name="driverId" class="select" required>
                            <option value="">Select Approved Driver...</option>
                            @foreach ($drivers as $d)
                                <option value="{{ $d['_id'] }}">{{ $d['fullName'] ?? '' }} ({{ $d['serviceRegionSlug'] ?? '' }})</option>
                            @endforeach
                        </select>
                        <button type="submit" class="btn btn-primary btn-sm">Assign</button>
                    </div>
                </form>
            </div>
        @endif

        <h4>Items ({{ count($detail['items'] ?? []) }})</h4>
        <ul style="font-size:12.5px;">
            @foreach ($detail['items'] ?? [] as $it)
                <li>{{ $it['label'] ?? '' }} × {{ $it['quantity'] ?? 1 }} ({{ $it['weightKg'] ?? 0 }}kg, {{ $it['lengthCm'] ?? 0 }}×{{ $it['widthCm'] ?? 0 }}×{{ $it['heightCm'] ?? 0 }}cm)</li>
            @endforeach
        </ul>

        <h4>Timeline</h4>
        <ul style="font-size:12.5px;">
            @foreach ($detail['events'] ?? [] as $ev)
                <li>{{ $ev['toStatus'] ?? '' }} by {{ $ev['actorType'] ?? '' }} — {{ \App\Support\Format::date($ev['createdAt'] ?? null) }}</li>
            @endforeach
        </ul>
    </div>
</div>
@endif
@endsection
