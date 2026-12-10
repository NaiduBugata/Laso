@extends('layouts.app')

@section('title', 'Manage Vehicle Segments — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Manage Vehicle Segments</h1>
        <p class="page-subtitle">Two-column segment cards with persisted display order, group links & subscription flags</p>
    </div>
    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
        <button type="button" class="btn btn-primary btn-sm" onclick="LasoAdmin.openModal('add-segment-modal')">+ Add / Update Segment</button>
    @endif
</div>

@if ($segments === [])
    <div class="card"><x-empty-state /></div>
@else
    <div class="grid-2">
        @foreach ($segments as $idx => $s)
            @php
                $slug = $s['slug'] ?? '';
                $displayName = \App\Support\Format::displayText($s['displayName'] ?? $slug);
                $slugs = array_map(fn ($item) => $item['slug'], $segments);
            @endphp
            <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                    <div>
                        <h3 style="margin:0;font-size:15.5px;">{{ $displayName }}</h3>
                        <div style="font-size:12px;color:var(--text-muted);">
                            Slug: <code>{{ $slug }}</code> · Order #{{ $s['sortOrder'] ?? ($idx + 1) }} · Group: {{ $s['groupSlug'] ?? 'standard' }}
                        </div>
                    </div>
                    <div style="display:flex;gap:6px;">
                        <x-badge :status="!empty($s['isActive']) ? 'active' : 'inactive'" />
                        <span class="badge badge-info">{{ $s['serviceLine'] ?? 'ride' }}</span>
                    </div>
                </div>

                <div style="display:flex;gap:16px;font-size:12px;margin-top:10px;color:var(--text-muted);">
                    <span>Passengers: <strong>{{ $s['passengerCapacity'] ?? 4 }}</strong></span>
                    <span>Max Cargo: <strong>{{ $s['maxWeightKg'] ?? 0 }} kg</strong></span>
                    <span>Subscription: <strong>{{ !empty($s['subscriptionEnabled']) ? 'Enabled' : 'Disabled' }}</strong></span>
                </div>

                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'catalog_pricing_write'))
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">
                    <form method="POST" action="{{ route('vehicles.segments.upsert') }}" style="margin:0;">
                        @csrf
                        <input type="hidden" name="slug" value="{{ $slug }}">
                        <input type="hidden" name="displayName" value="{{ $displayName }}">
                        <input type="hidden" name="toggleField" value="isActive">
                        <input type="hidden" name="toggleValue" value="{{ empty($s['isActive']) ? '1' : '0' }}">
                        <button type="submit" class="btn btn-sm">{{ !empty($s['isActive']) ? 'Deactivate' : 'Activate' }}</button>
                    </form>

                    <form method="POST" action="{{ route('vehicles.segments.upsert') }}" style="margin:0;">
                        @csrf
                        <input type="hidden" name="slug" value="{{ $slug }}">
                        <input type="hidden" name="displayName" value="{{ $displayName }}">
                        <input type="hidden" name="toggleField" value="subscriptionEnabled">
                        <input type="hidden" name="toggleValue" value="{{ empty($s['subscriptionEnabled']) ? '1' : '0' }}">
                        <button type="submit" class="btn btn-sm">{{ !empty($s['subscriptionEnabled']) ? 'Disable Sub' : 'Enable Sub' }}</button>
                    </form>

                    @if ($idx > 0)
                        @php
                            $upOrder = $slugs;
                            $tmp = $upOrder[$idx - 1]; $upOrder[$idx - 1] = $upOrder[$idx]; $upOrder[$idx] = $tmp;
                        @endphp
                        <form method="POST" action="{{ route('vehicles.segments.reorder') }}" style="margin:0;">
                            @csrf
                            @foreach ($upOrder as $os)<input type="hidden" name="orderedSlugs[]" value="{{ $os }}">@endforeach
                            <button type="submit" class="btn btn-sm">Up</button>
                        </form>
                    @endif

                    @if ($idx < count($segments) - 1)
                        @php
                            $downOrder = $slugs;
                            $tmp = $downOrder[$idx + 1]; $downOrder[$idx + 1] = $downOrder[$idx]; $downOrder[$idx] = $tmp;
                        @endphp
                        <form method="POST" action="{{ route('vehicles.segments.reorder') }}" style="margin:0;">
                            @csrf
                            @foreach ($downOrder as $os)<input type="hidden" name="orderedSlugs[]" value="{{ $os }}">@endforeach
                            <button type="submit" class="btn btn-sm">Down</button>
                        </form>
                    @endif
                </div>
                @endif
            </div>
        @endforeach
    </div>
@endif

<div id="add-segment-modal" class="modal-backdrop">
    <div class="modal-panel" style="max-width:480px;">
        <div class="modal-header">
            <h3 style="margin:0;">Upsert Vehicle Segment</h3>
            <button type="button" class="btn btn-sm" onclick="LasoAdmin.closeModal('add-segment-modal')">Close</button>
        </div>
        <form method="POST" action="{{ route('vehicles.segments.upsert') }}">
            @csrf
            <div class="form-field"><label class="form-label">Slug</label><input name="slug" class="input" placeholder="laso-custom" required></div>
            <div class="form-field"><label class="form-label">Display Name</label><input name="displayName" class="input" required></div>
            <div class="form-field"><label class="form-label">Group Slug</label><input name="groupSlug" class="input" value="standard"></div>
            <div class="grid-2">
                <div class="form-field"><label class="form-label">Passenger Capacity</label><input name="passengerCapacity" type="number" class="input" value="4"></div>
                <div class="form-field"><label class="form-label">Max Cargo (kg)</label><input name="maxWeightKg" type="number" class="input" value="40"></div>
            </div>
            <input type="hidden" name="isActive" value="1">
            <button type="submit" class="btn btn-primary">Save Segment</button>
        </form>
    </div>
</div>
@endsection
