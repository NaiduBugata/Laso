import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { AsyncState, ConfirmDialog, formatDate, formatMoney, Modal, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function RidesPage({ liveOnly = false }: { liveOnly?: boolean }) {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [statusCode, setStatusCode] = useState('');
  const [regionSlug, setRegionSlug] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [reassignDriverId, setReassignDriverId] = useState('');
  const [onlineDrivers, setOnlineDrivers] = useState<any[]>([]);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ridesRes, drvRes] = await Promise.all([
        adminApi.listRides({ statusCode: statusCode || undefined, regionSlug: regionSlug || undefined, page: 1, limit: 60 }),
        adminApi.listDrivers({ onlineStatus: 'online', limit: 50 }),
      ]);
      const all = ridesRes.items || [];
      setItems(liveOnly ? all.filter((r: any) => [12, 13, 14, 15, 16, 17].includes(r.statusCode)) : all);
      setOnlineDrivers(drvRes.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusCode, regionSlug, liveOnly]);

  useEffect(() => {
    void load();
    const h = (e: Event) => {
      const evtName = (e as CustomEvent).detail?.event;
      if (evtName === 'admin:ride_update' || evtName === 'admin:driver_location') void load();
    };
    window.addEventListener('laso:admin-socket', h);
    return () => window.removeEventListener('laso:admin-socket', h);
  }, [load]);

  const inspect = async (id: string) => {
    try {
      setDetail(await adminApi.rideDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const doReassign = async () => {
    if (!detail?._id || !reassignDriverId) return;
    try {
      await adminApi.reassignRide(detail._id, reassignDriverId, 'Operations dispatcher reassignment');
      notify('Ride reassigned cleanly');
      setReassignDriverId('');
      await inspect(detail._id);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const doCancel = async () => {
    if (!cancelTarget) return;
    try {
      await adminApi.cancelRide(cancelTarget, 'Operations cancellation');
      notify('Ride cancelled');
      setCancelTarget(null);
      setDetail(null);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title={liveOnly ? 'Live Rides & Dispatch Monitor' : 'Ride History Ledger'}
        subtitle={liveOnly ? 'Active & searching rides synchronized via Socket.IO' : 'All rides with OTP protection'}
        actions={<button className="btn btn-navy" onClick={load}>Refresh</button>}
      />

      {liveOnly && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Live Dispatch Map Overview ({items.length} active rides · {onlineDrivers.length} online drivers)</h3>
          <svg viewBox="0 0 600 180" style={{ width: '100%', height: 180, background: 'var(--surface-alt)', borderRadius: 10, border: '1px solid var(--border)' }}>
            <text x="14" y="22" fontSize="11" fill="var(--text-muted)">
              Bhutan & Regional Telemetry Overlay (GeoJSON [lng, lat])
            </text>
            {onlineDrivers.map((d, idx) => {
              const lng = d.currentLocation?.coordinates?.[0] ?? 89.6393;
              const lat = d.currentLocation?.coordinates?.[1] ?? 27.4728;
              const x = Math.min(580, Math.max(20, 300 + (lng - 89.6393) * 800 + (idx % 5) * 14));
              const y = Math.min(160, Math.max(30, 95 - (lat - 27.4728) * 800));
              return (
                <g key={d._id}>
                  <circle cx={x} cy={y} r="6" fill="#087a3e" />
                  <title>{d.fullName} ({lat.toFixed(4)}, {lng.toFixed(4)})</title>
                </g>
              );
            })}
            {items.map((r, idx) => {
              const lng = r.pickup?.location?.coordinates?.[0] ?? 89.635;
              const lat = r.pickup?.location?.coordinates?.[1] ?? 27.475;
              const x = Math.min(580, Math.max(20, 300 + (lng - 89.6393) * 800 + idx * 10));
              const y = Math.min(160, Math.max(30, 95 - (lat - 27.4728) * 800));
              return (
                <g key={r._id}>
                  <rect x={x - 5} y={y - 5} width="10" height="10" rx="2" fill="#0b2b57" />
                  <title>{r.rideNumber} — {r.statusName}</title>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ maxWidth: 180 }} value={statusCode} onChange={(e) => setStatusCode(e.target.value)}>
            <option value="">All Status Codes</option>
            <option value="12">12 — Searching</option>
            <option value="14">14 — Accepted</option>
            <option value="15">15 — Driver Arrived</option>
            <option value="16">16 — Ongoing</option>
            <option value="18">18 — Completed</option>
            <option value="20">20 — Canceled (Rider)</option>
            <option value="21">21 — Canceled (Driver)</option>
          </select>
          <input className="input" style={{ maxWidth: 180 }} placeholder="Region slug (thimphu)" value={regionSlug} onChange={(e) => setRegionSlug(e.target.value)} />
          <button className="btn" onClick={load}>Filter</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ride #</th>
                  <th>Category</th>
                  <th>Route</th>
                  <th>Fare</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.rideNumber}</strong></td>
                    <td>{r.vehicleCategorySlug}</td>
                    <td>{r.pickup?.address} → {r.destination?.address}</td>
                    <td>{formatMoney(r.finalFareMinor || r.estimatedFareMinor, r.currencyCode)}</td>
                    <td><StatusBadge status={r.statusName} /></td>
                    <td>{formatDate(r.createdAt)}</td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-navy" onClick={() => inspect(r._id)}>Timeline</button>
                      {[12, 13, 14, 15, 16].includes(r.statusCode) && (
                        <button className="btn btn-sm btn-danger" onClick={() => setCancelTarget(r._id)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Ride Detail: ${detail?.rideNumber || ''}`}>
        {detail && (
          <div>
            <p><strong>Status:</strong> <StatusBadge status={detail.statusName} /> · <strong>Fare:</strong> {formatMoney(detail.finalFareMinor, detail.currencyCode)}</p>
            <p><strong>Pickup:</strong> {detail.pickup?.address} → <strong>Drop:</strong> {detail.destination?.address}</p>
            {[12, 13, 14, 15].includes(detail.statusCode) && (
              <div className="card" style={{ padding: 12 }}>
                <div className="form-label">Reassign Ride to Eligible Online Driver</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select className="select" value={reassignDriverId} onChange={(e) => setReassignDriverId(e.target.value)}>
                    <option value="">Select Online Driver...</option>
                    {onlineDrivers.map((d) => (
                      <option key={d._id} value={d._id}>{d.fullName} ({d.serviceRegionSlug})</option>
                    ))}
                  </select>
                  <button className="btn btn-primary" onClick={doReassign}>Reassign</button>
                </div>
              </div>
            )}
            <h4>State Events Timeline</h4>
            <ul>
              {(detail.events || []).map((ev: any) => (
                <li key={ev._id}>#{ev.sequenceNumber}: {ev.fromStatusCode ?? 'init'} → {ev.toStatusCode} ({ev.actorType}) at {formatDate(ev.createdAt)}</li>
              ))}
            </ul>
            <h4>Dispatch Offers ({detail.offers?.length || 0})</h4>
            <ul>
              {(detail.offers || []).map((o: any) => (
                <li key={o._id}>Driver {o.driverId} — Wave {o.waveNumber} — <StatusBadge status={o.offerStatus} /></li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Active Ride"
        message="Confirm operations ride cancellation? Any wallet hold will be released atomically."
        danger
        onCancel={() => setCancelTarget(null)}
        onConfirm={doCancel}
      />
    </div>
  );
}

export function ParcelsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [scope, setScope] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [assignDriverId, setAssignDriverId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, dRes] = await Promise.all([
        adminApi.listParcels({ status: status || undefined, scope: scope || undefined, page: 1, limit: 50 }),
        adminApi.listDrivers({ kycStatus: 'approved', limit: 50 }),
      ]);
      setItems(pRes.items || []);
      setDrivers(dRes.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, scope]);

  useEffect(() => {
    void load();
    const h = (e: Event) => {
      const evtName = (e as CustomEvent).detail?.event;
      if (evtName === 'admin:parcel_update' || evtName === 'admin:driver_location') void load();
    };
    window.addEventListener('laso:admin-socket', h);
    return () => window.removeEventListener('laso:admin-socket', h);
  }, [load]);

  const inspect = async (id: string) => {
    try {
      setDetail(await adminApi.parcelDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const assignDriver = async () => {
    if (!detail?._id || !assignDriverId) return;
    try {
      await adminApi.assignParcelDriver(detail._id, assignDriverId);
      notify('Driver assigned after capacity verification');
      await inspect(detail._id);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Parcel & Logistics Operations" subtitle="Domestic & international corridor shipments, payload inspection & dispatch" />
      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ maxWidth: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="requested">Requested</option>
            <option value="assigned">Assigned</option>
            <option value="picked_up">Picked Up</option>
            <option value="in_transit">In Transit</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="returned">Returned</option>
          </select>
          <select className="select" style={{ maxWidth: 160 }} value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">All Scopes</option>
            <option value="local">Local</option>
            <option value="intercity">Intercity</option>
            <option value="domestic">Domestic</option>
            <option value="international">International</option>
          </select>
          <button className="btn" onClick={load}>Refresh</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking Code</th>
                  <th>Scope / Vehicle</th>
                  <th>Weight / Qty</th>
                  <th>Fare</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p._id}>
                    <td><strong>{p.trackingCode}</strong></td>
                    <td>{p.distanceScope || p.deliveryScope} · {p.vehicleType}</td>
                    <td>{p.totalWeightKg} kg · {p.totalQuantity} items</td>
                    <td>{formatMoney(p.totalFareMinor, p.currencyCode)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td><button className="btn btn-sm btn-navy" onClick={() => inspect(p._id)}>Inspect & Assign</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Parcel ${detail?.trackingCode || ''}`}>
        {detail && (
          <div>
            <p><strong>Sender:</strong> {detail.senderName} · <strong>Recipient:</strong> {detail.recipientName}</p>
            <p><strong>Required Vehicle:</strong> {detail.vehicleType} · <strong>Total Weight:</strong> {detail.totalWeightKg} kg · <strong>Status:</strong> <StatusBadge status={detail.status} /></p>
            {['requested', 'assigned'].includes(detail.status) && (
              <div className="card" style={{ padding: 12 }}>
                <div className="form-label">Capacity-Verified Driver Assignment</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select className="select" value={assignDriverId} onChange={(e) => setAssignDriverId(e.target.value)}>
                    <option value="">Select Approved Driver...</option>
                    {drivers.map((d) => (
                      <option key={d._id} value={d._id}>{d.fullName} ({d.serviceRegionSlug})</option>
                    ))}
                  </select>
                  <button className="btn btn-primary" onClick={assignDriver}>Assign</button>
                </div>
              </div>
            )}
            <h4>Items ({detail.items?.length || 0})</h4>
            <ul>
              {(detail.items || []).map((it: any, idx: number) => (
                <li key={idx}>{it.label} × {it.quantity} ({it.weightKg}kg, {it.lengthCm}×{it.widthCm}×{it.heightCm}cm)</li>
              ))}
            </ul>
            <h4>Timeline</h4>
            <ul>
              {(detail.events || []).map((ev: any) => (
                <li key={ev._id}>{ev.toStatus} by {ev.actorType} — {formatDate(ev.createdAt)}</li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function ClaimsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [amountMinor, setAmountMinor] = useState('0');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminApi.listClaims());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const h = (e: Event) => {
      const evtName = (e as CustomEvent).detail?.event;
      if (evtName === 'admin:parcel_update' || evtName === 'admin:driver_location') void load();
    };
    window.addEventListener('laso:admin-socket', h);
    return () => window.removeEventListener('laso:admin-socket', h);
  }, [load]);

  const resolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await adminApi.resolveClaim(selected._id, Number(amountMinor) || 0, notes || 'Reviewed & resolved');
      notify('Claim resolved cleanly');
      setSelected(null);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Parcel Claims Queue" subtitle="Damage, loss, delay and overcharge settlement" />
      <div className="card">
        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Claimed</th>
                  <th>Approved</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c._id}>
                    <td><strong>{c.claimType}</strong></td>
                    <td>{c.description}</td>
                    <td>{formatMoney(c.claimedAmountMinor || 0, c.currencyCode || 'BTN')}</td>
                    <td>{formatMoney(c.approvedAmountMinor || 0, c.currencyCode || 'BTN')}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>
                      {c.status !== 'settled' && c.status !== 'rejected' && (
                        <button className="btn btn-sm btn-primary" onClick={() => { setSelected(c); setAmountMinor(String(c.claimedAmountMinor || 0)); }}>
                          Resolve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Resolve Parcel Claim">
        <form onSubmit={resolve}>
          <div className="form-field">
            <label className="form-label">Approved Compensation (Minor Units, 0 = Reject without payout)</label>
            <input className="input" type="number" min={0} value={amountMinor} onChange={(e) => setAmountMinor(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label">Resolution Notes</label>
            <textarea className="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary">Submit Resolution</button>
        </form>
      </Modal>
    </div>
  );
}
