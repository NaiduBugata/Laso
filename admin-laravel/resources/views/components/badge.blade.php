@props(['status' => 'unknown'])
@php
    $cls = \App\Support\Format::statusClass((string) $status);
@endphp
<span {{ $attributes->merge(['class' => "badge {$cls}"]) }}>{{ strtoupper((string) $status) }}</span>
