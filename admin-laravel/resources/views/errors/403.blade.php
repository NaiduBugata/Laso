@extends('layouts.app')

@section('title', 'Access Restricted — LaSO Admin')

@section('content')
<div class="card" style="max-width:560px;margin:40px auto;text-align:center;">
    <h1 style="margin:0 0 8px;color:var(--danger);font-size:22px;">403 — Access Restricted</h1>
    <p style="color:var(--text-muted);">{{ $exception->getMessage() ?: 'Your current administrator role does not have permission for this module.' }}</p>
    <a href="{{ route('dashboard') }}" class="btn btn-primary btn-sm" style="margin-top:8px;">Return to Operations Dashboard</a>
</div>
@endsection
