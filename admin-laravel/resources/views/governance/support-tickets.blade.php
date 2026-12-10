@extends('layouts.app')

@section('title', 'Support Tickets — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Support Tickets</h1>
        <p class="page-subtitle">Consumer & Driver ticket triage and threaded responses</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ route('support.index') }}" class="toolbar">
        <select name="status" class="select" style="max-width:170px;">
            <option value="">All Statuses</option>
            @foreach (['open' => 'Open', 'in_progress' => 'In Progress', 'resolved' => 'Resolved', 'closed' => 'Closed'] as $st => $lbl)
                <option value="{{ $st }}" @selected($statusFilter === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <select name="reporterRole" class="select" style="max-width:170px;">
            <option value="">All Reporters</option>
            <option value="user" @selected($roleFilter === 'user')>Consumers</option>
            <option value="driver" @selected($roleFilter === 'driver')>Drivers</option>
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Subject</th><th>Reporter</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($items as $t)
                        @php $tid = $t['_id'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $t['subject'] ?? '' }}</strong></td>
                            <td>{{ $t['reporterRole'] ?? '' }}</td>
                            <td><x-badge :status="$t['status'] ?? 'open'" /></td>
                            <td>{{ \App\Support\Format::date($t['createdAt'] ?? null) }}</td>
                            <td><a href="{{ request()->fullUrlWithQuery(['inspect' => $tid]) }}" class="btn btn-sm btn-navy">Open Thread</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$page" :limit="50" :total="$total" />
    @endif
</div>

@if ($detail)
@php $tid = $detail['_id'] ?? ''; @endphp
<div class="modal-backdrop open">
    <div class="modal-panel">
        <div class="modal-header">
            <h3 style="margin:0;">{{ $detail['subject'] ?? 'Support Ticket' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>
        <p>{{ $detail['description'] ?? '' }}</p>

        <div style="display:flex;gap:6px;margin-bottom:14px;">
            <form method="POST" action="{{ route('support.update', $tid) }}" style="margin:0;">
                @csrf
                <input type="hidden" name="status" value="in_progress">
                <button type="submit" class="btn btn-sm">Mark In Progress</button>
            </form>
            <form method="POST" action="{{ route('support.update', $tid) }}" style="margin:0;">
                @csrf
                <input type="hidden" name="status" value="resolved">
                <button type="submit" class="btn btn-sm btn-primary">Resolve Ticket</button>
            </form>
        </div>

        <h4>Conversation Thread</h4>
        <div style="max-height:220px;overflow-y:auto;margin-bottom:12px;">
            @foreach ($detail['messages'] ?? [] as $m)
                <div style="padding:7px 10px;background:var(--surface-alt);border-radius:7px;margin-bottom:6px;">
                    <strong>{{ $m['senderRole'] ?? '' }}:</strong> {{ $m['body'] ?? $m['message'] ?? '' }}
                </div>
            @endforeach
        </div>

        <form method="POST" action="{{ route('support.reply', $tid) }}" style="display:flex;gap:8px;">
            @csrf
            <input name="message" class="input" required placeholder="Write support reply...">
            <button type="submit" class="btn btn-primary btn-sm">Send Reply</button>
        </form>
    </div>
</div>
@endif
@endsection
