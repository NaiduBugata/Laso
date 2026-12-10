@extends('layouts.app')

@section('title', 'Driver Payouts & Settlements — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Driver Payouts & Settlements</h1>
        <p class="page-subtitle">Approve, batch settle or reject driver payout holds with atomic wallet reversal</p>
    </div>
    <form method="POST" action="{{ route('payouts.batch') }}" data-confirm="Approve all queued payouts in batch?" style="margin:0;">
        @csrf
        <button type="submit" class="btn btn-primary btn-sm">Approve All Queued Batch</button>
    </form>
</div>

<div class="card">
    <form method="GET" action="{{ route('payouts.index') }}" class="toolbar">
        <select name="status" class="select" style="max-width:175px;">
            <option value="">All Statuses</option>
            @foreach (['queued' => 'Queued', 'paid' => 'Paid', 'failed' => 'Rejected / Failed'] as $st => $lbl)
                <option value="{{ $st }}" @selected($status === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <button type="submit" class="btn btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Driver ID</th><th>Amount</th><th>Status</th><th>Reference</th><th>Requested</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($items as $p)
                        @php $pid = $p['_id'] ?? ''; @endphp
                        <tr>
                            <td><code>{{ substr((string) ($p['driverId'] ?? ''), -8) }}</code></td>
                            <td><strong>{{ \App\Support\Format::money($p['amountMinor'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</strong></td>
                            <td><x-badge :status="$p['status'] ?? 'queued'" /></td>
                            <td>{{ $p['gatewayPayoutRef'] ?? '—' }}</td>
                            <td>{{ \App\Support\Format::date($p['createdAt'] ?? null) }}</td>
                            <td style="display:flex;gap:6px;">
                                @if (($p['status'] ?? '') === 'queued')
                                    <form method="POST" action="{{ route('payouts.approve', $pid) }}" style="margin:0;">
                                        @csrf
                                        <button type="submit" class="btn btn-sm btn-primary">Approve</button>
                                    </form>
                                    <form method="POST" action="{{ route('payouts.reject', $pid) }}" data-confirm="Reject payout and reverse wallet debit hold atomically?" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="reason" value="Rejected by Finance officer">
                                        <button type="submit" class="btn btn-sm btn-danger">Reject & Reverse</button>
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
