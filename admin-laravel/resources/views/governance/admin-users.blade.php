@extends('layouts.app')

@section('title', 'Administrator Accounts — LaSO Admin')

@section('content')
<div class="page-header">
    <div>
        <h1 class="page-title">Administrator Accounts</h1>
        <p class="page-subtitle">Create and suspend role-scoped operational administrators (Super Admin only)</p>
    </div>
</div>

<div class="grid-2">
    <div class="card">
        <h3 class="card-title">Create Administrator</h3>
        <form method="POST" action="{{ route('admin-users.create') }}">
            @csrf
            <div class="form-field"><label class="form-label">Full Name</label><input name="fullName" class="input" required value="{{ old('fullName') }}"></div>
            <div class="form-field"><label class="form-label">Email</label><input name="email" type="email" class="input" required value="{{ old('email') }}"></div>
            <div class="form-field">
                <label class="form-label">Role</label>
                <select name="role" class="select">
                    @foreach (['ops_dispatch' => 'Operations Dispatch', 'kyc_reviewer' => 'KYC Reviewer', 'finance' => 'Finance', 'support' => 'Support', 'read_only' => 'Read Only', 'super_admin' => 'Super Admin'] as $rl => $lbl)
                        <option value="{{ $rl }}">{{ $lbl }}</option>
                    @endforeach
                </select>
            </div>
            <div class="form-field"><label class="form-label">Initial Password (min 12 chars)</label><input name="password" type="password" minlength="12" class="input" required></div>
            <button type="submit" class="btn btn-primary btn-sm">Create Admin</button>
        </form>
    </div>

    <div class="card">
        <h3 class="card-title">Administrators ({{ count($items) }})</h3>
        @if ($items === [])
            <x-empty-state />
        @else
            <div class="table-wrap">
                <table>
                    <thead><tr><th>Name / Email</th><th>Role</th><th>MFA</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        @foreach ($items as $a)
                            @php $aid = $a['_id'] ?? ''; @endphp
                            <tr>
                                <td><strong>{{ $a['fullName'] ?? '' }}</strong><br><small>{{ $a['email'] ?? '' }}</small></td>
                                <td>{{ $a['role'] ?? '' }}</td>
                                <td>{{ !empty($a['mfaEnabled']) ? 'Enabled' : 'Disabled' }}</td>
                                <td><x-badge :status="!empty($a['isActive']) ? 'active' : 'suspended'" /></td>
                                <td>
                                    <form method="POST" action="{{ route('admin-users.update', $aid) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="nextActive" value="{{ empty($a['isActive']) ? '1' : '0' }}">
                                        <button type="submit" class="btn btn-sm">{{ !empty($a['isActive']) ? 'Suspend' : 'Activate' }}</button>
                                    </form>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @endif
    </div>
</div>
@endsection
