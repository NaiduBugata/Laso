@extends('layouts.guest')

@section('title', 'Backend Service Notice — LaSO Admin')

@section('content')
<div class="login-card" style="max-width:520px;text-align:center;">
    <h1 style="margin:0 0 8px;color:var(--danger);font-size:20px;">Temporary Service Error</h1>
    <p style="color:var(--text-muted);">{{ isset($exception) ? $exception->getMessage() : 'An unexpected error occurred while communicating with the backend.' }}</p>
    <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;">
        <a href="{{ url('/') }}" class="btn btn-primary btn-sm">Reload Dashboard</a>
        <a href="{{ route('login') }}" class="btn btn-sm">Sign In Again</a>
    </div>
</div>
@endsection
