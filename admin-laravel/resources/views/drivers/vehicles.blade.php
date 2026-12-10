@extends('layouts.app')

@section('title', 'Driver Vehicles Inspection — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Driver Vehicles Inspection</h1>
        <p class="page-subtitle">Approve registered vehicles with per-record insurance/expiry compliance checks</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ route('vehicles.index') }}" class="toolbar">
        <select name="status" class="select" style="max-width:170px;">
            <option value="">All Inspection States</option>
            @foreach (['pending' => 'Pending', 'approved' => 'Approved', 'rejected' => 'Rejected'] as $st => $lbl)
                <option value="{{ $st }}" @selected($status === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <input name="categorySlug" class="input" style="max-width:205px;" placeholder="Category slug (e.g. cargo_van)" value="{{ $categorySlug }}">
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <form id="bulk-vehicles-form" method="POST" action="{{ route('vehicles.bulk-review') }}">
            @csrf
            <input type="hidden" id="bulk-decision-input" name="decision" value="approved">
            @if (\App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
            <div style="display:flex;gap:8px;margin-bottom:10px;">
                <button type="submit" onclick="document.getElementById('bulk-decision-input').value='approved';" class="btn btn-sm btn-primary">Bulk Approve Selected</button>
                <button type="submit" onclick="document.getElementById('bulk-decision-input').value='rejected';" class="btn btn-sm btn-danger">Bulk Reject Selected</button>
            </div>
            @endif

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr><th>Sel</th><th>Plate</th><th>Category</th><th>Model & Color</th><th>Seats / Max Payload</th><th>Inspection</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        @foreach ($items as $v)
                            @php $vid = $v['_id'] ?? ''; @endphp
                            <tr>
                                <td><input type="checkbox" name="vehicleIds[]" value="{{ $vid }}"></td>
                                <td><strong>{{ $v['plateNumber'] ?? '' }}</strong></td>
                                <td>{{ $v['categorySlug'] ?? '' }}</td>
                                <td>{{ $v['makeModel'] ?? '' }} ({{ $v['color'] ?? '' }})</td>
                                <td>{{ $v['seatCapacity'] ?? 4 }} seats · {{ $v['maxCargoKg'] ?? 0 }} kg</td>
                                <td><x-badge :status="$v['inspectionStatus'] ?? 'pending'" /></td>
                                <td style="display:flex;gap:6px;">
                                    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
                                        @if (($v['inspectionStatus'] ?? '') !== 'approved')
                                            <button type="submit" form="veh-approve-{{ $vid }}" class="btn btn-sm btn-primary">Approve</button>
                                        @endif
                                        @if (($v['inspectionStatus'] ?? '') !== 'rejected')
                                            <button type="submit" form="veh-reject-{{ $vid }}" class="btn btn-sm btn-danger">Reject</button>
                                        @endif
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </form>

        @foreach ($items as $v)
            @php $vid = $v['_id'] ?? ''; @endphp
            <form id="veh-approve-{{ $vid }}" method="POST" action="{{ route('vehicles.review', $vid) }}" style="display:none;">
                @csrf
                <input type="hidden" name="decision" value="approved">
            </form>
            <form id="veh-reject-{{ $vid }}" method="POST" action="{{ route('vehicles.review', $vid) }}" style="display:none;">
                @csrf
                <input type="hidden" name="decision" value="rejected">
                <input type="hidden" name="reason" value="Failed safety inspection">
            </form>
        @endforeach

        <x-pagination :page="$page" :limit="50" :total="$total" />
    @endif
</div>
@endsection
