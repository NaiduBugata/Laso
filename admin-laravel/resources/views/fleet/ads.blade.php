@extends('layouts.app')

@section('title', 'Outstation Ads & Agencies — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Outstation Ads & Agencies</h1>
        <p class="page-subtitle">Manage advertiser campaigns; Rider UI placements remain unpublished cleanly when unsupported</p>
    </div>
</div>

<div class="card">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
    <form method="POST" action="{{ route('ads.create') }}" class="toolbar">
        @csrf
        <input name="agencyName" class="input" style="width:185px;" placeholder="Agency / Driver Name" required>
        <input name="title" class="input" style="width:210px;" placeholder="Campaign Title" required>
        <select name="adLevel" class="select" style="width:130px;">
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Add Campaign</button>
    </form>
    @endif

    @if ($ads === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Title / Agency</th><th>Level / Placement</th><th>Rider UI Support</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($ads as $a)
                        @php $aid = $a['id'] ?? $a['_id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $a['title'] ?? '' }}</strong><div style="font-size:12px;color:var(--text-muted);">{{ $a['agencyName'] ?? '' }}</div></td>
                            <td>Level {{ $a['adLevel'] ?? 1 }} · {{ $a['placement'] ?? 'outstation' }}</td>
                            <td><x-badge :status="!empty($a['riderPlacementSupported']) ? 'supported' : 'unpublished'" /></td>
                            <td><x-badge :status="$a['approvalStatus'] ?? 'pending'" /></td>
                            <td style="display:flex;gap:6px;">
                                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                                    <form method="POST" action="{{ route('ads.review', $aid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="approvalStatus" value="approved">
                                        <button type="submit" class="btn btn-sm btn-primary">Approve</button>
                                    </form>
                                    <form method="POST" action="{{ route('ads.review', $aid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="approvalStatus" value="rejected">
                                        <button type="submit" class="btn btn-sm btn-danger">Reject</button>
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
