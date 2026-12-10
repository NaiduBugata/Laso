@extends('layouts.app')

@section('title', 'Required Actions — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Required Actions</h1>
        <p class="page-subtitle">Configure whitelisted compliance & profile requirements without dynamic expression injection</p>
    </div>
</div>

<div class="card">
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'operations_write'))
    <form method="POST" action="{{ route('required-actions.upsert') }}" class="toolbar">
        @csrf
        <input name="actionKey" class="input" style="width:180px;" placeholder="action_key" required>
        <input name="title" class="input" style="width:225px;" placeholder="Action Title" required>
        <select name="targetAudience" class="select" style="width:125px;">
            <option value="driver">Driver</option>
            <option value="vehicle">Vehicle</option>
            <option value="rider">Rider</option>
        </select>
        <label style="font-size:12px;display:inline-flex;gap:5px;align-items:center;">
            <input type="checkbox" name="blocking" value="1"> Blocking
        </label>
        <button type="submit" class="btn btn-primary btn-sm">Save Action</button>
    </form>
    @endif

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Key</th><th>Title</th><th>Audience</th><th>Priority</th><th>Blocking</th><th>Status</th></tr></thead>
                <tbody>
                    @foreach ($items as $a)
                        <tr>
                            <td><code>{{ $a['actionKey'] ?? '' }}</code></td>
                            <td><strong>{{ $a['title'] ?? '' }}</strong></td>
                            <td>{{ $a['targetAudience'] ?? '' }}</td>
                            <td>{{ $a['priority'] ?? 'high' }}</td>
                            <td>{{ !empty($a['blocking']) ? 'Yes' : 'No' }}</td>
                            <td><x-badge :status="!empty($a['isActive']) ? 'active' : 'inactive'" /></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
