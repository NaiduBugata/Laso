import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import {
  ConfirmDialog,
  EmptyState,
  formatDate,
  LoadingState,
  Modal,
  PageHeader,
  StatusBadge,
  SummaryCard,
  useToast,
} from '../components/UiPrimitives';

export function SupportReasonsPage() {
  const { notify } = useToast();
  const [reasons, setReasons] = useState<any[]>([]);
  const [form, setForm] = useState({ reasonType: '1', code: '', label: '', sortOrder: '10' });

  const load = useCallback(async () => {
    try { setReasons(await adminApi.listSupportReasons()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertSupportReason({ reasonType: Number(form.reasonType), code: form.code, label: form.label, sortOrder: Number(form.sortOrder) });
      notify('Support reason saved');
      setForm({ reasonType: '1', code: '', label: '', sortOrder: '10' });
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Manage Support & Cancellation Reasons" subtitle="Taxonomy Types 1–8 preserved cleanly for Rider & Driver compatibility" />
      <div className="card">
        <form onSubmit={save} className="toolbar">
          <select className="select" style={{ width: 190 }} value={form.reasonType} onChange={(e) => setForm({ ...form, reasonType: e.target.value })}>
            <option value="1">1: User Cancellation</option><option value="2">2: Driver Cancellation</option>
            <option value="3">3: User Support</option><option value="4">4: Driver Support</option>
            <option value="7">7: User Ticket</option><option value="8">8: Driver Ticket</option>
          </select>
          <input className="input" style={{ width: 160 }} placeholder="CODE (e.g. CHANGE_PLANS)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          <input className="input" style={{ width: 220 }} placeholder="Display label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required />
          <button type="submit" className="btn btn-primary btn-sm">Add / Update Reason</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Type</th><th>Code</th><th>English Label</th><th>Order</th><th>Status</th></tr></thead>
            <tbody>
              {reasons.map((r) => (
                <tr key={`${r.reasonType}-${r.code}`}>
                  <td>Type {r.reasonType}</td>
                  <td><code>{r.code}</code></td>
                  <td>{r.labelsI18n?.en || r.code}</td>
                  <td>{r.sortOrder}</td>
                  <td><StatusBadge status={r.isActive ? 'active' : 'inactive'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function RequiredActionsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState({ actionKey: '', title: '', targetAudience: 'driver', priority: 'high', blocking: false });

  const load = useCallback(async () => {
    try { setItems(await adminApi.listRequiredActions()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertRequiredAction(form);
      notify('Required action definition saved');
      setForm({ actionKey: '', title: '', targetAudience: 'driver', priority: 'high', blocking: false });
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Required Actions" subtitle="Configure whitelisted compliance & profile requirements without dynamic expression injection" />
      <div className="card">
        <form onSubmit={save} className="toolbar">
          <input className="input" style={{ width: 180 }} placeholder="action_key" value={form.actionKey} onChange={(e) => setForm({ ...form, actionKey: e.target.value })} required />
          <input className="input" style={{ width: 220 }} placeholder="Action Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <select className="select" style={{ width: 120 }} value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}>
            <option value="driver">Driver</option><option value="vehicle">Vehicle</option><option value="rider">Rider</option>
          </select>
          <label style={{ fontSize: 12, display: 'flex', gap: 5, alignItems: 'center' }}>
            <input type="checkbox" checked={form.blocking} onChange={(e) => setForm({ ...form, blocking: e.target.checked })} /> Blocking
          </label>
          <button type="submit" className="btn btn-primary btn-sm">Save Action</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Key</th><th>Title</th><th>Audience</th><th>Priority</th><th>Blocking</th><th>Status</th></tr></thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.actionKey}>
                  <td><code>{a.actionKey}</code></td>
                  <td><strong>{a.title}</strong></td>
                  <td>{a.targetAudience}</td>
                  <td>{a.priority}</td>
                  <td>{a.blocking ? 'Yes' : 'No'}</td>
                  <td><StatusBadge status={a.isActive ? 'active' : 'inactive'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LocationsHierarchyPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState({ countryCode: 'BT', level: 'district', code: '', name: '', parentCode: '' });

  const load = useCallback(async () => {
    try { setItems(await adminApi.listSubdivisions()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertSubdivision(form);
      notify('Administrative subdivision saved');
      setForm({ countryCode: 'BT', level: 'district', code: '', name: '', parentCode: '' });
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Countries, Districts & Cities" subtitle="Country-aware Bhutan Dzongkhag & City hierarchy independent of geo search availability" />
      <div className="card">
        <form onSubmit={save} className="toolbar">
          <input className="input" style={{ width: 80 }} value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value })} required />
          <select className="select" style={{ width: 120 }} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
            <option value="district">District</option><option value="state">State</option><option value="city">City / Town</option>
          </select>
          <input className="input" style={{ width: 170 }} placeholder="Code (bt-punakha-dz)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          <input className="input" style={{ width: 180 }} placeholder="Name (Punakha Dzongkhag)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <button type="submit" className="btn btn-primary btn-sm">Add / Update</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Country</th><th>Level</th><th>Name</th><th>Code</th><th>Parent</th><th>Timezone</th><th>Status</th></tr></thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.countryCode}</strong></td>
                  <td>{s.level}</td>
                  <td>{s.name}</td>
                  <td><code>{s.code}</code></td>
                  <td>{s.parentCode || '—'}</td>
                  <td>{s.timezone}</td>
                  <td><StatusBadge status={s.isActive ? 'active' : 'inactive'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SiteContentPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);

  const load = useCallback(async () => {
    try { setItems(await adminApi.listSiteContent()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertSiteContent(editing);
      notify('Site content updated');
      setEditing(null);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manage Site Content"
        subtitle="Manage unpublished policy drafts & announcements safely"
        actions={<button className="btn btn-primary btn-sm" onClick={() => setEditing({ key: 'announcement', locale: 'en', title: '', body: '', status: 'draft' })}>+ New Content</button>}
      />
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Key</th><th>Locale</th><th>Title</th><th>Version</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td><code>{c.key}</code></td>
                  <td>{c.locale}</td>
                  <td><strong>{c.title}</strong></td>
                  <td>v{c.version}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td><button className="btn btn-sm" onClick={() => setEditing(c)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Edit ${editing?.key || ''}`}>
        {editing && (
          <form onSubmit={save}>
            <div className="form-field"><label className="form-label">Title</label><input className="input" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} required /></div>
            <div className="form-field"><label className="form-label">Body</label><textarea className="textarea" rows={5} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} required /></div>
            <div className="form-field">
              <label className="form-label">Status</label>
              <select className="select" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary">Save Content</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function EmailTemplatesPage() {
  const { notify } = useToast();
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedKey, setSelectedKey] = useState('welcome_laso');
  const [preview, setPreview] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const list = await adminApi.listEmailTemplates();
      setTemplates(list);
      if (list.length > 0 && !list.find((t) => t.templateKey === selectedKey)) {
        setSelectedKey(list[0].templateKey);
      }
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  }, [notify, selectedKey]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!selectedKey) return;
    adminApi.previewEmailTemplate(selectedKey).then(setPreview).catch(() => {});
  }, [selectedKey]);

  const saveTpl = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertEmailTemplate(editing);
      notify('Email template saved');
      setEditing(null);
      void load();
      setPreview(await adminApi.previewEmailTemplate(editing.templateKey));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const currentTpl = templates.find((t) => t.templateKey === selectedKey);

  return (
    <div>
      <PageHeader
        title="Email Templates"
        subtitle="LaSO-branded templates with XSS-sanitized HTML preview & synthetic test variables (SMTP disabled until configured)"
        actions={currentTpl && <button className="btn btn-sm btn-navy" onClick={() => setEditing({ ...currentTpl })}>Edit Selected Template</button>}
      />
      <div className="grid-2">
        <div className="card">
          <label className="form-label">Select Template</label>
          <select className="select" value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)} style={{ marginBottom: 12 }}>
            {templates.map((t) => <option key={t.id} value={t.templateKey}>{t.name} ({t.templateKey})</option>)}
          </select>
          {currentTpl && (
            <div style={{ fontSize: 13 }}>
              <p><strong>Subject:</strong> {currentTpl.subject}</p>
              <p><strong>Status:</strong> <StatusBadge status={currentTpl.status} /> · Version v{currentTpl.version}</p>
              <p><strong>Variables:</strong> {(currentTpl.variables || []).map((v: string) => `{{${v}}}`).join(', ')}</p>
            </div>
          )}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0, fontSize: 14 }}>Sanitized Email Preview (Sandboxed iframe)</h3>
          {preview ? (
            <>
              <div style={{ fontSize: 12, marginBottom: 8 }}><strong>Subject:</strong> {preview.subject}</div>
              <iframe
                title="Email Preview"
                sandbox=""
                srcDoc={preview.renderedHtml}
                style={{ width: '100%', height: 260, border: '1px solid var(--border)', borderRadius: 8, background: '#fff' }}
              />
            </>
          ) : <EmptyState message="Select a template to preview." />}
        </div>
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Edit Template: ${editing?.name || ''}`}>
        {editing && (
          <form onSubmit={saveTpl}>
            <div className="form-field"><label className="form-label">Subject</label><input className="input" value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} required /></div>
            <div className="form-field"><label className="form-label">Body HTML (scripts stripped server-side)</label><textarea className="textarea" rows={5} value={editing.bodyHtml} onChange={(e) => setEditing({ ...editing, bodyHtml: e.target.value })} required /></div>
            <button type="submit" className="btn btn-primary">Save Version</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function SystemInfoPage() {
  const { notify } = useToast();
  const [info, setInfo] = useState<any>(null);

  const load = useCallback(async () => {
    try { setInfo(await adminApi.systemInfo()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const toGb = (bytes = 0) => `${(bytes / (1024 ** 3)).toFixed(2)} GB`;
  const toMb = (bytes = 0) => `${(bytes / (1024 ** 2)).toFixed(1)} MB`;

  return (
    <div>
      <PageHeader title="System Information" subtitle="Real Node.js, OS memory, CPU thread, disk & service metrics" actions={<button className="btn btn-sm" onClick={load}>Refresh</button>} />
      {!info ? <LoadingState /> : (
        <>
          <div className="kpi-grid">
            <SummaryCard label="RAM Usage" value={`${info.memory?.usagePct || 0}%`} foot={`${toGb(info.memory?.usedBytes)} / ${toGb(info.memory?.totalBytes)}`} />
            <SummaryCard label="Logical CPU Threads" value={info.cpu?.logicalThreads || 0} foot={`Load 1m: ${info.cpu?.loadAverage1m ?? 'N/A'}`} />
            <SummaryCard label="Disk Usage" value={info.storage?.disk ? `${info.storage.disk.usedPct}%` : 'Unavailable'} foot={info.storage?.disk ? `${toGb(info.storage.disk.usedBytes)} / ${toGb(info.storage.disk.totalBytes)}` : ''} />
            <SummaryCard label="Active Socket.IO" value={info.services?.activeSocketConnections || 0} foot={`Uptime ${info.runtime?.uptimeSeconds || 0}s`} />
          </div>
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Runtime & Process</h3>
              <p><strong>Framework:</strong> {info.runtime?.framework}</p>
              <p><strong>Node.js:</strong> {info.runtime?.nodeVersion} ({info.runtime?.platform}/{info.runtime?.arch})</p>
              <p><strong>Environment:</strong> <StatusBadge status={info.runtime?.environment} /></p>
              <p><strong>Heap Used:</strong> {toMb(info.memory?.heapUsedBytes)} / {toMb(info.memory?.heapTotalBytes)}</p>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Connected Services</h3>
              <p><strong>MongoDB ({info.services?.mongodbDbName}):</strong> <StatusBadge status={info.services?.mongodbConnected ? 'connected' : 'offline'} /></p>
              <p><strong>Redis ({info.services?.redisMode}):</strong> <StatusBadge status={info.services?.redisHealthy ? 'healthy' : 'degraded'} /></p>
              <p><strong>BullMQ Workers Enabled:</strong> <StatusBadge status={info.services?.workersEnabled ? 'active' : 'disabled'} /></p>
              <p><strong>Storage Provider:</strong> {info.storage?.provider}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function CacheManagementPage() {
  const { notify } = useToast();
  const [namespaces, setNamespaces] = useState<any[]>([]);
  const [targetNs, setTargetNs] = useState<string | null>(null);
  const [reason, setReason] = useState('Manual config cache refresh');

  const load = useCallback(async () => {
    try { setNamespaces(await adminApi.listCache()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const confirmInvalidate = async () => {
    if (!targetNs) return;
    try {
      const res = await adminApi.invalidateCache(targetNs, reason);
      notify(`Invalidated ${targetNs} (${res.deletedKeys} keys cleared)`);
      setTargetNs(null);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Safe Cache Management" subtitle="Whitelisted cache invalidation (sessions, OTP limits, dispatch locks & BullMQ queues are protected)" />
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Namespace</th><th>Redis Prefix</th><th>Description</th><th>Keys</th><th>Action</th></tr></thead>
            <tbody>
              {namespaces.map((n) => (
                <tr key={n.namespace}>
                  <td><strong>{n.label}</strong> <code>({n.namespace})</code></td>
                  <td><code>{n.prefix}</code></td>
                  <td style={{ fontSize: 12 }}>{n.description}</td>
                  <td>{n.approxKeys}</td>
                  <td><button className="btn btn-sm btn-danger" onClick={() => setTargetNs(n.namespace)}>Invalidate</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(targetNs)}
        title={`Invalidate Cache: ${targetNs || ''}`}
        message="Sessions, OTP counters, dispatch locks, and BullMQ queues will NOT be touched. Provide audit reason:"
        danger
        onCancel={() => setTargetNs(null)}
        onConfirm={confirmInvalidate}
      />
    </div>
  );
}

export function DevRideGeneratorPage() {
  const { notify } = useToast();
  const [runs, setRuns] = useState<any[]>([]);
  const [form, setForm] = useState({ count: '3', segmentSlug: 'laso-sedan', scenario: 'completed', regionSlug: 'thimphu' });

  const load = useCallback(async () => {
    try { setRuns(await adminApi.listGenRuns()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.generateTestRides({ ...form, count: Number(form.count) });
      notify('Generated isolated synthetic test rides (excluded from production dashboards)');
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const cleanup = async (runId: string) => {
    try {
      const res = await adminApi.cleanupGenRun(runId);
      notify(`Cleaned up ${res.deletedCount} synthetic rides from ${runId}`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Development Ride Generator" subtitle="Strictly isolated synthetic rides (disabled in staging/production; excluded from commercial totals by default)" />
      <div className="card">
        <form onSubmit={generate} className="toolbar">
          <input className="input" type="number" min={1} max={25} style={{ width: 90 }} value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} />
          <select className="select" style={{ width: 140 }} value={form.segmentSlug} onChange={(e) => setForm({ ...form, segmentSlug: e.target.value })}>
            <option value="laso-sedan">Sedan</option><option value="laso-mini">Mini</option><option value="laso-suv">SUV</option><option value="laso-bike">Bike</option>
          </select>
          <select className="select" style={{ width: 160 }} value={form.scenario} onChange={(e) => setForm({ ...form, scenario: e.target.value })}>
            <option value="completed">Completed</option><option value="requested">Requested</option>
            <option value="user_cancelled">User Cancelled</option><option value="no_driver">No Driver</option>
          </select>
          <button type="submit" className="btn btn-primary btn-sm">Generate Synthetic Rides</button>
        </form>
        {runs.length === 0 ? <EmptyState message="No synthetic test runs created." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Run ID</th><th>Scenario</th><th>Segment</th><th>Count</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.runId}>
                    <td><code>{r.runId}</code></td>
                    <td>{r.scenario}</td>
                    <td>{r.segmentSlug}</td>
                    <td>{r.generatedCount} / {r.requestedCount}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ fontSize: 12 }}>{formatDate(r.createdAt)}</td>
                    <td>{r.status !== 'cleaned' && <button className="btn btn-sm btn-danger" onClick={() => cleanup(r.runId)}>Clean Up Run</button>}</td>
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
