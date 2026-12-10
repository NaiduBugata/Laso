@extends('layouts.app')

@section('title', 'Roles & RBAC Permissions — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Roles & RBAC Permissions</h1>
        <p class="page-subtitle">Backend-enforced role authorization matrix</p>
    </div>
</div>

<div class="card">
    @if ($roles === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead><tr><th>Role</th><th>Permissions</th></tr></thead>
                <tbody>
                    @foreach ($roles as $r)
                        <tr>
                            <td><strong>{{ $r['role'] ?? '' }}</strong></td>
                            <td style="font-size:12.5px;">{{ implode(', ', $r['permissions'] ?? []) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif
</div>
@endsection
