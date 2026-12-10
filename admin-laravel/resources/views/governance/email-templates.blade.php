@extends('layouts.app')

@section('title', 'Email Templates — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Email Templates</h1>
        <p class="page-subtitle">LaSO-branded templates with XSS-sanitized sandboxed HTML preview (SMTP disabled until configured)</p>
    </div>
    @if ($currentTpl && \App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <button type="button" class="btn btn-navy btn-sm" onclick="LasoAdmin.openModal('edit-email-tpl-modal')">Edit Selected Template</button>
    @endif
</div>

<div class="grid-2">
    <div class="card">
        <form method="GET" action="{{ route('admin.email-templates') }}" class="form-field">
            <label class="form-label">Select Template</label>
            <select name="key" class="select" onchange="this.form.submit()">
                @foreach ($templates as $t)
                    <option value="{{ $t['templateKey'] ?? '' }}" @selected($selectedKey === ($t['templateKey'] ?? ''))>
                        {{ $t['name'] ?? '' }} ({{ $t['templateKey'] ?? '' }})
                    </option>
                @endforeach
            </select>
        </form>

        @if ($currentTpl)
            <div style="font-size:13px;">
                <p><strong>Subject:</strong> {{ $currentTpl['subject'] ?? '' }}</p>
                <p><strong>Status:</strong> <x-badge :status="$currentTpl['status'] ?? 'active'" /> · Version v{{ $currentTpl['version'] ?? 1 }}</p>
                <p><strong>Variables:</strong> {{ implode(', ', array_map(fn ($v) => '{' . '{' . $v . '}' . '}', $currentTpl['variables'] ?? [])) }}</p>
            </div>
        @endif
    </div>

    <div class="card">
        <h3 class="card-title">Sanitized Email Preview (Sandboxed iframe)</h3>
        @if ($preview)
            <div style="font-size:12px;margin-bottom:8px;"><strong>Subject:</strong> {{ $preview['subject'] ?? '' }}</div>
            <iframe title="Email Preview" sandbox="" srcdoc="{{ $preview['renderedHtml'] ?? '' }}"
                    style="width:100%;height:260px;border:1px solid var(--border);border-radius:8px;background:#fff;"></iframe>
        @else
            <x-empty-state message="Select a template to preview." />
        @endif
    </div>
</div>

@if ($currentTpl)
<div id="edit-email-tpl-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:580px;">
        <div class="modal-header">
            <h3 style="margin:0;">Edit Template: {{ $currentTpl['name'] ?? '' }}</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('edit-email-tpl-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('admin.email-templates.upsert') }}">
            @csrf
            <input type="hidden" name="templateKey" value="{{ $currentTpl['templateKey'] ?? '' }}">
            <input type="hidden" name="name" value="{{ $currentTpl['name'] ?? '' }}">
            <input type="hidden" name="status" value="{{ $currentTpl['status'] ?? 'active' }}">
            <div class="form-field"><label class="form-label">Subject</label><input name="subject" class="input" value="{{ $currentTpl['subject'] ?? '' }}" required></div>
            <div class="form-field"><label class="form-label">Body HTML (scripts stripped server-side)</label><textarea name="bodyHtml" rows="6" class="textarea" required>{{ $currentTpl['bodyHtml'] ?? '' }}</textarea></div>
            <button type="submit" class="btn btn-primary btn-sm">Save Version</button>
        </form>
    </div>
</div>
@endif
@endsection
