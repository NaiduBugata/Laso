import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { AsyncState, formatMoney, Modal, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function DriversPage({ initialKycOnly = false, kycScope = 'daily' }: { initialKycOnly?: boolean; kycScope?: 'daily' | 'outstation' }) {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [kycStatus, setKycStatus] = useState(initialKycOnly ? 'pending' : '');
  const [onlineStatus, setOnlineStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [reasonText, setReasonText] = useState('');
  const [previewDoc, setPreviewDoc] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listDrivers({
        kycStatus: kycScope === 'daily' && kycStatus ? kycStatus : undefined,
        outstationKycStatus: kycScope === 'outstation' && kycStatus ? kycStatus : undefined,
        onlineStatus: onlineStatus || undefined,
        search: search || undefined,
        page,
        limit: 20,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [kycStatus, kycScope, onlineStatus, search, page]);

  useEffect(() => {
    setKycStatus(initialKycOnly ? 'pending' : '');
  }, [initialKycOnly]);

  useEffect(() => {
    void load();
    const onSocket = (e: Event) => {
      const evtName = (e as CustomEvent).detail?.event;
      if (evtName === 'admin:driver_update' || evtName === 'admin:driver_location') {
        void load();
      }
    };
    window.addEventListener('laso:admin-socket', onSocket);
    return () => window.removeEventListener('laso:admin-socket', onSocket);
  }, [load]);

  const inspectDriver = async (id: string) => {
    try {
      setDetail(await adminApi.driverDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const reviewKyc = async (driverId: string, decision: string, scope: 'daily' | 'outstation' | 'all' = kycScope) => {
    if ((decision === 'rejected' || decision === 'resubmission_required') && !reasonText.trim()) {
      notify('Enter a rejection or resubmission reason first.', true);
      return;
    }
    try {
      await adminApi.scopedKycReview(driverId, scope, decision, reasonText.trim() || undefined);
      notify(`Driver ${scope} KYC updated: ${decision}`);
      setReasonText('');
      if (detail) await inspectDriver(driverId);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const reviewDoc = async (driverId: string, docId: string, decision: string) => {
    try {
      await adminApi.reviewDriverDoc(driverId, docId, decision, reasonText.trim() || 'Rejected by KYC Reviewer');
      notify(`Document updated: ${decision}`);
      await inspectDriver(driverId);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const reviewDriverVehicle = async (driverId: string, vehicleId: string, decision: 'approved' | 'rejected') => {
    try {
      await adminApi.reviewVehicle(vehicleId, decision, decision === 'rejected' ? (reasonText.trim() || 'Rejected by Admin') : undefined);
      notify(`Vehicle ${decision}`);
      await inspectDriver(driverId);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggleSuspension = async (driverId: string, suspend: boolean) => {
    try {
      await adminApi.updateDriverSuspension(driverId, suspend, reasonText || 'Admin action');
      notify(suspend ? 'Driver suspended' : 'Driver reactivated');
      await load();
      if (detail) await inspectDriver(driverId);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title={initialKycOnly ? (kycScope === 'outstation' ? 'Outstation KYC Verification' : 'Daily Ride KYC Approval Queue') : 'Drivers Fleet Directory'}
        subtitle="Independent Daily Ride KYC vs Outstation KYC verification, dispatch availability & vehicle inspection"
      />
      <div className="card">
        <div className="toolbar">
          <input className="input" style={{ maxWidth: 230 }} placeholder="Search name, phone, region..." value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
          <select className="select" style={{ maxWidth: 180 }} value={kycStatus} onChange={(e) => { setPage(1); setKycStatus(e.target.value); }}>
            <option value="">All KYC Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_review">In Review</option>
            <option value="resubmission_required">Resubmission Required</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
          </select>
          <select className="select" style={{ maxWidth: 150 }} value={onlineStatus} onChange={(e) => { setPage(1); setOnlineStatus(e.target.value); }}>
            <option value="">Any Presence</option>
            <option value="online">Online</option>
            <option value="on_trip">On Trip</option>
            <option value="offline">Offline</option>
          </select>
          <button className="btn" onClick={load}>Filter</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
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
                {items.map((d) => {
                  const isAvailableForDispatch = d.onlineStatus === 'online' && !d.activeRideId && d.kycStatus === 'approved';
                  return (
                  <tr key={d._id}>
                    <td><strong>{d.fullName}</strong></td>
                    <td>{d.phoneMasked || d.phoneE164}</td>
                    <td>{d.serviceRegionSlug}</td>
                    <td><StatusBadge status={d.dailyKycStatus || d.kycStatus} /></td>
                    <td><StatusBadge status={d.outstationKycStatus || 'not_submitted'} /></td>
                    <td>
                      <StatusBadge status={d.onlineStatus} />
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {isAvailableForDispatch ? 'Dispatch Ready' : d.onlineStatus === 'offline' ? 'Offline (Not Dispatchable)' : d.availabilityState || 'Busy'}
                      </div>
                    </td>
                    <td>{d.totalTrips || 0} · ★ {Number(d.ratingAvg || 5).toFixed(1)}</td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-navy" onClick={() => inspectDriver(d._id)}>Review</button>
                      {(kycScope === 'daily' ? (d.dailyKycStatus || d.kycStatus) !== 'approved' : d.outstationKycStatus !== 'approved') && (
                        <button className="btn btn-sm btn-primary" onClick={() => reviewKyc(d._id, 'approved', kycScope)}>
                          Approve {kycScope === 'outstation' ? 'Outstation' : 'Daily'}
                        </button>
                      )}
                    </td>
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Driver Review: ${detail?.driver?.fullName || ''}`}>
        {detail && (
          <div>
            <p>
              <strong>KYC:</strong> <StatusBadge status={detail.driver?.kycStatus} /> · <strong>Online:</strong>{' '}
              <StatusBadge status={detail.driver?.onlineStatus} /> · <strong>Wallet:</strong>{' '}
              {detail.wallet ? formatMoney(detail.wallet.availableBalanceMinor, detail.wallet.currencyCode) : 'N/A'}
            </p>
            <div className="form-field">
              <label className="form-label">Review / Rejection Note</label>
              <input className="input" value={reasonText} onChange={(e) => setReasonText(e.target.value)} placeholder="Optional approval or rejection reason" />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              <button className="btn btn-primary btn-sm" onClick={() => reviewKyc(detail.driver._id, 'approved', 'daily')}>Approve Daily KYC</button>
              <button className="btn btn-navy btn-sm" onClick={() => reviewKyc(detail.driver._id, 'approved', 'outstation')}>Approve Outstation KYC</button>
              <button className="btn btn-sm" onClick={() => reviewKyc(detail.driver._id, 'resubmission_required', 'all')}>Request Resubmission</button>
              <button className="btn btn-danger btn-sm" onClick={() => reviewKyc(detail.driver._id, 'rejected', kycScope)}>Reject {kycScope}</button>
              <button className="btn btn-sm" onClick={() => toggleSuspension(detail.driver._id, detail.driver.kycStatus !== 'suspended')}>
                {detail.driver.kycStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
              </button>
            </div>

            <h4>Documents ({detail.documents?.length || 0})</h4>
            {(detail.documents || []).map((doc: any) => (
              <div key={doc._id} className="card" style={{ padding: 10, marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {doc.viewUrl && (
                      <img
                        src={doc.viewUrl}
                        alt={doc.docType}
                        onClick={() => setPreviewDoc(doc)}
                        style={{ width: 52, height: 38, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                      />
                    )}
                    <div>
                      <strong>{doc.docType}</strong> · {doc.documentNumberMasked} · <StatusBadge status={doc.verificationStatus || doc.status} />
                      {doc.viewUrl && (
                        <div style={{ marginTop: 4 }}>
                          <a href={doc.viewUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--laso-green)', fontWeight: 600 }}>
                            Inspect Uploaded File ↗
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm btn-primary" onClick={() => reviewDoc(detail.driver._id, doc._id, 'approved')}>Approve</button>
                    <button className="btn btn-sm" onClick={() => reviewDoc(detail.driver._id, doc._id, 'resubmission_required')}>Resubmit</button>
                    <button className="btn btn-sm btn-danger" onClick={() => reviewDoc(detail.driver._id, doc._id, 'rejected')}>Reject</button>
                  </div>
                </div>
              </div>
            ))}

            <h4>Vehicles ({detail.vehicles?.length || 0})</h4>
            {(detail.vehicles || []).map((v: any) => (
              <div key={v._id} className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <strong>{v.plateNumber}</strong> ({v.categorySlug}) — {v.makeModel} · <StatusBadge status={v.inspectionStatus} />
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {v.inspectionStatus !== 'approved' && (
                    <button className="btn btn-sm btn-primary" onClick={() => reviewDriverVehicle(detail.driver._id, v._id, 'approved')}>Approve Vehicle</button>
                  )}
                  {v.inspectionStatus !== 'rejected' && (
                    <button className="btn btn-sm btn-danger" onClick={() => reviewDriverVehicle(detail.driver._id, v._id, 'rejected')}>Reject</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(previewDoc)} onClose={() => setPreviewDoc(null)} title={`Document Preview: ${previewDoc?.docType || ''}`}>
        {previewDoc?.viewUrl ? (
          <div style={{ textAlign: 'center' }}>
            <img src={previewDoc.viewUrl} alt={previewDoc.docType} style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 8, border: '1px solid var(--border)' }} />
            <div style={{ marginTop: 10 }}>
              <a className="btn btn-sm btn-navy" href={previewDoc.viewUrl} target="_blank" rel="noreferrer">Open Original in New Tab</a>
            </div>
          </div>
        ) : (
          <p>No preview URL available.</p>
        )}
      </Modal>
    </div>
  );
}

export function VehiclesPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listVehicles({ status: status || undefined, categorySlug: categorySlug || undefined, page: 1, limit: 50 });
      setItems(res.items || []);
      setSelectedIds([]);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, categorySlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await adminApi.reviewVehicle(id, decision, decision === 'rejected' ? 'Failed safety inspection' : undefined);
      notify(`Vehicle ${decision}`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const bulkReview = async (decision: 'approved' | 'rejected') => {
    if (selectedIds.length === 0) return;
    try {
      const res = await adminApi.bulkVehicleReview(selectedIds, decision, decision === 'rejected' ? 'Bulk compliance rejection' : undefined);
      notify(`Bulk ${decision}: ${res.succeeded?.length || 0} succeeded, ${res.failed?.length || 0} rejected by expiry guard`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div>
      <PageHeader title="Driver Vehicles Inspection" subtitle="Approve registered vehicles with per-record insurance/expiry compliance checks" />
      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ maxWidth: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Inspection States</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <input className="input" style={{ maxWidth: 200 }} placeholder="Category slug (e.g. cargo_van)" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} />
          <button className="btn" onClick={load}>Refresh</button>
          {selectedIds.length > 0 && (
            <>
              <button className="btn btn-sm btn-primary" onClick={() => bulkReview('approved')}>Bulk Approve ({selectedIds.length})</button>
              <button className="btn btn-sm btn-danger" onClick={() => bulkReview('rejected')}>Bulk Reject ({selectedIds.length})</button>
            </>
          )}
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sel</th>
                  <th>Plate</th>
                  <th>Category</th>
                  <th>Model & Color</th>
                  <th>Seats / Max Payload</th>
                  <th>Inspection</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v._id}>
                    <td><input type="checkbox" checked={selectedIds.includes(v._id)} onChange={() => toggleSelect(v._id)} /></td>
                    <td><strong>{v.plateNumber}</strong></td>
                    <td>{v.categorySlug}</td>
                    <td>{v.makeModel} ({v.color})</td>
                    <td>{v.seatCapacity} seats · {v.maxCargoKg} kg</td>
                    <td><StatusBadge status={v.inspectionStatus} /></td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      {v.inspectionStatus !== 'approved' && (
                        <button className="btn btn-sm btn-primary" onClick={() => review(v._id, 'approved')}>Approve</button>
                      )}
                      {v.inspectionStatus !== 'rejected' && (
                        <button className="btn btn-sm btn-danger" onClick={() => review(v._id, 'rejected')}>Reject</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>
    </div>
  );
}
