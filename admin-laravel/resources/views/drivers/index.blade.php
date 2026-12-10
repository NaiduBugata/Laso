@extends('layouts.app')

@section('title', ($initialKycOnly ? ($kycScope === 'outstation' ? 'Outstation KYC Queue' : 'Daily KYC Queue') : 'Drivers Directory') . ' — LaSO Admin')

@section('content')
@php
    $routeAction = $initialKycOnly
        ? ($kycScope === 'outstation' ? route('kyc.outstation') : route('kyc.index'))
        : route('drivers.index');
@endphp
<div class="page-header">
    <div>
        <h1 class="page-title">{{ $initialKycOnly ? ($kycScope === 'outstation' ? 'Outstation KYC Verification' : 'Daily Ride KYC Approval Queue') : 'Drivers Fleet Directory' }}</h1>
        <p class="page-subtitle">Independent Daily Ride KYC vs Outstation KYC verification, dispatch availability & vehicle inspection</p>
    </div>
</div>

<div class="card">
    <form method="GET" action="{{ $routeAction }}" class="toolbar">
        <input name="search" class="input" style="max-width:230px;" placeholder="Search name, phone, region..." value="{{ $search }}">
        <select name="kycStatus" class="select" style="max-width:185px;">
            <option value="">All KYC Statuses</option>
            @foreach (['pending' => 'Pending', 'in_review' => 'In Review', 'resubmission_required' => 'Resubmission Required', 'approved' => 'Approved', 'rejected' => 'Rejected', 'suspended' => 'Suspended'] as $st => $lbl)
                <option value="{{ $st }}" @selected($kycStatus === $st)>{{ $lbl }}</option>
            @endforeach
        </select>
        <select name="onlineStatus" class="select" style="max-width:155px;">
            <option value="">Any Presence</option>
            @foreach (['online' => 'Online', 'on_trip' => 'On Trip', 'offline' => 'Offline'] as $os => $lbl)
                <option value="{{ $os }}" @selected($onlineStatus === $os)>{{ $lbl }}</option>
            @endforeach
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Filter</button>
    </form>

    @if ($items === [])
        <x-empty-state />
    @else
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Phone</th>
                        <th>Region</th>
                        <th>Daily KYC</th>
                        <th>Outstation KYC</th>
                        <th>Availability</th>
                        <th>Trips / Rating</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($items as $d)
                        @php
                            $did = $d['_id'] ?? '';
                            $dailySt = $d['dailyKycStatus'] ?? $d['kycStatus'] ?? 'pending';
                            $outSt = $d['outstationKycStatus'] ?? 'not_submitted';
                            $dispatchReady = ($d['onlineStatus'] ?? '') === 'online' && empty($d['activeRideId']) && ($d['kycStatus'] ?? '') === 'approved';
                        @endphp
                        <tr>
                            <td><strong>{{ $d['fullName'] ?? '' }}</strong></td>
                            <td>{{ $d['phoneMasked'] ?? $d['phoneE164'] ?? '—' }}</td>
                            <td>{{ $d['serviceRegionSlug'] ?? '—' }}</td>
                            <td><x-badge :status="$dailySt" /></td>
                            <td><x-badge :status="$outSt" /></td>
                            <td>
                                <x-badge :status="$d['onlineStatus'] ?? 'offline'" />
                                <div style="font-size:10px;color:var(--text-muted);">
                                    {{ $dispatchReady ? 'Dispatch Ready' : (($d['onlineStatus'] ?? '') === 'offline' ? 'Offline (Not Dispatchable)' : ($d['availabilityState'] ?? 'Busy')) }}
                                </div>
                            </td>
                            <td>{{ $d['totalTrips'] ?? 0 }} · ★ {{ number_format((float) ($d['ratingAvg'] ?? 5), 1) }}</td>
                            <td style="display:flex;gap:6px;flex-wrap:wrap;">
                                <a href="{{ request()->fullUrlWithQuery(['inspect' => $did]) }}" class="btn btn-sm btn-navy">Review</a>
                                @if (($kycScope === 'daily' ? $dailySt !== 'approved' : $outSt !== 'approved') && \App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
                                    <form method="POST" action="{{ route('drivers.kyc-review', $did) }}" style="margin:0;">
                                        @csrf
                                        <input type="hidden" name="scope" value="{{ $kycScope }}">
                                        <input type="hidden" name="decision" value="approved">
                                        <button type="submit" class="btn btn-sm btn-primary">Approve {{ $kycScope === 'outstation' ? 'Outstation' : 'Daily' }}</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
        <x-pagination :page="$page" :limit="20" :total="$total" />
    @endif
</div>

@if ($detail)
@php
    $drv = $detail['driver'] ?? [];
    $did = $drv['_id'] ?? '';
    $wallet = $detail['wallet'] ?? null;
@endphp
<div class="modal-backdrop open">
    <div class="modal-panel">
        <div class="modal-header">
            <h3 style="margin:0;">Driver Review: {{ $drv['fullName'] ?? '' }}</h3>
            <a href="{{ request()->url() . '?' . http_build_query(request()->except('inspect')) }}" class="btn btn-sm">Close</a>
        </div>

        <p>
            <strong>KYC:</strong> <x-badge :status="$drv['kycStatus'] ?? 'pending'" /> ·
            <strong>Online:</strong> <x-badge :status="$drv['onlineStatus'] ?? 'offline'" /> ·
            <strong>Wallet:</strong> {{ $wallet ? \App\Support\Format::money($wallet['availableBalanceMinor'] ?? 0, $wallet['currencyCode'] ?? 'BTN') : 'N/A' }}
        </p>

        @if (\App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
        <div class="card" style="padding:12px;">
            <form method="POST" action="{{ route('drivers.kyc-review', $did) }}">
                @csrf
                <div class="form-field">
                    <label class="form-label" for="kyc-review-note">Review / Rejection Note (Required for rejection or resubmission)</label>
                    <input id="kyc-review-note" name="reason" class="input" placeholder="Optional approval note or rejection reason">
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="submit" name="scope" value="daily" formaction="{{ route('drivers.kyc-review', $did) }}?decision=approved"
                            onclick="this.form.querySelector('[name=decision]').value='approved';this.form.querySelector('[name=scope]').value='daily';"
                            class="btn btn-primary btn-sm">Approve Daily KYC</button>
                    <button type="submit" name="scope" value="outstation"
                            onclick="this.form.querySelector('[name=decision]').value='approved';this.form.querySelector('[name=scope]').value='outstation';"
                            class="btn btn-navy btn-sm">Approve Outstation KYC</button>
                    <button type="submit"
                            onclick="this.form.querySelector('[name=decision]').value='resubmission_required';this.form.querySelector('[name=scope]').value='all';"
                            class="btn btn-sm">Request Resubmission</button>
                    <button type="submit"
                            onclick="this.form.querySelector('[name=decision]').value='rejected';this.form.querySelector('[name=scope]').value='{{ $kycScope }}';"
                            class="btn btn-danger btn-sm">Reject {{ $kycScope }}</button>
                </div>
                <input type="hidden" name="decision" value="approved">
            </form>

            <form method="POST" action="{{ route('drivers.suspend', $did) }}" style="margin-top:10px;">
                @csrf
                <input type="hidden" name="suspend" value="{{ ($drv['kycStatus'] ?? '') !== 'suspended' ? '1' : '0' }}">
                <button type="submit" class="btn btn-sm">{{ ($drv['kycStatus'] ?? '') === 'suspended' ? 'Reactivate Driver' : 'Suspend Driver' }}</button>
            </form>
        </div>
        @endif

        <h4>Documents ({{ count($detail['documents'] ?? []) }})</h4>
        @foreach ($detail['documents'] ?? [] as $doc)
            @php
                $docId = $doc['_id'] ?? '';
                $proxyUrl = !empty($doc['viewUrl']) ? route('proxy.storage', ['url' => $doc['viewUrl']]) : null;
            @endphp
            <div class="card" style="padding:10px;margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:10px;">
                        @if ($proxyUrl)
                            <img src="{{ $proxyUrl }}" alt="{{ $doc['docType'] ?? 'doc' }}"
                                 style="width:52px;height:38px;object-fit:cover;border-radius:6px;border:1px solid var(--border);"
                                 onerror="this.style.display='none'">
                        @endif
                        <div>
                            <strong>{{ $doc['docType'] ?? '' }}</strong> · {{ $doc['documentNumberMasked'] ?? '' }} · <x-badge :status="$doc['verificationStatus'] ?? $doc['status'] ?? 'pending'" />
                            @if ($proxyUrl)
                                <div style="margin-top:4px;">
                                    <a href="{{ $proxyUrl }}" target="_blank" rel="noreferrer" style="font-size:12px;color:var(--green);font-weight:600;">Inspect Uploaded File ↗</a>
                                </div>
                            @endif
                        </div>
                    </div>
                    @if (\App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
                        <div style="display:flex;gap:6px;">
                            <form method="POST" action="{{ route('drivers.doc-review', [$did, $docId]) }}" style="margin:0;">
                                @csrf
                                <input type="hidden" name="decision" value="approved">
                                <button type="submit" class="btn btn-sm btn-primary">Approve</button>
                            </form>
                            <form method="POST" action="{{ route('drivers.doc-review', [$did, $docId]) }}" style="margin:0;">
                                @csrf
                                <input type="hidden" name="decision" value="resubmission_required">
                                <input type="hidden" name="rejectionReason" value="Please re-upload clearer document">
                                <button type="submit" class="btn btn-sm">Resubmit</button>
                            </form>
                            <form method="POST" action="{{ route('drivers.doc-review', [$did, $docId]) }}" style="margin:0;">
                                @csrf
                                <input type="hidden" name="decision" value="rejected">
                                <input type="hidden" name="rejectionReason" value="Rejected by KYC Reviewer">
                                <button type="submit" class="btn btn-sm btn-danger">Reject</button>
                            </form>
                        </div>
                    @endif
                </div>
            </div>
        @endforeach

        <h4>Vehicles ({{ count($detail['vehicles'] ?? []) }})</h4>
        @foreach ($detail['vehicles'] ?? [] as $v)
            @php $vid = $v['_id'] ?? ''; @endphp
            <div class="card" style="padding:10px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div>
                    <strong>{{ $v['plateNumber'] ?? '' }}</strong> ({{ $v['categorySlug'] ?? '' }}) — {{ $v['makeModel'] ?? '' }} · <x-badge :status="$v['inspectionStatus'] ?? 'pending'" />
                </div>
                @if (\App\Support\Rbac::canAccess($lasoAdmin, 'drivers_kyc_write'))
                <div style="display:flex;gap:6px;">
                    @if (($v['inspectionStatus'] ?? '') !== 'approved')
                        <form method="POST" action="{{ route('vehicles.review', $vid) }}" style="margin:0;">
                            @csrf
                            <input type="hidden" name="decision" value="approved">
                            <button type="submit" class="btn btn-sm btn-primary">Approve Vehicle</button>
                        </form>
                    @endif
                    @if (($v['inspectionStatus'] ?? '') !== 'rejected')
                        <form method="POST" action="{{ route('vehicles.review', $vid) }}" style="margin:0;">
                            @csrf
                            <input type="hidden" name="decision" value="rejected">
                            <input type="hidden" name="reason" value="Rejected by Admin">
                            <button type="submit" class="btn btn-sm btn-danger">Reject</button>
                        </form>
                    @endif
                </div>
                @endif
            </div>
        @endforeach
    </div>
</div>
@endif
@endsection
