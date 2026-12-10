@extends('layouts.app')

@section('title', 'System Information — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">System Information</h1>
        <p class="page-subtitle">Real Node.js, OS memory, CPU thread, disk & service metrics alongside Laravel runtime</p>
    </div>
    <a href="{{ route('admin.system-info') }}" class="btn btn-sm">Refresh</a>
</div>

@if ($info)
@php
    $toGb = fn ($b) => number_format(((float) ($b ?? 0)) / (1024 ** 3), 2) . ' GB';
    $toMb = fn ($b) => number_format(((float) ($b ?? 0)) / (1024 ** 2), 1) . ' MB';
    $mem = $info['memory'] ?? [];
    $cpu = $info['cpu'] ?? [];
    $storage = $info['storage'] ?? [];
    $services = $info['services'] ?? [];
    $runtime = $info['runtime'] ?? [];
@endphp
<div class="kpi-grid">
    <x-kpi-card label="RAM Usage" :value="($mem['usagePct'] ?? 0) . '%'" :foot="$toGb($mem['usedBytes'] ?? 0) . ' / ' . $toGb($mem['totalBytes'] ?? 0)" />
    <x-kpi-card label="Logical CPU Threads" :value="$cpu['logicalThreads'] ?? 0" :foot="'Load 1m: ' . ($cpu['loadAverage1m'] ?? 'N/A')" />
    <x-kpi-card label="Disk Usage" :value="!empty($storage['disk']) ? ($storage['disk']['usedPct'] . '%') : 'Unavailable'" :foot="!empty($storage['disk']) ? ($toGb($storage['disk']['usedBytes'] ?? 0) . ' / ' . $toGb($storage['disk']['totalBytes'] ?? 0)) : ''" />
    <x-kpi-card label="Active Socket.IO" :value="$services['activeSocketConnections'] ?? 0" :foot="'Uptime ' . ($runtime['uptimeSeconds'] ?? 0) . 's'" />
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Runtime & Process</h3>
        <p><strong>Backend Framework:</strong> {{ $runtime['framework'] ?? 'NestJS + Fastify' }}</p>
        <p><strong>Node.js:</strong> {{ $runtime['nodeVersion'] ?? '' }} ({{ $runtime['platform'] ?? '' }}/{{ $runtime['arch'] ?? '' }})</p>
        <p><strong>Environment:</strong> <x-badge :status="$runtime['environment'] ?? 'local'" /></p>
        <p><strong>Heap Used:</strong> {{ $toMb($mem['heapUsedBytes'] ?? 0) }} / {{ $toMb($mem['heapTotalBytes'] ?? 0) }}</p>
        <p><strong>Admin Web Portal:</strong> Laravel {{ app()->version() }} (PHP {{ PHP_VERSION }})</p>
    </div>

    <div class="card">
        <h3 class="card-title">Connected Services</h3>
        <p><strong>MongoDB ({{ $services['mongodbDbName'] ?? 'laso_dev' }}):</strong> <x-badge :status="!empty($services['mongodbConnected']) ? 'connected' : 'offline'" /></p>
        <p><strong>Redis ({{ $services['redisMode'] ?? 'redis' }}):</strong> <x-badge :status="!empty($services['redisHealthy']) ? 'healthy' : 'degraded'" /></p>
        <p><strong>BullMQ Workers Enabled:</strong> <x-badge :status="!empty($services['workersEnabled']) ? 'active' : 'disabled'" /></p>
        <p><strong>Storage Provider:</strong> {{ $storage['provider'] ?? 'local' }}</p>
    </div>
</div>
@endif
@endsection
