@props(['label', 'value', 'foot' => null, 'href' => null, 'active' => false])

@if ($href)
<a href="{{ $href }}" class="kpi-card is-clickable {{ $active ? 'is-active' : '' }}">
    <div class="kpi-label">{{ $label }}</div>
    <div class="kpi-value">{{ $value }}</div>
    @if ($foot)
        <div class="kpi-foot">{{ $foot }}</div>
    @endif
</a>
@else
<div class="kpi-card {{ $active ? 'is-active' : '' }}">
    <div class="kpi-label">{{ $label }}</div>
    <div class="kpi-value">{{ $value }}</div>
    @if ($foot)
        <div class="kpi-foot">{{ $foot }}</div>
    @endif
</div>
@endif
