import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AsyncState, formatDate, formatMoney, Modal, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function PromotionsPage() {
  const { notify } = useToast();
  const [promos, setPromos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage');
  const [discountValue, setDiscountValue] = useState('20');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPromos(await adminApi.listPromos());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createPromo({ code: code.trim().toUpperCase(), discountType, discountValue: Number(discountValue), maxUses: 1000, isActive: true });
      notify('Promo code created');
      setCode('');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggle = async (p: any) => {
    try {
      await adminApi.updatePromo(p._id, { isActive: !p.isActive });
      notify('Promo status updated');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Promotions & Coupons" subtitle="Create server-validated percentage and flat discount promo codes" />
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Create Promo Code</h3>
          <form onSubmit={create}>
            <div className="form-field">
              <label className="form-label">Promo Code</label>
              <input className="input" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="THIMPHU25" />
            </div>
            <div className="form-field">
              <label className="form-label">Discount Type</label>
              <select className="select" value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'flat')}>
                <option value="percentage">Percentage (%)</option>
                <option value="flat">Flat (Minor Units)</option>
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Value</label>
              <input className="input" type="number" min={1} required value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">Create Promo</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Existing Promo Codes</h3>
          <AsyncState loading={loading} error={error} empty={promos.length === 0} onRetry={load}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Discount</th>
                    <th>Uses</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {promos.map((p) => (
                    <tr key={p._id}>
                      <td><strong>{p.code}</strong></td>
                      <td>{p.discountType === 'percentage' ? `${p.discountValue}%` : formatMoney(p.discountValue, p.currencyCode || 'BTN')}</td>
                      <td>{p.currentUses ?? p.usedCount ?? 0} / {p.globalMaxUses ?? p.maxUses ?? '∞'}</td>
                      <td><StatusBadge status={p.isActive ? 'active' : 'inactive'} /></td>
                      <td><button className="btn btn-sm" onClick={() => toggle(p)}>{p.isActive ? 'Deactivate' : 'Activate'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>
        </div>
      </div>
    </div>
  );
}

export function RewardsPage() {
  const { notify } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState('monthly-saver');
  const [priceMinor, setPriceMinor] = useState('19900');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await adminApi.rewardsOverview());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const upsertPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertRidePassPlan({ planCode: slug.toUpperCase(), name: 'LaSO Monthly Saver', priceMinor: Number(priceMinor), validityDays: 30, ridesIncluded: 20, currencyCode: 'BTN', isActive: true });
      notify('Ride Pass plan saved');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Rewards, Referrals & Ride Pass" subtitle="Manage Ride Pass plans, active subscriptions, referrals and LaSO Coins ledger" />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Upsert Ride Pass Plan</h3>
            <form onSubmit={upsertPlan}>
              <div className="form-field">
                <label className="form-label">Plan Slug</label>
                <input className="input" value={slug} onChange={(e) => setSlug(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Price (Minor Units)</label>
                <input className="input" type="number" value={priceMinor} onChange={(e) => setPriceMinor(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary">Save Plan</button>
            </form>
            <h4>Plans ({data?.plans?.length || 0})</h4>
            <ul>
              {(data?.plans || []).map((pl: any) => (
                <li key={pl._id}><strong>{pl.planCode}</strong> — {formatMoney(pl.priceMinor, pl.currencyCode)} · {pl.ridesIncluded ?? pl.ridesQuota} rides</li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Referrals & Active Passes</h3>
            <p>Active Subscriptions: <strong>{data?.activePasses?.length || 0}</strong> · Referral Records: <strong>{data?.referrals?.length || 0}</strong></p>
            <h4>Recent Coin / Reward Ledger</h4>
            <ul>
              {(data?.rewardTransactions || []).slice(0, 10).map((rt: any) => (
                <li key={rt._id}>{rt.sourceType} · {rt.coinsDelta > 0 ? `+${rt.coinsDelta}` : rt.coinsDelta} coins — {rt.note}</li>
              ))}
            </ul>
          </div>
        </div>
      </AsyncState>
    </div>
  );
}

export function NotificationsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<'user' | 'driver'>('user');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [regionSlug, setRegionSlug] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminApi.listNotifications());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApi.sendNotification({ recipientRole: targetType, title, body, ...(regionSlug ? { regionSlug } : {}) });
      notify(`Dispatched ${res.sentCount} notifications cleanly`);
      setTitle('');
      setBody('');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Notifications & Announcements" subtitle="Targeted Rider, Driver & regional announcements" />
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Send Targeted Notification</h3>
          <form onSubmit={send}>
            <div className="form-field">
              <label className="form-label">Audience</label>
              <select className="select" value={targetType} onChange={(e) => setTargetType(e.target.value as 'user' | 'driver')}>
                <option value="user">Consumers (Riders)</option>
                <option value="driver">Drivers Fleet</option>
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Region Filter (Optional)</label>
              <input className="input" value={regionSlug} onChange={(e) => setRegionSlug(e.target.value)} placeholder="thimphu" />
            </div>
            <div className="form-field">
              <label className="form-label">Title</label>
              <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label">Message</label>
              <textarea className="textarea" rows={3} required value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">Dispatch Announcement</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Delivery Log ({items.length})</h3>
          <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Audience</th>
                    <th>Title</th>
                    <th>Body</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {items.slice(0, 20).map((n) => (
                    <tr key={n._id}>
                      <td><StatusBadge status={n.recipientRole || n.targetType} /></td>
                      <td>{n.title}</td>
                      <td>{n.body}</td>
                      <td>{formatDate(n.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>
        </div>
      </div>
    </div>
  );
}

export function SupportTicketsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [replyText, setReplyText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listSupportTickets({ status: statusFilter || undefined, reporterRole: roleFilter || undefined, page: 1, limit: 50 });
      setItems(res.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roleFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const inspect = async (id: string) => {
    try {
      setDetail(await adminApi.ticketDetail(id));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const reply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?._id || !replyText.trim()) return;
    try {
      await adminApi.replyTicket(detail._id, replyText.trim());
      notify('Support reply posted');
      setReplyText('');
      await inspect(detail._id);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const setTicketStatus = async (status: string) => {
    if (!detail?._id) return;
    try {
      await adminApi.updateTicket(detail._id, { status });
      notify(`Ticket marked ${status}`);
      await inspect(detail._id);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Support Tickets" subtitle="Consumer & Driver ticket triage and threaded responses" />
      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ maxWidth: 160 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <select className="select" style={{ maxWidth: 160 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All Reporters</option>
            <option value="user">Consumers</option>
            <option value="driver">Drivers</option>
          </select>
          <button className="btn" onClick={load}>Filter</button>
        </div>

        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Reporter</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t._id}>
                    <td><strong>{t.subject}</strong></td>
                    <td>{t.reporterRole}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{formatDate(t.createdAt)}</td>
                    <td><button className="btn btn-sm btn-navy" onClick={() => inspect(t._id)}>Open Thread</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.subject || 'Ticket'}>
        {detail && (
          <div>
            <p>{detail.description}</p>
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              <button className="btn btn-sm" onClick={() => setTicketStatus('in_progress')}>Mark In Progress</button>
              <button className="btn btn-sm btn-primary" onClick={() => setTicketStatus('resolved')}>Resolve Ticket</button>
            </div>
            <h4>Conversation Thread</h4>
            <div style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 12 }}>
              {(detail.messages || []).map((m: any) => (
                <div key={m._id} style={{ padding: '6px 10px', background: 'var(--surface-alt)', borderRadius: 8, marginBottom: 6 }}>
                  <strong>{m.senderRole}:</strong> {m.body || m.message}
                </div>
              ))}
            </div>
            <form onSubmit={reply} style={{ display: 'flex', gap: 8 }}>
              <input className="input" required value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write support reply..." />
              <button type="submit" className="btn btn-primary">Send Reply</button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function SafetySosPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminApi.listSos());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const h = (e: Event) => {
      if ((e as CustomEvent).detail?.event === 'admin:sos_alert') void load();
    };
    window.addEventListener('laso:admin-socket', h);
    return () => window.removeEventListener('laso:admin-socket', h);
  }, [load]);

  const ack = async (id: string) => {
    try {
      await adminApi.acknowledgeSos(id, 'Safety responder assigned');
      notify('SOS acknowledged');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const resolve = async (id: string, status: 'resolved' | 'false_alarm') => {
    try {
      await adminApi.resolveSos(id, status, 'Incident closed cleanly');
      notify(`SOS marked ${status}`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Safety & Emergency SOS" subtitle="Real-time emergency incident tracking & responder resolution" />
      <div className="card">
        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ride ID</th>
                  <th>Triggered By</th>
                  <th>Coordinates</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s._id}>
                    <td><code>{String(s.rideId).slice(-8)}</code></td>
                    <td>{s.triggeredByRole}</td>
                    <td>{s.location?.coordinates ? `${s.location.coordinates[1]?.toFixed(4)}, ${s.location.coordinates[0]?.toFixed(4)}` : '—'}</td>
                    <td><StatusBadge status={s.status} /></td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      {s.status === 'active' && <button className="btn btn-sm btn-navy" onClick={() => ack(s._id)}>Acknowledge</button>}
                      {s.status !== 'resolved' && s.status !== 'false_alarm' && (
                        <>
                          <button className="btn btn-sm btn-primary" onClick={() => resolve(s._id, 'resolved')}>Resolve</button>
                          <button className="btn btn-sm" onClick={() => resolve(s._id, 'false_alarm')}>False Alarm</button>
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

export function ReportsPage() {
  const { notify } = useToast();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await adminApi.reportSummary({}));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const downloadCsv = async (dataset: string) => {
    try {
      const csv = await adminApi.exportCsv(dataset);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laso-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${dataset}.csv`);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports & Analytics Exports"
        subtitle="MongoDB aggregated KPIs, currency-isolated financials and CSV/Excel-ready exports"
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => downloadCsv('rides')}>Export Rides CSV</button>
            <button className="btn btn-navy" onClick={() => downloadCsv('parcels')}>Export Parcels CSV</button>
            <button className="btn" onClick={() => downloadCsv('payments')}>Export Payments CSV</button>
            <button className="btn" onClick={() => downloadCsv('audit_logs')}>Export Audit CSV</button>
          </div>
        }
      />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Rides by Lifecycle Status</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Status</th><th>Count</th></tr>
                </thead>
                <tbody>
                  {(report?.rideByStatus || []).map((r: any) => (
                    <tr key={r._id}><td>{r._id}</td><td>{r.count}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Vehicle Category Utilization</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Vehicle Category</th><th>Trips</th></tr>
                </thead>
                <tbody>
                  {(report?.categoryUsage || []).map((c: any) => (
                    <tr key={c._id}><td><code>{c._id}</code></td><td>{c.count}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </AsyncState>
    </div>
  );
}

export function AdminUsersPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('ops_dispatch');
  const [password, setPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await adminApi.listAdminUsers());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createAdminUser({ email, fullName, role, password });
      notify('Administrator created');
      setEmail('');
      setFullName('');
      setPassword('');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggleActive = async (a: any) => {
    try {
      await adminApi.updateAdminUser(a._id, { isActive: !a.isActive });
      notify('Administrator status updated');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Administrator Accounts" subtitle="Create and suspend role-scoped operational administrators (Super Admin only)" />
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Create Administrator</h3>
          <form onSubmit={create}>
            <div className="form-field"><label className="form-label">Full Name</label><input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div className="form-field"><label className="form-label">Email</label><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="form-field">
              <label className="form-label">Role</label>
              <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="ops_dispatch">Operations Dispatch</option>
                <option value="kyc_reviewer">KYC Reviewer</option>
                <option value="finance">Finance</option>
                <option value="support">Support</option>
                <option value="read_only">Read Only</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div className="form-field"><label className="form-label">Initial Password (min 12 chars)</label><input className="input" type="password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <button type="submit" className="btn btn-primary">Create Admin</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Administrators ({items.length})</h3>
          <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name / Email</th><th>Role</th><th>MFA</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {items.map((a) => (
                    <tr key={a._id}>
                      <td><strong>{a.fullName}</strong><br /><small>{a.email}</small></td>
                      <td>{a.role}</td>
                      <td>{a.mfaEnabled ? 'Enabled' : 'Disabled'}</td>
                      <td><StatusBadge status={a.isActive ? 'active' : 'suspended'} /></td>
                      <td><button className="btn btn-sm" onClick={() => toggleActive(a)}>{a.isActive ? 'Suspend' : 'Activate'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>
        </div>
      </div>
    </div>
  );
}

export function RolesPage() {
  const [roles, setRoles] = useState<Array<{ role: string; permissions: string[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .listRoles()
      .then((res) => setRoles(Array.isArray(res) ? res : Object.entries(res || {}).map(([role, permissions]) => ({ role, permissions: permissions as string[] }))))
      .catch((e) => setError(extractErrorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader title="Roles & RBAC Permissions" subtitle="Backend-enforced role authorization matrix" />
      <AsyncState loading={loading} error={error}>
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Role</th><th>Permissions</th></tr></thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.role}>
                    <td><strong>{r.role}</strong></td>
                    <td>{(r.permissions || []).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AsyncState>
    </div>
  );
}

export function AuditLogsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [action, setAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAuditLogs({ action: action || undefined, page: 1, limit: 60 });
      setItems(res.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [action]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader title="Immutable Audit Logs" subtitle="Every security, KYC, pricing, ledger & dispatch intervention" />
      <div className="card">
        <div className="toolbar">
          <input className="input" style={{ maxWidth: 240 }} placeholder="Filter action (e.g. ADMIN_LOGIN)" value={action} onChange={(e) => setAction(e.target.value)} />
          <button className="btn" onClick={load}>Filter</button>
        </div>
        <AsyncState loading={loading} error={error} empty={items.length === 0} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Resource</th><th>Metadata</th></tr></thead>
              <tbody>
                {items.map((l) => (
                  <tr key={l._id}>
                    <td>{formatDate(l.createdAt)}</td>
                    <td>{l.actorType} ({l.actorRole || l.actorId})</td>
                    <td><strong>{l.action}</strong></td>
                    <td>{l.resourceType} {l.resourceId}</td>
                    <td><code style={{ fontSize: 11 }}>{JSON.stringify(l.metadata || {})}</code></td>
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

export function SettingsPage() {
  const { admin, refreshProfile } = useAuth();
  const { notify } = useToast();
  const [configs, setConfigs] = useState<any[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  useEffect(() => {
    adminApi.listConfigs().then(setConfigs).catch(() => {});
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      notify('Password updated cleanly');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const startMfa = async () => {
    try {
      const res = await adminApi.setupMfa();
      setMfaSecret(res.secretBase32);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.verifyMfa(mfaCode);
      notify('TOTP MFA enabled on your account');
      setMfaSecret(null);
      setMfaCode('');
      await refreshProfile();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="System Settings & Admin Security" subtitle="Manage TOTP MFA, account password and platform feature flags" />
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Account Security ({admin?.email})</h3>
          <p><strong>MFA Status:</strong> <StatusBadge status={admin?.mfaEnabled ? 'active' : 'pending'} /></p>
          {!admin?.mfaEnabled && !mfaSecret && (
            <button className="btn btn-navy" onClick={startMfa} style={{ marginBottom: 14 }}>Enable TOTP MFA</button>
          )}
          {mfaSecret && (
            <form onSubmit={confirmMfa} className="card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12 }}>Add secret to Authenticator App: <code>{mfaSecret}</code></div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input className="input" placeholder="6-digit TOTP" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} required />
                <button type="submit" className="btn btn-primary">Verify MFA</button>
              </div>
            </form>
          )}

          <form onSubmit={changePassword}>
            <div className="form-field"><label className="form-label">Current Password</label><input className="input" type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
            <div className="form-field"><label className="form-label">New Password</label><input className="input" type="password" minLength={12} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
            <button type="submit" className="btn btn-primary">Update Password</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Platform App Config Records</h3>
          {configs.map((cfg) => (
            <div key={cfg.key} style={{ marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
              <strong>{cfg.key}</strong>
              <pre style={{ margin: '4px 0 0', fontSize: 11, whiteSpace: 'pre-wrap' }}>{JSON.stringify(cfg.value, null, 2)}</pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
