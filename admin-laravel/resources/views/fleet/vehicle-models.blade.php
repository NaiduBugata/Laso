@extends('layouts.app')

@section('title', ($isOutstation ? 'Outstation Vehicle Types' : 'Vehicle Type Catalog') . ' — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">{{ $isOutstation ? 'Outstation Vehicle Types' : 'Vehicle Type Catalog' }}</h1>
        <p class="page-subtitle">{{ $isOutstation ? 'Intercity & group vehicle catalog with explicit rate units & allowances' : 'Manufacturer & model catalog separate from driver-owned vehicles' }}</p>
    </div>
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <button type="button" class="btn btn-primary btn-sm" onclick="LasoAdmin.openModal('add-model-modal')">+ Add Vehicle Type</button>
    @endif
</div>

<div class="card">
    @if ($models === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Name</th><th>Make / Model</th><th>Segment</th><th>Specs</th><th>Outstation Config</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($models as $m)
                        @php $mid = $m['id'] ?? $m['_id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $m['name'] ?? '' }}</strong></td>
                            <td>{{ $m['manufacturer'] ?? '' }} {{ $m['model'] ?? '' }}</td>
                            <td><code>{{ $m['segmentSlug'] ?? '' }}</code></td>
                            <td style="font-size:12px;">{{ $m['wheels'] ?? 4 }}W · {{ $m['fuelType'] ?? 'petrol' }} · {{ $m['passengerCapacity'] ?? 4 }} pax · {{ $m['cargoCapacityKg'] ?? 0 }}kg</td>
                            <td style="font-size:12px;">
                                @if (!empty($m['outstationPricing']))
                                    {{ \App\Support\Format::money($m['outstationPricing']['oneWayRateMinor'] ?? 0, $m['outstationPricing']['currencyCode'] ?? 'BTN') }}/km · Min {{ $m['outstationPricing']['minimumDistanceKm'] ?? 0 }}km
                                @else
                                    {{ !empty($m['isOutstationModel']) ? 'Configured' : 'Standard' }}
                                @endif
                            </td>
                            <td><x-badge :status="$m['status'] ?? 'active'" /></td>
                            <td style="display:flex;gap:6px;">
                                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                    <form method="POST" action="{{ route('vehicles.models.status', $mid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="status" value="{{ ($m['status'] ?? '') === 'active' ? 'inactive' : 'active' }}">
                                        <button type="submit" class="btn btn-sm">{{ ($m['status'] ?? '') === 'active' ? 'Deactivate' : 'Activate' }}</button>
                                    </form>
                                    <form method="POST" action="{{ route('vehicles.models.status', $mid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="status" value="archived">
                                        <button type="submit" class="btn btn-sm btn-danger">Archive</button>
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

<div id="add-model-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:520px;">
        <div class="modal-header">
            <h3 style="margin:0;">Add Vehicle Model</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('add-model-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('vehicles.models.create') }}">
            @csrf
            <input type="hidden" name="isOutstationModel" value="{{ $isOutstation ? '1' : '0' }}">
            <div class="grid-2">
                <div class="form-field"><label class="form-label">Manufacturer</label><input name="manufacturer" class="input" required></div>
                <div class="form-field"><label class="form-label">Model</label><input name="model" class="input" required></div>
            </div>
            <div class="grid-3">
                <div class="form-field"><label class="form-label">Segment</label><input name="segmentSlug" class="input" value="laso-sedan" required></div>
                <div class="form-field">
                    <label class="form-label">Fuel Type</label>
                    <select name="fuelType" class="select">
                        @foreach (['petrol' => 'Petrol', 'diesel' => 'Diesel', 'electric' => 'Electric', 'hybrid' => 'Hybrid', 'cng' => 'CNG'] as $ft => $lbl)
                            <option value="{{ $ft }}">{{ $lbl }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="form-field"><label class="form-label">Passenger Cap</label><input name="passengerCapacity" type="number" class="input" value="4" required></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Model</button>
        </form>
    </div>
</div>
@endsection
