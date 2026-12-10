@extends('layouts.app')

@section('title', 'Service & Vehicle Categories — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Service & Vehicle Categories</h1>
        <p class="page-subtitle">Manage ride service modes (Daily, Pool, Rental, Outstation, Tempo, Corporate, Parcel) & vehicle capacities</p>
    </div>
</div>

<div class="card">
    <h3 class="card-title">Service Categories ({{ count($services) }})</h3>
    @if ($services === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Slug</th><th>Display Name</th><th>Ride Type Code</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($services as $s)
                        <tr>
                            <td><code>{{ $s['slug'] }}</code></td>
                            <td>{{ \App\Support\Format::displayText($s['displayName'] ?? $s['slug']) }}</td>
                            <td>{{ $s['legacyRideTypeCode'] ?? '—' }}</td>
                            <td><x-badge :status="!empty($s['isActive']) ? 'active' : 'inactive'" /></td>
                            <td>
                                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                    <form method="POST" action="{{ route('services.toggle-service', $s['slug']) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="nextActive" value="{{ empty($s['isActive']) ? '1' : '0' }}">
                                        <input type="hidden" name="comingSoon" value="{{ !empty($s['comingSoon']) ? '1' : '0' }}">
                                        <button type="submit" class="btn btn-sm">{{ !empty($s['isActive']) ? 'Disable' : 'Enable' }}</button>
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

<div class="card">
    <h3 class="card-title">Vehicle Categories & Capacity Matrix ({{ count($vehicles) }})</h3>
    @if ($vehicles === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Slug</th><th>Name</th><th>Seats</th><th>Max Payload</th><th>Max Qty</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($vehicles as $v)
                        <tr>
                            <td><code>{{ $v['slug'] }}</code></td>
                            <td>{{ \App\Support\Format::displayText($v['displayName'] ?? $v['slug']) }}</td>
                            <td>{{ $v['passengerCapacity'] ?? 0 }}</td>
                            <td>{{ $v['maxWeightKg'] ?? 0 }} kg</td>
                            <td>{{ $v['maxParcelQuantity'] ?? 0 }}</td>
                            <td><x-badge :status="!empty($v['isActive']) ? 'active' : 'inactive'" /></td>
                            <td>
                                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                    <form method="POST" action="{{ route('services.toggle-vehicle', $v['slug']) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="nextActive" value="{{ empty($v['isActive']) ? '1' : '0' }}">
                                        <button type="submit" class="btn btn-sm">{{ !empty($v['isActive']) ? 'Disable' : 'Enable' }}</button>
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
