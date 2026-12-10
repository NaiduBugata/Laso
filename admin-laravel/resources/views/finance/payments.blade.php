@extends('layouts.app')

@section('title', 'Payments & Refunds — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Payments & Refunds</h1>
        <p class="page-subtitle">Gateway captures, sandbox transactions and balanced refunds</p>
    </div>
</div>

<div class="card">
    <h3 class="card-title">Payment Intents ({{ count($items) }})</h3>
    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>ID</th><th>Gateway / Context</th><th>Amount</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($items as $p)
                        @php $pid = $p['_id'] ?? ''; @endphp
                        <tr>
                            <td><code>{{ substr($pid, -8) }}</code></td>
                            <td>{{ $p['gateway'] ?? '' }} · {{ $p['contextType'] ?? '' }}</td>
                            <td>{{ \App\Support\Format::money($p['amountMinor'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</td>
                            <td><x-badge :status="$p['status'] ?? ''" /></td>
                            <td>{{ \App\Support\Format::date($p['createdAt'] ?? null) }}</td>
                            <td>
                                @if (($p['status'] ?? '') === 'captured')
                                    <button type="button" class="btn btn-sm btn-danger"
                                            onclick="document.getElementById('refund-payment-id').value='{{ $pid }}';document.getElementById('refund-amount-input').max='{{ $p['amountMinor'] ?? 0 }}';document.getElementById('refund-amount-input').value='{{ $p['amountMinor'] ?? 0 }}';LasoAdmin.openModal('refund-modal');">
                                        Issue Refund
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

<div class="card">
    <h3 class="card-title">Processed Refunds ({{ count($refunds) }})</h3>
    @if ($refunds === [])
        <x-empty-state message="No processed refunds recorded." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Payment</th><th>Amount</th><th>Reason</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                    @foreach ($refunds as $rf)
                        <tr>
                            <td><code>{{ substr((string) ($rf['paymentId'] ?? ''), -8) }}</code></td>
                            <td>{{ \App\Support\Format::money($rf['amountMinor'] ?? 0, $rf['currencyCode'] ?? 'BTN') }}</td>
                            <td>{{ $rf['reason'] ?? '' }}</td>
                            <td><x-badge :status="$rf['status'] ?? ''" /></td>
                            <td>{{ \App\Support\Format::date($rf['createdAt'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

<div id="refund-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:460px;">
        <div class="modal-header">
            <h3 style="margin:0;">Create Balanced Wallet Refund</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('refund-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('payments.refund') }}">
            @csrf
            <input type="hidden" id="refund-payment-id" name="paymentId" value="">
            <div class="form-field"><label class="form-label">Refund Amount (Minor Units)</label><input id="refund-amount-input" name="amountMinor" type="number" min="1" class="input" required></div>
            <div class="form-field"><label class="form-label">Audit Reason</label><input name="reason" class="input" value="Customer billing adjustment" required></div>
            <button type="submit" class="btn btn-danger btn-sm">Confirm Refund</button>
        </form>
    </div>
</div>
@endsection
