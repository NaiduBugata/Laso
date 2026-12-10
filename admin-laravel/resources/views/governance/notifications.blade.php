@extends('layouts.app')

@section('title', 'Notifications & Announcements — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Notifications & Announcements</h1>
        <p class="page-subtitle">Targeted Rider, Driver & regional announcements</p>
    </div>
</div>

<div class="grid-2">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'support'))
    <div class="card">
        <h3 class="card-title">Send Targeted Notification</h3>
        <form method="POST" action="{{ route('notifications.send') }}">
            @csrf
            <div class="form-field">
                <label class="form-label">Audience</label>
                <select name="recipientRole" class="select">
                    <option value="user">Consumers (Riders)</option>
                    <option value="driver">Drivers Fleet</option>
                </select>
            </div>
            <div class="form-field"><label class="form-label">Region Filter (Optional)</label><input name="regionSlug" class="input" placeholder="thimphu" value="{{ old('regionSlug') }}"></div>
            <div class="form-field"><label class="form-label">Title</label><input name="title" class="input" required value="{{ old('title') }}"></div>
            <div class="form-field"><label class="form-label">Message</label><textarea name="body" rows="3" class="textarea" required>{{ old('body') }}</textarea></div>
            <button type="submit" class="btn btn-primary btn-sm">Dispatch Announcement</button>
        </form>
    </div>
    @endif

    <div class="card">
        <h3 class="card-title">Delivery Log ({{ count($items) }})</h3>
        @if ($items === [])
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Audience</th><th>Title</th><th>Body</th><th>Date</th></tr></thead>
                    <tbody>
                        @foreach (array_slice($items, 0, 25) as $n)
                            <tr>
                                <td><x-badge :status="$n['recipientRole'] ?? $n['targetType'] ?? 'user'" /></td>
                                <td><strong>{{ $n['title'] ?? '' }}</strong></td>
                                <td style="font-size:12px;">{{ $n['body'] ?? '' }}</td>
                                <td style="font-size:12px;">{{ \App\Support\Format::date($n['createdAt'] ?? null) }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>
</div>
@endsection
