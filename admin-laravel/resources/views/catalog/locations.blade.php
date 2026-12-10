@extends('layouts.app')

@section('title', 'Countries, Districts & Cities — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Countries, Districts & Cities</h1>
        <p class="page-subtitle">Country-aware Bhutan Dzongkhag & City hierarchy independent of geo search availability</p>
    </div>
</div>

<div class="card">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
    <form method="POST" action="{{ route('locations.subdivisions.upsert') }}" class="toolbar">
        @csrf
        <input name="countryCode" class="input" style="width:85px;" value="BT" required>
        <select name="level" class="select" style="width:125px;">
            <option value="district">District</option>
            <option value="state">State</option>
            <option value="city">City / Town</option>
        </select>
        <input name="code" class="input" style="width:170px;" placeholder="bt-punakha-dz" required>
        <input name="name" class="input" style="width:190px;" placeholder="Punakha Dzongkhag" required>
        <input name="parentCode" class="input" style="width:140px;" placeholder="Parent code (opt)">
        <button type="submit" class="btn btn-primary btn-sm">Add / Update</button>
    </form>
    @endif

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Country</th><th>Level</th><th>Name</th><th>Code</th><th>Parent</th><th>Timezone</th><th>Status</th></tr></thead>
                <tbody>
                    @foreach ($items as $s)
                        <tr>
                            <td><strong>{{ $s['countryCode'] ?? '' }}</strong></td>
                            <td>{{ $s['level'] ?? '' }}</td>
                            <td>{{ $s['name'] ?? '' }}</td>
                            <td><code>{{ $s['code'] ?? '' }}</code></td>
                            <td>{{ $s['parentCode'] ?? '—' }}</td>
                            <td>{{ $s['timezone'] ?? '—' }}</td>
                            <td><x-badge :status="!empty($s['isActive']) ? 'active' : 'inactive'" /></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
