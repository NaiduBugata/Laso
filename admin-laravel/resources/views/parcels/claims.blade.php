@extends('layouts.app')

@section('title', 'Parcel Claims Queue — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Parcel Claims Queue</h1>
        <p class="page-subtitle">Damage, loss, delay and overcharge settlement</p>
    </div>
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Type</th><th>Description</th><th>Claimed</th><th>Approved</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($items as $c)
                        @php $cid = $c['_id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $c['claimType'] ?? '' }}</strong></td>
                            <td>{{ $c['description'] ?? '' }}</td>
                            <td>{{ \App\Support\Format::money($c['claimedAmountMinor'] ?? 0, $c['currencyCode'] ?? 'BTN') }}</td>
                            <td>{{ \App\Support\Format::money($c['approvedAmountMinor'] ?? 0, $c['currencyCode'] ?? 'BTN') }}</td>
                            <td><x-badge :status="$c['status'] ?? 'open'" /></td>
                            <td>
                                @if (!in_array($c['status'] ?? '', ['settled', 'rejected'], true) && \App\Support\Rbac::canAccess($lasoAdmin, 'finance'))
                                    <button type="button" class="btn btn-sm btn-primary"
                                            onclick="document.getElementById('claim-resolve-form').action='{{ route('claims.resolve', $cid) }}';document.getElementById('claim-amount').value='{{ $c['claimedAmountMinor'] ?? 0 }}';LasoAdmin.openModal('claim-resolve-modal');">
                                        Resolve
                                    </button>
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

<div id="claim-resolve-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:480px;">
        <div class="modal-header">
            <h3 style="margin:0;">Resolve Parcel Claim</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('claim-resolve-modal')">Close</button>
        </div>
        <form id="claim-resolve-form" method="POST" action="#">
            @csrf
            <div class="form-field">
                <label class="form-label">Approved Compensation (Minor Units, 0 = Reject without payout)</label>
                <input id="claim-amount" name="approvedAmountMinor" type="number" min="0" class="input" value="0" required>
            </div>
            <div class="form-field">
                <label class="form-label">Resolution Notes</label>
                <textarea name="notes" rows="3" class="textarea" required>Reviewed and resolved</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Submit Resolution</button>
        </form>
    </div>
</div>
@endsection
