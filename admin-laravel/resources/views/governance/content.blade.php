@extends('layouts.app')

@section('title', 'Manage Site Content — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Manage Site Content</h1>
        <p class="page-subtitle">Manage policy drafts, terms & platform announcements safely</p>
    </div>
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <a href="{{ route('content.index', ['edit' => 'new']) }}" class="btn btn-primary btn-sm">+ New Content</a>
    @endif
</div>

<div class="card">
    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Key</th><th>Locale</th><th>Title</th><th>Version</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($items as $c)
                        @php $cid = $c['id'] ?? $c['_id'] ?? ''; @endphp
                        <tr>
                            <td><code>{{ $c['key'] ?? '' }}</code></td>
                            <td>{{ $c['locale'] ?? 'en' }}</td>
                            <td><strong>{{ $c['title'] ?? '' }}</strong></td>
                            <td>v{{ $c['version'] ?? 1 }}</td>
                            <td><x-badge :status="$c['status'] ?? 'draft'" /></td>
                            <td><a href="{{ route('content.index', ['edit' => $cid]) }}" class="btn btn-sm">Edit</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>

@if ($editing)
<div class="modal-backdrop open">
    <div class="modal-panel" style="max-width:560px;">
        <div class="modal-header">
            <h3 style="margin:0;">Edit {{ $editing['key'] ?? 'Content' }}</h3>
            <a href="{{ route('content.index') }}" class="btn btn-sm">Close</a>
        </div>
        <form method="POST" action="{{ route('content.upsert') }}">
            @csrf
            <div class="grid-2">
                <div class="form-field"><label class="form-label">Key</label><input name="key" class="input" value="{{ $editing['key'] ?? '' }}" required></div>
                <div class="form-field"><label class="form-label">Locale</label><input name="locale" class="input" value="{{ $editing['locale'] ?? 'en' }}" required></div>
            </div>
            <div class="form-field"><label class="form-label">Title</label><input name="title" class="input" value="{{ $editing['title'] ?? '' }}" required></div>
            <div class="form-field"><label class="form-label">Body</label><textarea name="body" rows="6" class="textarea" required>{{ $editing['body'] ?? '' }}</textarea></div>
            <div class="form-field">
                <label class="form-label">Status</label>
                <select name="status" class="select">
                    @foreach (['draft' => 'Draft', 'published' => 'Published', 'archived' => 'Archived'] as $st => $lbl)
                        <option value="{{ $st }}" @selected(($editing['status'] ?? 'draft') === $st)>{{ $lbl }}</option>
                    @endforeach
                </select>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save Content</button>
        </form>
    </div>
</div>
@endif
@endsection
