@extends('layouts.app')

@section('title', 'Immutable Audit Logs — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Immutable Audit Logs</h1>
        <p class="page-subtitle">Every security, KYC, pricing, ledger & dispatch intervention</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ route('audit-logs.index') }}" class="toolbar">
        <input name="action" class="input" style="max-width:250px;" placeholder="Filter action (e.g. ADMIN_LOGIN)" value="{{ $action }}">
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Resource</th><th>Diff / Metadata</th></tr></thead>
                <tbody>
                    @foreach ($items as $l)
                        @php $payload = $l['diff'] ?? $l['metadata'] ?? []; @endphp
                        <tr>
                            <td style="font-size:12px;">{{ \App\Support\Format::date($l['createdAt'] ?? null) }}</td>
                            <td>{{ $l['actorType'] ?? '' }} ({{ $l['actorRole'] ?? $l['actorId'] ?? '' }})</td>
                            <td><strong>{{ $l['action'] ?? '' }}</strong></td>
                            <td>{{ $l['resourceType'] ?? '' }} {{ $l['resourceId'] ?? '' }}</td>
                            <td><code style="font-size:11px;">{{ json_encode($payload) }}</code></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$page" :limit="50" :total="$total" />
    @endif
</div>
@endsection
