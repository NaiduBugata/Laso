@extends('layouts.app')

@section('title', 'Wallets & Ledger — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Wallets & Double-Entry Ledger</h1>
        <p class="page-subtitle">Inspect balances and post audited ledger adjustments (never direct balance overwrites)</p>
    </div>
</div>

<div class="card">
    <h3 class="card-title">Account Wallets ({{ count($wallets) }})</h3>
    @if ($wallets === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Owner</th><th>Currency</th><th>Available</th><th>Held</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($wallets as $w)
                        <tr>
                            <td>{{ $w['ownerType'] ?? '' }} · <code>{{ substr((string) ($w['ownerId'] ?? ''), -8) }}</code></td>
                            <td>{{ $w['currencyCode'] ?? 'BTN' }}</td>
                            <td><strong>{{ \App\Support\Format::money($w['availableBalanceMinor'] ?? 0, $w['currencyCode'] ?? 'BTN') }}</strong></td>
                            <td>{{ \App\Support\Format::money($w['heldBalanceMinor'] ?? 0, $w['currencyCode'] ?? 'BTN') }}</td>
                            <td>
                                <button type="button" class="btn btn-sm btn-navy"
                                        onclick="document.getElementById('adj-owner-type').value='{{ $w['ownerType'] ?? '' }}';document.getElementById('adj-owner-id').value='{{ $w['ownerId'] ?? '' }}';document.getElementById('adj-currency').value='{{ $w['currencyCode'] ?? 'BTN' }}';LasoAdmin.openModal('wallet-adjust-modal');">
                                    Adjust Ledger
                                </button>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

<div class="card">
    <h3 class="card-title">Ledger Transactions ({{ count($txns) }})</h3>
    @if ($txns === [])
        <x-empty-state message="No ledger journal entries recorded yet." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Type</th><th>Direction</th><th>Amount</th><th>Note</th><th>Date</th></tr></thead>
                <tbody>
                    @foreach ($txns as $tx)
                        @php
                            $txCat = $tx['category'] ?? $tx['txnType'] ?? 'ledger';
                            $txDir = $tx['entryType'] ?? $tx['direction'] ?? 'credit';
                            $txDesc = $tx['description'] ?? $tx['note'] ?? '—';
                        @endphp
                        <tr>
                            <td><strong>{{ $txCat }}</strong></td>
                            <td><x-badge :status="$txDir" /></td>
                            <td>{{ \App\Support\Format::money($tx['amountMinor'] ?? 0, $tx['currencyCode'] ?? 'BTN') }}</td>
                            <td>{{ $txDesc }}</td>
                            <td>{{ \App\Support\Format::date($tx['createdAt'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

<div id="wallet-adjust-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:460px;">
        <div class="modal-header">
            <h3 style="margin:0;">Balanced Ledger Adjustment</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('wallet-adjust-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('wallets.adjust') }}">
            @csrf
            <input type="hidden" id="adj-owner-type" name="ownerType">
            <input type="hidden" id="adj-owner-id" name="ownerId">
            <input type="hidden" id="adj-currency" name="currencyCode" value="BTN">
            <div class="form-field"><label class="form-label">Signed Amount in Minor Units (+ credit / - debit)</label><input name="amountMinor" type="number" class="input" value="5000" required></div>
            <div class="form-field"><label class="form-label">Audit Reason</label><input name="reason" class="input" value="Manual reconciliation adjustment" required></div>
            <button type="submit" class="btn btn-primary btn-sm">Post Journal Entry</button>
        </form>
    </div>
</div>
@endsection
