import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { AsyncState, ConfirmDialog, formatDate, formatMoney, Modal, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function RidersPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; next: 'active' | 'suspended' | 'deleted'; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listRiders({ search: search || undefined, status: statusFilter || undefined, page, limit: 20 });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: string) => {
    try {
      setDetail(await adminApi.riderDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const applyStatus = async () => {
    if (!confirmTarget) return;
    try {
      await adminApi.updateRiderStatus(confirmTarget.id, confirmTarget.next);
      notify(`Updated rider status to ${confirmTarget.next}`);
      setConfirmTarget(null);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Riders Management" subtitle={`Registered consumer accounts (${total})`} />
      <div className="card">
        <div className="toolbar">
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search name, phone, LASO ID..." value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
          <select className="select" style={{ maxWidth: 160 }} value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}>
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deleted">Deleted</option>
          </select>
          <button className="btn" onClick={load}>Search</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Public ID</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Country</th>
                  <th>Rating</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r._id}>
                    <td>{r.publicId}</td>
                    <td>{r.fullName}</td>
                    <td>{r.phoneMasked || r.phoneE164}</td>
                    <td>{r.countryCode}</td>
                    <td>{Number(r.ratingAvg || 5).toFixed(1)}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => openDetail(r._id)}>Inspect</button>
                      {r.status !== 'suspended' ? (
                        <button className="btn btn-sm btn-danger" onClick={() => setConfirmTarget({ id: r._id, next: 'suspended', name: r.fullName })}>Suspend</button>
                      ) : (
                        <button className="btn btn-sm btn-primary" onClick={() => setConfirmTarget({ id: r._id, next: 'active', name: r.fullName })}>Reactivate</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
            <span style={{ color: 'var(--text-muted)' }}>Page {page} · Total {total}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
              <button className="btn btn-sm" disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Rider Profile: ${detail?.rider?.fullName || ''}`}>
        {detail && (
          <div>
            <p><strong>Public ID:</strong> {detail.rider?.publicId} · <strong>Status:</strong> {detail.rider?.status}</p>
            <p><strong>Wallet:</strong> {detail.wallet ? formatMoney(detail.wallet.availableBalanceMinor, detail.wallet.currencyCode) : 'N/A'} · <strong>Tickets:</strong> {detail.tickets?.length || 0}</p>
            <h4>Recent Rides ({detail.rides?.length || 0})</h4>
            <ul>
              {(detail.rides || []).map((rd: any) => (
                <li key={rd._id}>{rd.rideNumber} — {rd.statusName} — {formatMoney(rd.finalFareMinor, rd.currencyCode)} ({formatDate(rd.createdAt)})</li>
              ))}
            </ul>
            <h4>Recent Parcels ({detail.parcels?.length || 0})</h4>
            <ul>
              {(detail.parcels || []).map((pc: any) => (
                <li key={pc._id}>{pc.trackingCode} — {pc.status} — {formatMoney(pc.totalFareMinor, pc.currencyCode)}</li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Confirm Rider Account Action"
        message={`Change status of ${confirmTarget?.name} to "${confirmTarget?.next}"?`}
        danger={confirmTarget?.next !== 'active'}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={applyStatus}
      />
    </div>
  );
}
