@extends('layouts.app')

@section('title', 'Safety & Emergency SOS — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Safety & Emergency SOS</h1>
        <p class="page-subtitle">Real-time emergency incident tracking & responder resolution</p>
    </div>
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state message="No SOS alerts recorded." />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Ride ID</th><th>Triggered By</th><th>Coordinates</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    @foreach ($items as $s)
                        @php
                            $sid = $s['_id'] ?? '';
                            $coords = $s['location']['coordinates'] ?? null;
                        @endphp
                        <tr>
                            <td><code>{{ substr((string) ($s['rideId'] ?? ''), -8) }}</code></td>
                            <td>{{ $s['triggeredByRole'] ?? '' }}</td>
                            <td>{{ is_array($coords) && count($coords) >= 2 ? (number_format((float) $coords[1], 4) . ', ' . number_format((float) $coords[0], 4)) : '—' }}</td>
                            <td><x-badge :status="$s['status'] ?? 'active'" /></td>
                            <td style="display:flex;gap:6px;">
                                @if (($s['status'] ?? '') === 'active')
                                    <form method="POST" action="{{ route('safety.ack', $sid) }}" style="margin:0;">
                                        @csrf
                                        <button type="submit" class="btn btn-sm btn-navy">Acknowledge</button>
                                    </form>
                                @endif
                                @if (!in_array($s['status'] ?? '', ['resolved', 'false_alarm'], true))
                                    <form method="POST" action="{{ route('safety.resolve', $sid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="status" value="resolved">
                                        <button type="submit" class="btn btn-sm btn-primary">Resolve</button>
                                    </form>
                                    <form method="POST" action="{{ route('safety.resolve', $sid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="status" value="false_alarm">
                                        <button type="submit" class="btn btn-sm">False Alarm</button>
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
