import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi, extractErrorMessage } from '../services/api';
import {
  DetailDrawer,
  EmptyState,
  ErrorState,
  formatDate,
  formatMoney,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  StatusBadge,
  SummaryCard,
  useToast,
} from '../components/UiPrimitives';

export function DailyRideReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useToast();

  const [category, setCategory] = useState(searchParams.get('cat') || 'all');
  const [rideId, setRideId] = useState(searchParams.get('rideId') || '');
  const [riderQuery, setRiderQuery] = useState('');
  const [driverQuery, setDriverQuery] = useState('');
  const [vehicleCategorySlug, setVehicleCategorySlug] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [includeTest, setIncludeTest] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('ADMIN_INTERVENTION');

  useEffect(() => {
    const paramCat = searchParams.get('cat');
    if (paramCat) setCategory(paramCat);
    const paramRide = searchParams.get('rideId');
    if (paramRide) setRideId(paramRide);
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.dailyRideReports({
        reportCategory: category !== 'all' ? category : undefined,
        rideId: rideId || undefined,
        riderQuery: riderQuery || undefined,
        driverQuery: driverQuery || undefined,
        vehicleCategorySlug: vehicleCategorySlug || undefined,
        paymentMethod: paymentMethod || undefined,
        from: from || undefined,
        to: to || undefined,
        includeTest: includeTest ? 'true' : undefined,
        page,
        limit: 15,
      });
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [category, rideId, riderQuery, driverQuery, vehicleCategorySlug, paymentMethod, from, to, includeTest, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportCsv = async () => {
    try {
      const csv = await adminApi.exportDailyRidesCsv({
        reportCategory: category !== 'all' ? category : undefined,
        rideId: rideId || undefined,
        riderQuery: riderQuery || undefined,
        driverQuery: driverQuery || undefined,
        from: from || undefined,
        to: to || undefined,
        includeTest: includeTest ? 'true' : undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laso-daily-rides-${category}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported Daily Ride Report CSV');
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setRideId('');
    setRiderQuery('');
    setDriverQuery('');
    setVehicleCategorySlug('');
    setPaymentMethod('');
    setFrom('');
    setTo('');
    setPage(1);
    setSearchParams({});
  };

  const openRideDrawer = async (id: string) => {
    try {
      setSelected(await adminApi.rideDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const adminCancel = async (id: string) => {
    try {
      await adminApi.cancelRide(id, cancelReason);
      notify('Ride cancelled and logged to audit trail');
      setSelected(null);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const sum = data?.summary || {};

  return (
    <div>
      <PageHeader
        title="Daily Ride Reports"
        subtitle="Server-paginated ride reports with clickable status filters, masked PII & CSV export"
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={() => setFiltersOpen((v) => !v)}>
              {filtersOpen ? 'Hide Filters' : 'Show Filters'}
            </button>
            <button className="btn btn-sm btn-navy" onClick={handleExportCsv}>
              Export CSV
            </button>
          </div>
        }
      />

      {/* Summary Cards matching filters (explicit scope: all statuses matching non-status filters) */}
      <div className="kpi-grid">
        <SummaryCard label="All Rides" value={sum.totalAllStatuses || 0} active={category === 'all'} onClick={() => { setCategory('all'); setPage(1); }} />
        <SummaryCard label="Completed (18)" value={sum.completed || 0} active={category === 'completed'} onClick={() => { setCategory('completed'); setPage(1); }} />
        <SummaryCard label="Ongoing (16)" value={sum.ongoing || 0} active={category === 'ongoing'} onClick={() => { setCategory('ongoing'); setPage(1); }} />
        <SummaryCard label="Requested (12)" value={sum.requested || 0} active={category === 'requested'} onClick={() => { setCategory('requested'); setPage(1); }} />
        <SummaryCard label="Accepted (14/15)" value={sum.accepted || 0} active={category === 'accepted'} onClick={() => { setCategory('accepted'); setPage(1); }} />
        <SummaryCard label="User Cancelled (10)" value={sum.userCancelled || 0} active={category === 'user_cancelled'} onClick={() => { setCategory('user_cancelled'); setPage(1); }} />
        <SummaryCard label="Driver Cancelled (11)" value={sum.driverCancelled || 0} active={category === 'driver_cancelled'} onClick={() => { setCategory('driver_cancelled'); setPage(1); }} />
        <SummaryCard label="No Driver (20)" value={sum.noDriver || 0} active={category === 'no_driver'} onClick={() => { setCategory('no_driver'); setPage(1); }} />
      </div>

      {filtersOpen && (
        <div className="card">
          <div className="toolbar">
            <input className="input" style={{ width: 170 }} placeholder="Ride ID / LASO-..." value={rideId} onChange={(e) => { setRideId(e.target.value); setPage(1); }} />
            <input className="input" style={{ width: 170 }} placeholder="Rider name / ID / phone" value={riderQuery} onChange={(e) => { setRiderQuery(e.target.value); setPage(1); }} />
            <input className="input" style={{ width: 170 }} placeholder="Driver name / ID / phone" value={driverQuery} onChange={(e) => { setDriverQuery(e.target.value); setPage(1); }} />
            <select className="select" style={{ width: 140 }} value={vehicleCategorySlug} onChange={(e) => { setVehicleCategorySlug(e.target.value); setPage(1); }}>
              <option value="">All Segments</option>
              <option value="laso-bike">Bike</option>
              <option value="laso-auto">Auto</option>
              <option value="laso-mini">Mini</option>
              <option value="laso-sedan">Sedan</option>
              <option value="laso-suv">SUV</option>
            </select>
            <select className="select" style={{ width: 130 }} value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }}>
              <option value="">All Payments</option>
              <option value="cash">Cash</option>
              <option value="wallet">Wallet</option>
              <option value="card">Card</option>
            </select>
            <input className="input" type="date" style={{ width: 140 }} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Start date" />
            <input className="input" type="date" style={{ width: 140 }} value={to} onChange={(e) => setTo(e.target.value)} aria-label="End date" />
            <label style={{ fontSize: 12, display: 'flex', gap: 5, alignItems: 'center' }}>
              <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
              Synthetic Rides
            </label>
            <button className="btn btn-sm" onClick={resetFilters}>Reset Filters</button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Summary scope: counts above reflect all ride statuses matching your non-status filters (OTPs never displayed).
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={load} />}
      {loading && !data ? (
        <LoadingState />
      ) : (
        <div className="card">
          {(data?.items || []).length === 0 ? (
            <EmptyState />
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ride ID & Status</th>
                      <th>Pickup & Destination</th>
                      <th>Distance / Time</th>
                      <th>Rider</th>
                      <th>Driver</th>
                      <th>Vehicle</th>
                      <th>Fare & Payment</th>
                      <th>Timestamps</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.items || []).map((r: any) => (
                      <tr key={r.id}>
                        <td>
                          <strong>{r.rideNumber}</strong>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.publicId}</div>
                          <div style={{ marginTop: 4 }}><StatusBadge status={r.statusName} /></div>
                        </td>
                        <td style={{ minWidth: 210, fontSize: 12 }}>
                          <div><span style={{ color: '#087A3E', fontWeight: 700 }}>●</span> {r.pickup?.address}</div>
                          <div style={{ marginTop: 3 }}><span style={{ color: '#B42318', fontWeight: 700 }}>●</span> {r.destination?.address}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          <div>{(((r.actualDistanceMeters ?? r.estimatedDistanceMeters) || 0) / 1000).toFixed(2)} km</div>
                          <div style={{ color: 'var(--text-muted)' }}>{Math.round(((r.actualDurationSeconds ?? r.estimatedDurationSeconds) || 0) / 60)} min</div>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {r.rider ? (
                            <>
                              <div><strong>{r.rider.fullName}</strong></div>
                              <div style={{ color: 'var(--text-muted)' }}>{r.rider.phoneMasked}</div>
                            </>
                          ) : '—'}
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {r.driver ? (
                            <>
                              <div><strong>{r.driver.fullName}</strong> ({r.driver.ratingAvg || 5}★)</div>
                              <div style={{ color: 'var(--text-muted)' }}>{r.driver.phoneMasked}</div>
                            </>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>Not Assigned</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12 }}>
                          <div>{r.vehicleCategorySlug}</div>
                          <div style={{ color: 'var(--text-muted)' }}>{r.vehicle ? `${r.vehicle.makeModel} · ${r.vehicle.plateNumber}` : '—'}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          <div><strong>{formatMoney(r.finalFareMinor, r.currencyCode)}</strong></div>
                          <div style={{ color: 'var(--text-muted)' }}>Fee {formatMoney(r.platformFeeMinor, r.currencyCode)} · {r.paymentMethod}/{r.paymentStatus}</div>
                        </td>
                        <td style={{ fontSize: 11 }}>
                          <div>Req: {formatDate(r.requestedAt)}</div>
                          {r.completedAt && <div>Done: {formatDate(r.completedAt)}</div>}
                          {r.canceledAt && <div>Cancel: {formatDate(r.canceledAt)}</div>}
                        </td>
                        <td>
                          <button className="btn btn-sm btn-navy" onClick={() => openRideDrawer(r.id)}>View Ride</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={data.page || 1} limit={data.limit || 15} total={data.total || 0} onPageChange={setPage} />
            </>
          )}
        </div>
      )}

      <DetailDrawer open={Boolean(selected)} onClose={() => setSelected(null)} title={`Ride ${selected?.rideNumber || ''}`}>
        {selected && (
          <div style={{ fontSize: 13 }}>
            <p><strong>Status:</strong> <StatusBadge status={selected.statusName} /> (Code {selected.statusCode})</p>
            <p><strong>Pickup:</strong> {selected.pickup?.address}</p>
            <p><strong>Destination:</strong> {selected.destination?.address}</p>
            <p><strong>Fare:</strong> {formatMoney(selected.finalFareMinor, selected.currencyCode)} (Commission: {formatMoney(selected.platformFeeMinor, selected.currencyCode)})</p>
            <p><strong>Encoded Route Polyline:</strong> <code style={{ wordBreak: 'break-all', fontSize: 11 }}>{selected.encodedPolyline || 'N/A'}</code></p>
            <h4 style={{ marginBottom: 6 }}>State Timeline</h4>
            <ul>
              {(selected.events || []).map((ev: any, i: number) => (
                <li key={i}>{ev.fromStatusCode} → {ev.toStatusCode} ({ev.actorType}) · {formatDate(ev.createdAt)}</li>
              ))}
            </ul>
            {[12, 14, 15, 16].includes(selected.statusCode) && (
              <div className="card" style={{ marginTop: 14 }}>
                <div className="form-field">
                  <label className="form-label">Authorized Cancellation Reason</label>
                  <input className="input" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                </div>
                <button className="btn btn-danger btn-sm" onClick={() => adminCancel(selected._id || selected.id)}>
                  Cancel Ride (Audited)
                </button>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export function OutstationRequestsPage() {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    pickupAddress: 'Clock Tower, Thimphu',
    destinationAddress: 'Paro Town Center',
    tripMode: 'one_way',
    requestedVehicleSlug: 'laso-suv',
    budgetMinor: '250000',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi.listOutstation({ status: status || undefined }));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    } finally {
      setLoading(false);
    }
  }, [status, notify]);

  useEffect(() => { void load(); }, [load]);

  const createReq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createOutstation({
        ...form,
        budgetMinor: Number(form.budgetMinor),
        isTestSynthetic: false,
      });
      notify('Outstation request created');
      setCreateOpen(false);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const acceptBid = async (requestId: string, bidId: string) => {
    try {
      await adminApi.acceptOutstationBid(requestId, bidId);
      notify('Accepted bid atomically; outstation trip booked');
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const sum = data?.summary || {};

  return (
    <div>
      <PageHeader
        title="Outstation Reports & Bidding"
        subtitle="Intercity requests separate from completed ride ledger, with atomic driver bid acceptance"
        actions={<button className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>+ Create Outstation Request</button>}
      />
      <div className="kpi-grid">
        <SummaryCard label="Total Requests" value={sum.total || 0} active={status === ''} onClick={() => setStatus('')} />
        <SummaryCard label="Created" value={sum.created || 0} active={status === 'created'} onClick={() => setStatus('created')} />
        <SummaryCard label="On Hold" value={sum.onHold || 0} active={status === 'on_hold'} onClick={() => setStatus('on_hold')} />
        <SummaryCard label="Booked" value={sum.booked || 0} active={status === 'booked'} onClick={() => setStatus('booked')} />
        <SummaryCard label="Completed" value={sum.completed || 0} active={status === 'completed'} onClick={() => setStatus('completed')} />
        <SummaryCard label="Cancelled" value={sum.cancelled || 0} active={status === 'cancelled'} onClick={() => setStatus('cancelled')} />
      </div>

      <div className="card">
        {loading ? (
          <LoadingState />
        ) : (data?.items || []).length === 0 ? (
          <EmptyState message="No outstation requests match this filter." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Request ID</th><th>Route</th><th>Type / Vehicle</th><th>Budget</th><th>Bids</th><th>Status</th><th>Scheduled</th></tr>
              </thead>
              <tbody>
                {(data?.items || []).map((r: any) => (
                  <tr key={r.id}>
                    <td><strong>{r.publicId}</strong><div style={{ fontSize: 11, color: 'var(--text-muted)' }}>By {r.postedByRole}</div></td>
                    <td style={{ fontSize: 12 }}>{r.pickup?.address} → {r.destination?.address}</td>
                    <td style={{ fontSize: 12 }}>{r.tripMode} · {r.requestedVehicleSlug} ({r.passengerCount} pax)</td>
                    <td>{formatMoney(r.budgetMinor, r.currencyCode)}</td>
                    <td style={{ fontSize: 12 }}>
                      {r.bidCount} bids
                      {(r.bids || []).map((b: any) => (
                        <div key={b.id} style={{ marginTop: 4 }}>
                          {formatMoney(b.amountMinor, b.currencyCode)} <StatusBadge status={b.status} />
                          {b.status === 'pending' && r.status === 'created' && (
                            <button className="btn btn-sm btn-primary" style={{ marginLeft: 6 }} onClick={() => acceptBid(r.id, b.id)}>Accept</button>
                          )}
                        </div>
                      ))}
                    </td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ fontSize: 12 }}>{formatDate(r.scheduledAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Outstation Request">
        <form onSubmit={createReq}>
          <div className="form-field"><label className="form-label">Pickup Address</label><input className="input" value={form.pickupAddress} onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })} required /></div>
          <div className="form-field"><label className="form-label">Destination Address</label><input className="input" value={form.destinationAddress} onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })} required /></div>
          <div className="grid-2">
            <div className="form-field">
              <label className="form-label">Trip Mode</label>
              <select className="select" value={form.tripMode} onChange={(e) => setForm({ ...form, tripMode: e.target.value })}>
                <option value="one_way">One-Way</option>
                <option value="round_trip">Round Trip</option>
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Vehicle Segment</label>
              <select className="select" value={form.requestedVehicleSlug} onChange={(e) => setForm({ ...form, requestedVehicleSlug: e.target.value })}>
                <option value="laso-sedan">Sedan</option>
                <option value="laso-suv">SUV</option>
                <option value="laso-tempo">Tempo Traveller</option>
              </select>
            </div>
          </div>
          <div className="form-field"><label className="form-label">Budget (minor units)</label><input className="input" type="number" value={form.budgetMinor} onChange={(e) => setForm({ ...form, budgetMinor: e.target.value })} required /></div>
          <button type="submit" className="btn btn-primary">Create Request</button>
        </form>
      </Modal>
    </div>
  );
}

export function PoolRideReportsPage() {
  const [cat, setCat] = useState('all');
  const [data, setData] = useState<any>(null);
  const { notify } = useToast();

  useEffect(() => {
    adminApi.poolRideReports({ reportCategory: cat !== 'all' ? cat : undefined }).then(setData).catch((err) => notify(extractErrorMessage(err), true));
  }, [cat, notify]);

  const st = data?.sharedTripTotals || {};
  const pt = data?.passengerBookingTotals || {};

  return (
    <div>
      <PageHeader title="Pool Ride Reports" subtitle="Tracks shared vehicle trips separately from passenger bookings to avoid double-counting" />
      <div className="kpi-grid">
        <SummaryCard label="Shared Vehicle Trips" value={st.sharedTripsCount || 0} active={cat === 'all'} onClick={() => setCat('all')} />
        <SummaryCard label="Completed Shared Trips" value={st.completedTrips || 0} active={cat === 'completed'} onClick={() => setCat('completed')} />
        <SummaryCard label="Ongoing Shared Trips" value={st.ongoingTrips || 0} active={cat === 'ongoing'} onClick={() => setCat('ongoing')} />
        <SummaryCard label="Passenger Bookings" value={pt.totalPassengerBookings || 0} foot={`${pt.totalBookedSeats || 0}/${pt.totalAvailableCapacitySeats || 0} seats`} />
      </div>
      <div className="card">
        {(data?.items || []).length === 0 ? (
          <EmptyState message="No pool rides recorded yet." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ride #</th><th>Status</th><th>Route</th><th>Seats</th><th>Fare</th><th>Requested</th></tr></thead>
              <tbody>
                {(data?.items || []).map((r: any) => (
                  <tr key={r.id}>
                    <td><strong>{r.rideNumber}</strong></td>
                    <td><StatusBadge status={r.statusName} /></td>
                    <td style={{ fontSize: 12 }}>{r.pickup?.address} → {r.destination?.address}</td>
                    <td>{r.poolBookedSeats || 1} / {r.poolTotalSeats || 4}</td>
                    <td>{formatMoney(r.finalFareMinor, r.currencyCode)}</td>
                    <td style={{ fontSize: 12 }}>{formatDate(r.requestedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
