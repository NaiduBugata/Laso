@extends('layouts.app')

@section('title', 'Safe Cache Management — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Safe Cache Management</h1>
        <p class="page-subtitle">Whitelisted cache invalidation (sessions, OTP limits, dispatch locks & BullMQ queues remain protected)</p>
    </div>
</div>

<div class="card">
    @if ($namespaces === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Namespace</th><th>Redis Prefix</th><th>Description</th><th>Keys</th><th>Action</th></tr></thead>
                <tbody>
                    @foreach ($namespaces as $n)
                        @php $ns = $n['namespace'] ?? ''; @endphp
                        <tr>
                            <td><strong>{{ $n['label'] ?? $ns }}</strong> <code>({{ $ns }})</code></td>
                            <td><code>{{ $n['prefix'] ?? '' }}</code></td>
                            <td style="font-size:12px;">{{ $n['description'] ?? '' }}</td>
                            <td>{{ $n['approxKeys'] ?? 0 }}</td>
                            <td>
                                <form method="POST" action="{{ route('admin.cache.invalidate', $ns) }}" data-confirm="Invalidate whitelisted cache namespace {{ $ns }}? Sessions and queues will not be affected." style="margin:0;">
                                    @csrf
                                    <input type="hidden" name="reason" value="Manual config cache refresh">
                                    <button type="submit" class="btn btn-sm btn-danger">Invalidate</button>
                                </form>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
