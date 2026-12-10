@props(['page' => 1, 'limit' => 20, 'total' => 0])
@php
    $page = max(1, (int) $page);
    $limit = max(1, (int) $limit);
    $total = max(0, (int) $total);
    $totalPages = max(1, (int) ceil($total / $limit));
@endphp
@if ($total > 0)
<div class="pagination-bar">
    <div>Showing page {{ $page }} of {{ $totalPages }} ({{ $total }} total records)</div>
    <div style="display:flex;gap:6px;">
        @if ($page > 1)
            <a class="btn btn-sm" href="{{ request()->fullUrlWithQuery(['page' => $page - 1]) }}">Previous</a>
        @endif
        @if ($page < $totalPages)
            <a class="btn btn-sm" href="{{ request()->fullUrlWithQuery(['page' => $page + 1]) }}">Next</a>
        @endif
    </div>
</div>
@endif
