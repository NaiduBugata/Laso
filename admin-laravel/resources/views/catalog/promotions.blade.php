@extends('layouts.app')

@section('title', 'Promotions & Coupons — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Promotions & Coupons</h1>
        <p class="page-subtitle">Create server-validated percentage and flat discount promo codes</p>
    </div>
</div>

<div class="grid-2">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
    <div class="card">
        <h3 class="card-title">Create Promo Code</h3>
        <form method="POST" action="{{ route('promotions.create') }}">
            @csrf
            <div class="form-field"><label class="form-label">Promo Code</label><input name="code" class="input" required placeholder="THIMPHU25" value="{{ old('code') }}"></div>
            <div class="form-field">
                <label class="form-label">Discount Type</label>
                <select name="discountType" class="select">
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat (Minor Units)</option>
                </select>
            </div>
            <div class="form-field"><label class="form-label">Value</label><input name="discountValue" type="number" min="1" class="input" value="{{ old('discountValue', 20) }}" required></div>
            <button type="submit" class="btn btn-primary btn-sm">Create Promo</button>
        </form>
    </div>
    @endif

    <div class="card">
        <h3 class="card-title">Existing Promo Codes ({{ count($promos) }})</h3>
        @if ($promos === [])
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Code</th><th>Discount</th><th>Uses</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        @foreach ($promos as $p)
                            <tr>
                                <td><strong>{{ $p['code'] ?? '' }}</strong></td>
                                <td>{{ ($p['discountType'] ?? '') === 'percentage' ? (($p['discountValue'] ?? 0) . '%') : \App\Support\Format::money($p['discountValue'] ?? 0, $p['currencyCode'] ?? 'BTN') }}</td>
                                <td>{{ $p['currentUses'] ?? $p['usedCount'] ?? 0 }} / {{ $p['globalMaxUses'] ?? $p['maxUses'] ?? '∞' }}</td>
                                <td><x-badge :status="!empty($p['isActive']) ? 'active' : 'inactive'" /></td>
                                <td>
                                    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                        <form method="POST" action="{{ route('promotions.toggle', $p['_id']) }}" style="margin:0;">
                                            @csrf
                                            <input type="hidden" name="nextActive" value="{{ empty($p['isActive']) ? '1' : '0' }}">
                                            <button type="submit" class="btn btn-sm">{{ !empty($p['isActive']) ? 'Deactivate' : 'Activate' }}</button>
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
</div>
@endsection
