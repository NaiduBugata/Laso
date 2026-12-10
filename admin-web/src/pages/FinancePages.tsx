import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { AsyncState, formatDate, formatMoney, Modal, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function PaymentsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refundModal, setRefundModal] = useState<any>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Customer billing adjustment');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, rf] = await Promise.all([adminApi.listPayments({ page: 1, limit: 50 }), adminApi.listRefunds()]);
      setItems(p.items || []);
      setRefunds(rf || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModal) return;
    try {
      await adminApi.createRefund(refundModal._id, Number(refundAmount), refundReason);
      notify('Refund credited atomically to wallet ledger');
      setRefundModal(null);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Payments & Refunds" subtitle="Gateway captures, sandbox transactions and balanced refunds" />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Payment Intents ({items.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Gateway / Context</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p._id}>
                    <td><code>{p._id.slice(-8)}</code></td>
                    <td>{p.gateway} · {p.contextType}</td>
                    <td>{formatMoney(p.amountMinor, p.currencyCode)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>{formatDate(p.createdAt)}</td>
                    <td>
                      {p.status === 'captured' && (
                        <button className="btn btn-sm btn-danger" onClick={() => { setRefundModal(p); setRefundAmount(String(p.amountMinor)); }}>
                          Issue Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Processed Refunds ({refunds.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Payment</th>
                  <th>Amount</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((rf) => (
                  <tr key={rf._id}>
                    <td><code>{String(rf.paymentId).slice(-8)}</code></td>
                    <td>{formatMoney(rf.amountMinor, rf.currencyCode)}</td>
                    <td>{rf.reason}</td>
                    <td><StatusBadge status={rf.status} /></td>
                    <td>{formatDate(rf.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AsyncState>

      <Modal open={Boolean(refundModal)} onClose={() => setRefundModal(null)} title="Create Balanced Wallet Refund">
        <form onSubmit={submitRefund}>
          <div className="form-field">
            <label className="form-label">Refund Amount (Minor Units)</label>
            <input className="input" type="number" min={1} max={refundModal?.amountMinor} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label">Audit Reason</label>
            <input className="input" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-danger">Confirm Refund</button>
        </form>
      </Modal>
    </div>
  );
}

export function WalletsAndLedgerPage() {
  const { notify } = useToast();
  const [wallets, setWallets] = useState<any[]>([]);
  const [txns, setTxns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<any>(null);
  const [adjAmount, setAdjAmount] = useState('5000');
  const [adjReason, setAdjReason] = useState('Manual reconciliation credit');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [w, t] = await Promise.all([adminApi.listWallets({ page: 1, limit: 40 }), adminApi.listLedgerTransactions({ page: 1, limit: 40 })]);
      setWallets(w.items || []);
      setTxns(t.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await adminApi.adjustWallet({
        ownerType: adjustTarget.ownerType,
        ownerId: adjustTarget.ownerId,
        amountMinor: Number(adjAmount),
        currencyCode: adjustTarget.currencyCode || 'BTN',
        reason: adjReason,
        idempotencyKey: `adj-${Date.now()}`,
      });
      notify('Balanced double-entry wallet adjustment posted');
      setAdjustTarget(null);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Wallets & Double-Entry Ledger" subtitle="Inspect balances and post audited ledger adjustments (never direct balance overwrites)" />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Account Wallets ({wallets.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Owner</th>
                  <th>Currency</th>
                  <th>Available</th>
                  <th>Held</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w) => (
                  <tr key={w._id}>
                    <td>{w.ownerType} · <code>{String(w.ownerId).slice(-8)}</code></td>
                    <td>{w.currencyCode}</td>
                    <td><strong>{formatMoney(w.availableBalanceMinor, w.currencyCode)}</strong></td>
                    <td>{formatMoney(w.heldBalanceMinor, w.currencyCode)}</td>
                    <td><button className="btn btn-sm btn-navy" onClick={() => setAdjustTarget(w)}>Adjust Ledger</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Ledger Transactions ({txns.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Direction</th>
                  <th>Amount</th>
                  <th>Note</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {txns.map((tx) => (
                  <tr key={tx._id}>
                    <td>{tx.txnType}</td>
                    <td><StatusBadge status={tx.direction} /></td>
                    <td>{formatMoney(tx.amountMinor, tx.currencyCode)}</td>
                    <td>{tx.note}</td>
                    <td>{formatDate(tx.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AsyncState>

      <Modal open={Boolean(adjustTarget)} onClose={() => setAdjustTarget(null)} title="Balanced Ledger Adjustment">
        <form onSubmit={submitAdjustment}>
          <div className="form-field">
            <label className="form-label">Signed Amount in Minor Units (+ credit / - debit)</label>
            <input className="input" type="number" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label">Audit Reason</label>
            <input className="input" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary">Post Journal Entry</button>
        </form>
      </Modal>
    </div>
  );
}

export function DriverEarningsPage() {
  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listDrivers({ kycStatus: 'approved', page: 1, limit: 50 });
      setDrivers(res.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader title="Driver Earnings & Trip Performance" subtitle="Approved fleet trip volume & rating audit" />
      <div className="card">
        <AsyncState loading={loading} error={error} empty={drivers.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Region</th>
                  <th>Completed Trips</th>
                  <th>Rating</th>
                  <th>Acceptance / Cancel</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d._id}>
                    <td><strong>{d.fullName}</strong></td>
                    <td>{d.serviceRegionSlug}</td>
                    <td>{d.totalTrips || 0}</td>
                    <td>★ {Number(d.ratingAvg || 5).toFixed(2)}</td>
                    <td>{d.acceptanceRate || 100}% / {d.cancellationRate || 0}%</td>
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

export function PayoutsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminApi.listPayouts(status || undefined));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async (id: string) => {
    try {
      await adminApi.approvePayout(id, `BANK-${Date.now()}`);
      notify('Payout marked paid');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const reject = async (id: string) => {
    try {
      await adminApi.rejectPayout(id, 'Rejected by Finance officer');
      notify('Payout rejected and driver wallet hold reversed cleanly');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const runBatch = async () => {
    try {
      const res = await adminApi.batchPayouts();
      notify(`Processed ${res.processed} queued payouts`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Driver Payouts & Settlements"
        subtitle="Approve, batch settle or reject driver payout holds with atomic wallet reversal"
        actions={<button className="btn btn-primary" onClick={runBatch}>Approve All Queued Batch</button>}
      />
      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ maxWidth: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="queued">Queued</option>
            <option value="paid">Paid</option>
            <option value="failed">Rejected / Failed</option>
          </select>
          <button className="btn" onClick={load}>Filter</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Driver ID</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reference</th>
                  <th>Requested</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p._id}>
                    <td><code>{String(p.driverId).slice(-8)}</code></td>
                    <td><strong>{formatMoney(p.amountMinor, p.currencyCode)}</strong></td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>{p.gatewayPayoutRef || '—'}</td>
                    <td>{formatDate(p.createdAt)}</td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      {p.status === 'queued' && (
                        <>
                          <button className="btn btn-sm btn-primary" onClick={() => approve(p._id)}>Approve</button>
                          <button className="btn btn-sm btn-danger" onClick={() => reject(p._id)}>Reject & Reverse</button>
                        </>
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
