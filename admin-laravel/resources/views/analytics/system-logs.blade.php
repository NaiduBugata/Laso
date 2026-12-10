@extends('layouts.app')

@section('title', 'System Operational Logs — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">System Operational Logs</h1>
        <p class="page-subtitle">17 sanitized structured log streams backed by MongoDB TTL logs</p>
    </div>
</div>

<div class="kpi-grid">
    @foreach (array_slice($summary, 0, 8) as $c)
        <x-kpi-card
            :label="$c['category'] ?? ''"
            :value="$c['total'] ?? 0"
            :foot="($c['errorCount'] ?? 0) . ' err · ' . ($c['warningCount'] ?? 0) . ' warn'"
            :active="$selectedCat === ($c['category'] ?? '')"
            :href="route('analytics.system-logs', ['category' => $selectedCat === ($c['category'] ?? '') ? '' : ($c['category'] ?? ''), 'level' => $level])" />
    @endforeach
</div>

<div class="card">
    <form method="GET" action="{{ route('analytics.system-logs') }}" class="toolbar">
        <select name="category" class="select" style="width:190px;">
            <option value="">All 17 Log Categories</option>
            @foreach ($summary as $c)
                <option value="{{ $c['category'] }}" @selected($selectedCat === $c['category'])>{{ $c['category'] }} ({{ $c['total'] ?? 0 }})</option>
            @endforeach
        </select>
        <select name="level" class="select" style="width:140px;">
            <option value="">All Levels</option>
            @foreach (['info' => 'Info', 'warn' => 'Warning', 'error' => 'Error'] as $lv => $lbl)
                <option value="{{ $lv }}" @selected($level === $lv)>{{ $lbl }}</option>
            @endforeach
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @php $items = $logs['items'] ?? []; @endphp
    @if ($items === [])
        <x-empty-state message="No operational logs matched your filter." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Timestamp</th><th>Level</th><th>Category</th><th>Event</th><th>Message</th></tr></thead>
                <tbody>
                    @foreach ($items as $l)
                        <tr>
                            <td style="font-size:11px;">{{ \App\Support\Format::date($l['createdAt'] ?? null) }}</td>
                            <td><x-badge :status="$l['level'] ?? 'info'" /></td>
                            <td><code>{{ $l['category'] ?? '' }}</code></td>
                            <td>{{ $l['event'] ?? '' }}</td>
                            <td style="font-size:12px;">{{ $l['message'] ?? '' }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
