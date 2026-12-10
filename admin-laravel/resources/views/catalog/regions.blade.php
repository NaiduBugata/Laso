@extends('layouts.app')

@section('title', 'Countries & GeoJSON Regions — LaSO Admin')

@section('content')
@php
    $ring = $selectedRegion['boundary']['coordinates'][0] ?? [];
    $xs = array_column($ring, 0);
    $ys = array_column($ring, 1);
    $minX = $xs ? min($xs) : 89; $maxX = $xs ? max($xs) : 90;
    $minY = $ys ? min($ys) : 27; $maxY = $ys ? max($ys) : 28;
    $svgPoints = implode(' ', array_map(function ($p) use ($minX, $maxX, $minY, $maxY) {
        $px = 20 + ((($p[0] ?? $minX) - $minX) / (($maxX - $minX) ?: 1)) * 360;
        $py = 180 - ((($p[1] ?? $minY) - $minY) / (($maxY - $minY) ?: 1)) * 160;
        return round($px, 1) . ',' . round($py, 1);
    }, $ring));
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">Countries & GeoJSON Service Regions</h1>
        <p class="page-subtitle">Configure Bhutan & international corridors, currencies and service polygons</p>
    </div>
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Service Countries ({{ count($countries) }})</h3>
        @if ($countries === [])
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>ISO2</th><th>Country</th><th>Calling / Currency</th><th>Service Active</th><th>Action</th></tr></thead>
                    <tbody>
                        @foreach ($countries as $c)
                            @php
                                $call = (string) ($c['callingCode'] ?? '');
                                $callDisplay = str_starts_with($call, '+') ? $call : '+' . $call;
                            @endphp
                            <tr>
                                <td><strong>{{ $c['iso2'] ?? '' }}</strong></td>
                                <td>{{ $c['name'] ?? '' }}</td>
                                <td>{{ $callDisplay }} · {{ $c['currencyCode'] ?? '' }}</td>
                                <td><x-badge :status="!empty($c['isServiceActive']) ? 'active' : 'inactive'" /></td>
                                <td>
                                    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                        <form method="POST" action="{{ route('regions.country.upsert', $c['iso2']) }}" style="margin:0;">
                                            @csrf
                                            <input type="hidden" name="nextActive" value="{{ empty($c['isServiceActive']) ? '1' : '0' }}">
                                            <button type="submit" class="btn btn-sm">{{ !empty($c['isServiceActive']) ? 'Disable' : 'Activate' }}</button>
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
        <h3 class="card-title">GeoJSON Region Polygon Editor</h3>
        <form method="GET" action="{{ route('regions.index') }}" class="form-field">
            <label class="form-label">Select Region</label>
            <div style="display:flex;gap:8px;">
                <select name="region" class="select" onchange="this.form.submit()">
                    @foreach ($regions as $rg)
                        <option value="{{ $rg['slug'] ?? '' }}" @selected(($selectedRegion['slug'] ?? '') === ($rg['slug'] ?? ''))>
                            {{ $rg['name'] ?? '' }} ({{ $rg['countryCode'] ?? '' }} · {{ $rg['currencyCode'] ?? '' }})
                        </option>
                    @endforeach
                </select>
            </div>
        </form>

        @if ($svgPoints !== '')
            <svg viewBox="0 0 400 200" style="width:100%;height:180px;background:var(--surface-alt);border-radius:8px;border:1px solid var(--border);margin-bottom:12px;">
                <polygon points="{{ $svgPoints }}" fill="rgba(8,122,62,0.22)" stroke="#087A3E" stroke-width="2.5" />
            </svg>
        @endif

        @if ($selectedRegion && \App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
            <form method="POST" action="{{ route('regions.upsert', $selectedRegion['slug']) }}">
                @csrf
                <input type="hidden" name="isActive" value="{{ !empty($selectedRegion['isActive']) ? '1' : '0' }}">
                <div class="form-field">
                    <label class="form-label">GeoJSON Exterior Ring [[lng, lat], ...]</label>
                    <textarea name="coordsJson" rows="6" class="textarea" required>{{ old('coordsJson', json_encode($ring, JSON_PRETTY_PRINT)) }}</textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Save Region Boundary</button>
            </form>
        @endif
    </div>
</div>
@endsection
