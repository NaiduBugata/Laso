@extends('layouts.app')

@section('title', 'Riders Management — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Riders Management</h1>
        <p class="page-subtitle">Registered consumer accounts ({{ $total }})</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ route('riders.index') }}" class="toolbar">
        <input name="search" class="input" style="max-width:260px;" placeholder="Search name, phone, LASO ID..." value="{{ $search }}">
        <select name="status" class="select" style="max-width:165px;">
            <option value="">All Statuses</option>
            @foreach (['active' => 'Active', 'suspended' => 'Suspended', 'deleted' => 'Deleted'] as $st => $lbl)
                <option value="{{ $st }}" @selected($statusFilter === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Search</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr><th>Public ID</th><th>Name</th><th>Phone</th><th>Country</th><th>Rating</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                    @foreach ($items as $r)
                        @php $uid = $r['_id'] ?? ''; @endphp
                        <tr>
                            <td><code>{{ $r['publicId'] ?? '—' }}</code></td>
                            <td><strong>{{ $r['fullName'] ?? '' }}</strong></td>
                            <td>{{ $r['phoneMasked'] ?? $r['phoneE164'] ?? '—' }}</td>
                            <td>{{ $r['countryCode'] ?? '' }}</td>
                            <td>{{ number_format((float) ($r['ratingAvg'] ?? 5), 1) }}</td>
                            <td><x-badge :status="$r['status'] ?? 'active'" /></td>
                            <td style="display:flex;gap:6px;flex-wrap:wrap;">
                                <a href="{{ request()->fullUrlWithQuery(['inspect' => $uid]) }}" class="btn btn-sm">Inspect</a>
                                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'riders_write'))
                                    @if (($r['status'] ?? '') !== 'suspended')
                                        <form method="POST" action="{{ route('riders.status', $uid) }}" data-confirm="Suspend rider {{ $r['fullName'] ?? '' }}?" style="margin:0;">
                                            @csrf
                                            <input type="hidden" name="status" value="suspended">
                                            <button type="submit" class="btn btn-sm btn-danger">Suspend</button>
                                        </form>
                                    @else
                                        <form method="POST" action="{{ route('riders.status', $uid) }}" data-confirm="Reactivate rider {{ $r['fullName'] ?? '' }}?" style="margin:0;">
                                            @csrf
                                            <input type="hidden" name="status" value="active">
                                            <button type="submit" class="btn btn-sm btn-primary">Reactivate</button>
                                        </form>
                                    @endif
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$page" :limit="20" :total="$total" />
    @endif
</div>

@if ($detail)
<div class="modal-backdrop open">
    <div class="modal-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Rider Detail: {{ $detail['user']['fullName'] ?? $detail['fullName'] ?? '' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>
        @php $u = $detail['user'] ?? $detail; @endphp
        <p><strong>Public ID:</strong> {{ $u['publicId'] ?? '—' }} · <strong>Phone:</strong> {{ $u['phoneMasked'] ?? $u['phoneE164'] ?? '—' }} · <strong>Status:</strong> <x-badge :status="$u['status'] ?? 'active'" /></p>
        @if (!empty($detail['wallet']))
            <p><strong>Wallet Balance:</strong> {{ \App\Support\Format::money($detail['wallet']['availableBalanceMinor'] ?? 0, $detail['wallet']['currencyCode'] ?? 'BTN') }}</p>
        @endif
        @if (!empty($detail['recentRides']))
            <h4>Recent Rides ({{ count($detail['recentRides']) }})</h4>
            <ul style="font-size:12.5px;">
                @foreach (array_slice($detail['recentRides'], 0, 8) as $rr)
                    <li><strong>{{ $rr['rideNumber'] ?? '' }}</strong> — <x-badge :status="$rr['statusName'] ?? ''" /> · {{ \App\Support\Format::money($rr['finalFareMinor'] ?? 0, $rr['currencyCode'] ?? 'BTN') }}</li>
                @endforeach
            </ul>
        @endif
    </div>
</div>
@endif
@endsection
