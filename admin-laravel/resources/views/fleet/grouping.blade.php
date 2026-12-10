@extends('layouts.app')

@section('title', 'Segment Grouping — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Segment Grouping</h1>
        <p class="page-subtitle">Group vehicle segments cleanly without breaking consumer wire identifiers</p>
    </div>
</div>

<div class="card">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
    <form method="POST" action="{{ route('vehicles.grouping.upsert') }}" class="toolbar">
        @csrf
        <input name="slug" class="input" style="width:150px;" placeholder="slug (economy)" required>
        <input name="displayName" class="input" style="width:175px;" placeholder="Display Name" required>
        <input name="parentSlug" class="input" style="width:140px;" placeholder="Parent slug (opt)">
        <input name="childCategorySlugs" class="input" style="width:225px;" placeholder="laso-mini, laso-sedan">
        <button type="submit" class="btn btn-primary btn-sm">Save Group</button>
    </form>
    @endif

    @if ($groups === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Group</th><th>Parent</th><th>Child Segments</th><th>Status</th></tr></thead>
                <tbody>
                    @foreach ($groups as $g)
                        <tr>
                            <td><strong>{{ \App\Support\Format::displayText($g['displayName'] ?? '') }}</strong> <code>({{ $g['slug'] ?? '' }})</code></td>
                            <td>{{ $g['parentSlug'] ?? 'Root' }}</td>
                            <td>{{ implode(', ', $g['childCategorySlugs'] ?? []) ?: '—' }}</td>
                            <td><x-badge :status="!empty($g['isActive']) ? 'active' : 'inactive'" /></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
