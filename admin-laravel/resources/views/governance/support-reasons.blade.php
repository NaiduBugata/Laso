@extends('layouts.app')

@section('title', 'Support & Cancellation Reasons — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Manage Support & Cancellation Reasons</h1>
        <p class="page-subtitle">Taxonomy Types 1–8 preserved cleanly for Rider & Driver compatibility</p>
    </div>
</div>

<div class="card">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'support'))
    <form method="POST" action="{{ route('support.reasons.upsert') }}" class="toolbar">
        @csrf
        <select name="reasonType" class="select" style="width:190px;">
            <option value="1">1: User Cancellation</option>
            <option value="2">2: Driver Cancellation</option>
            <option value="3">3: User Support</option>
            <option value="4">4: Driver Support</option>
            <option value="7">7: User Ticket</option>
            <option value="8">8: Driver Ticket</option>
        </select>
        <input name="code" class="input" style="width:165px;" placeholder="CODE (CHANGE_PLANS)" required>
        <input name="label" class="input" style="width:225px;" placeholder="Display label" required>
        <input name="sortOrder" type="number" class="input" style="width:90px;" value="10">
        <button type="submit" class="btn btn-primary btn-sm">Add / Update Reason</button>
    </form>
    @endif

    @if ($reasons === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Type</th><th>Code</th><th>English Label</th><th>Order</th><th>Status</th></tr></thead>
                <tbody>
                    @foreach ($reasons as $r)
                        <tr>
                            <td>Type {{ $r['reasonType'] ?? '' }}</td>
                            <td><code>{{ $r['code'] ?? '' }}</code></td>
                            <td>{{ $r['labelsI18n']['en'] ?? $r['code'] ?? '' }}</td>
                            <td>{{ $r['sortOrder'] ?? 0 }}</td>
                            <td><x-badge :status="!empty($r['isActive']) ? 'active' : 'inactive'" /></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
