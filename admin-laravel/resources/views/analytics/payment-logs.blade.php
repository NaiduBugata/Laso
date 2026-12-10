@extends('layouts.app')

@section('title', 'Payment Gateway Logs — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Payment Gateway Logs</h1>
        <p class="page-subtitle">Sanitized gateway events (secrets/tokens/OTPs redacted; sandbox transactions marked explicitly)</p>
    </div>
</div>

<div class="card">
    @php $items = $data['items'] ?? []; @endphp
    @if ($items === [])
        <x-empty-state message="No payment gateway logs recorded yet." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Public ID</th><th>Entity</th><th>Gateway</th><th>Amount</th><th>Environment</th><th>Status</th><th>Timestamp</th></tr></thead>
                <tbody>
                    @foreach ($items as $p)
                        <tr>
                            <td><code>{{ $p['publicId'] ?? '' }}</code></td>
                            <td>{{ $p['entityType'] ?? '' }} · <code>{{ $p['entityId'] ?? '' }}</code></td>
                            <td>{{ $p['gateway'] ?? '' }}</td>
                            <td><strong>{{ \App\Support\Format::money($p['amountMinor'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</strong></td>
                            <td><x-badge :status="!empty($p['isSandbox']) ? 'SANDBOX' : 'LIVE'" /></td>
                            <td><x-badge :status="$p['status'] ?? ''" /></td>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($p['createdAt'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
