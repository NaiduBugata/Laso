import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import {
  EmptyState,
  formatMoney,
  LoadingState,
  Modal,
  PageHeader,
  StatusBadge,
  SummaryCard,
  useToast,
} from '../components/UiPrimitives';

export function ManageSegmentsPage() {
  const { notify } = useToast();
  const [segments, setSegments] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSegments(await adminApi.listVehicleCategories());
    } catch (err) {
      notify(extractErrorMessage(err), true);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const moveOrder = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= segments.length) return;
    const copy = [...segments];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setSegments(copy);
    try {
      await adminApi.reorderSegments(copy.map((s) => s.slug));
      notify('Segment display order saved to MongoDB');
    } catch (err) {
      notify(extractErrorMessage(err), true);
      void load();
    }
  };

  const toggleFlag = async (seg: any, field: 'isActive' | 'subscriptionEnabled') => {
    try {
      await adminApi.upsertVehicleCategory(seg.slug, { [field]: !seg[field] });
      notify(`Updated ${seg.displayName}`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertVehicleCategory(editing.slug, {
        displayName: editing.displayName,
        groupSlug: editing.groupSlug,
        passengerCapacity: Number(editing.passengerCapacity),
        maxWeightKg: Number(editing.maxWeightKg),
        isActive: editing.isActive,
        subscriptionEnabled: editing.subscriptionEnabled,
      });
      notify('Segment saved');
      setEditing(null);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manage Vehicle Segments"
        subtitle="Two-column segment cards with persisted display order, group links & subscription state"
        actions={
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setEditing({ slug: 'laso-custom', displayName: 'New Segment', groupSlug: 'standard', passengerCapacity: 4, maxWeightKg: 40, isActive: true, subscriptionEnabled: false })}
          >
            + Add Segment
          </button>
        }
      />
      {loading ? (
        <LoadingState />
      ) : (
        <div className="grid-2">
          {segments.map((s, idx) => (
            <div key={s.slug} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{s.displayName}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Slug: <code>{s.slug}</code> · Order #{s.sortOrder || idx + 1} · Group: {s.groupSlug || 'standard'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <StatusBadge status={s.isActive ? 'active' : 'inactive'} />
                  <span className="badge badge-info">{s.serviceLine}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, fontSize: 12, marginTop: 10, color: 'var(--text-muted)' }}>
                <span>Passengers: <strong>{s.passengerCapacity}</strong></span>
                <span>Max Cargo: <strong>{s.maxWeightKg} kg</strong></span>
                <span>Subscription: <strong>{s.subscriptionEnabled ? 'Enabled' : 'Disabled'}</strong></span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                <button className="btn btn-sm" onClick={() => setEditing(s)}>Edit</button>
                <button className="btn btn-sm" onClick={() => toggleFlag(s, 'isActive')}>{s.isActive ? 'Deactivate' : 'Activate'}</button>
                <button className="btn btn-sm" onClick={() => toggleFlag(s, 'subscriptionEnabled')}>{s.subscriptionEnabled ? 'Disable Sub' : 'Enable Sub'}</button>
                <button className="btn btn-sm" disabled={idx === 0} onClick={() => moveOrder(idx, -1)}>Up</button>
                <button className="btn btn-sm" disabled={idx === segments.length - 1} onClick={() => moveOrder(idx, 1)}>Down</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Edit Segment ${editing?.slug || ''}`}>
        {editing && (
          <form onSubmit={saveEdit}>
            <div className="form-field"><label className="form-label">Display Name</label><input className="input" value={editing.displayName} onChange={(e) => setEditing({ ...editing, displayName: e.target.value })} required /></div>
            <div className="form-field"><label className="form-label">Group Slug</label><input className="input" value={editing.groupSlug || 'standard'} onChange={(e) => setEditing({ ...editing, groupSlug: e.target.value })} /></div>
            <div className="grid-2">
              <div className="form-field"><label className="form-label">Passenger Capacity</label><input className="input" type="number" value={editing.passengerCapacity} onChange={(e) => setEditing({ ...editing, passengerCapacity: e.target.value })} /></div>
              <div className="form-field"><label className="form-label">Max Cargo (kg)</label><input className="input" type="number" value={editing.maxWeightKg} onChange={(e) => setEditing({ ...editing, maxWeightKg: e.target.value })} /></div>
            </div>
            <button type="submit" className="btn btn-primary">Save Segment</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function SegmentGroupingPage() {
  const { notify } = useToast();
  const [groups, setGroups] = useState<any[]>([]);
  const [form, setForm] = useState({ slug: '', displayName: '', parentSlug: '', sortOrder: '10', childCategorySlugs: 'laso-sedan' });

  const load = useCallback(async () => {
    try { setGroups(await adminApi.listVehicleGroups()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const saveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertVehicleGroup({
        slug: form.slug,
        displayName: form.displayName,
        parentSlug: form.parentSlug || null,
        sortOrder: Number(form.sortOrder),
        childCategorySlugs: form.childCategorySlugs.split(',').map((s) => s.trim()).filter(Boolean),
      });
      notify('Segment group saved');
      setForm({ slug: '', displayName: '', parentSlug: '', sortOrder: '10', childCategorySlugs: '' });
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Segment Grouping" subtitle="Group vehicle segments cleanly without breaking consumer wire identifiers" />
      <div className="card">
        <form onSubmit={saveGroup} className="toolbar">
          <input className="input" style={{ width: 150 }} placeholder="slug (economy)" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required />
          <input className="input" style={{ width: 170 }} placeholder="Display Name" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required />
          <input className="input" style={{ width: 140 }} placeholder="Parent slug (opt)" value={form.parentSlug} onChange={(e) => setForm({ ...form, parentSlug: e.target.value })} />
          <input className="input" style={{ width: 220 }} placeholder="Categories csv" value={form.childCategorySlugs} onChange={(e) => setForm({ ...form, childCategorySlugs: e.target.value })} />
          <button type="submit" className="btn btn-primary btn-sm">Save Group</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Group</th><th>Parent</th><th>Child Segments</th><th>Status</th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.slug}>
                  <td><strong>{g.displayName}</strong> <code>({g.slug})</code></td>
                  <td>{g.parentSlug || 'Root'}</td>
                  <td>{(g.childCategorySlugs || []).join(', ') || '—'}</td>
                  <td><StatusBadge status={g.isActive ? 'active' : 'inactive'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function VehicleModelsPage({ isOutstation }: { isOutstation: boolean }) {
  const { notify } = useToast();
  const [models, setModels] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', manufacturer: '', model: '', segmentSlug: 'laso-sedan', wheels: '4', fuelType: 'petrol', passengerCapacity: '4', cargoCapacityKg: '50' });

  const load = useCallback(async () => {
    try { setModels(await adminApi.listVehicleModels(isOutstation ? 'true' : undefined)); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [isOutstation, notify]);

  useEffect(() => { void load(); }, [load]);

  const createModel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createVehicleModel({
        ...form,
        wheels: Number(form.wheels),
        passengerCapacity: Number(form.passengerCapacity),
        cargoCapacityKg: Number(form.cargoCapacityKg),
        isOutstationModel: isOutstation,
      });
      notify('Vehicle model catalog entry saved');
      setOpen(false);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const changeStatus = async (id: string, status: 'active' | 'inactive' | 'archived') => {
    try {
      await adminApi.updateVehicleModelStatus(id, status);
      notify(`Model marked ${status}`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title={isOutstation ? 'Outstation Vehicle Types' : 'Vehicle Type Catalog'}
        subtitle={isOutstation ? 'Intercity & group vehicle catalog with explicit rate units & allowances' : 'Manufacturer & model catalog separate from driver-owned vehicles'}
        actions={<button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>+ Add Vehicle Type</button>}
      />
      <div className="card">
        {models.length === 0 ? <EmptyState /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Make / Model</th><th>Segment</th><th>Specs</th><th>Outstation Config</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.name}</strong></td>
                    <td>{m.manufacturer} {m.model}</td>
                    <td><code>{m.segmentSlug}</code></td>
                    <td style={{ fontSize: 12 }}>{m.wheels}W · {m.fuelType} · {m.passengerCapacity} pax · {m.cargoCapacityKg}kg</td>
                    <td style={{ fontSize: 12 }}>
                      {m.outstationPricing
                        ? `${formatMoney(m.outstationPricing.oneWayRateMinor, m.outstationPricing.currencyCode)}/km (1-way) · Min ${m.outstationPricing.minimumDistanceKm}km`
                        : m.isOutstationModel ? 'Configured' : 'Standard'}
                    </td>
                    <td><StatusBadge status={m.status} /></td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm" onClick={() => changeStatus(m.id, m.status === 'active' ? 'inactive' : 'active')}>
                        {m.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => changeStatus(m.id, 'archived')}>Archive</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add Vehicle Model">
        <form onSubmit={createModel}>
          <div className="grid-2">
            <div className="form-field"><label className="form-label">Manufacturer</label><input className="input" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} required /></div>
            <div className="form-field"><label className="form-label">Model</label><input className="input" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} required /></div>
          </div>
          <div className="grid-3">
            <div className="form-field"><label className="form-label">Segment</label><input className="input" value={form.segmentSlug} onChange={(e) => setForm({ ...form, segmentSlug: e.target.value })} /></div>
            <div className="form-field">
              <label className="form-label">Fuel Type</label>
              <select className="select" value={form.fuelType} onChange={(e) => setForm({ ...form, fuelType: e.target.value })}>
                <option value="petrol">Petrol</option><option value="diesel">Diesel</option><option value="electric">Electric</option><option value="hybrid">Hybrid</option><option value="cng">CNG</option>
              </select>
            </div>
            <div className="form-field"><label className="form-label">Passenger Cap</label><input className="input" type="number" value={form.passengerCapacity} onChange={(e) => setForm({ ...form, passengerCapacity: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn btn-primary">Save Model</button>
        </form>
      </Modal>
    </div>
  );
}

export function SubscriptionPlansPage({ category, title }: { category: 'daily_segment' | 'outstation' | 'ads'; title: string }) {
  const { notify } = useToast();
  const [plans, setPlans] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', subtitle: '', durationDays: '30', baseAmountMinor: '25000', taxMinor: '0', currencyCode: 'BTN', placement: 'outstation' });

  const load = useCallback(async () => {
    try { setPlans(await adminApi.listSubPlans(category)); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [category, notify]);

  useEffect(() => { void load(); }, [load]);

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertSubPlan({
        ...form,
        planCategory: category,
        durationDays: Number(form.durationDays),
        baseAmountMinor: Number(form.baseAmountMinor),
        taxMinor: Number(form.taxMinor),
      });
      notify('Subscription plan saved (backend-calculated final amount)');
      setOpen(false);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggle = async (p: any, field: 'isActive' | 'appVisible') => {
    try {
      await adminApi.upsertSubPlan({ ...p, [field]: !p[field] });
      notify(`Updated ${p.name}`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle="Backend-computed plan validity & pricing (sandbox payments only until commercial gateway integration)"
        actions={<button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>+ Add Plan</button>}
      />
      <div className="kpi-grid">
        <SummaryCard label="Total Plans" value={plans.length} />
        <SummaryCard label="Active Plans" value={plans.filter((p) => p.isActive).length} />
        <SummaryCard label="Visible in App" value={plans.filter((p) => p.appVisible).length} />
      </div>
      <div className="grid-2">
        {plans.map((p) => (
          <div key={p.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong>{p.name}</strong> <code style={{ fontSize: 11 }}>{p.code}</code>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.durationDays} days · {p.subtitle}</div>
              </div>
              <StatusBadge status={p.isActive ? 'active' : 'inactive'} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>{formatMoney(p.finalAmountMinor, p.currencyCode)}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>App Visible: {p.appVisible ? 'Yes' : 'Hidden'} · Region: {p.regionSlug}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <button className="btn btn-sm" onClick={() => toggle(p, 'isActive')}>{p.isActive ? 'Deactivate' : 'Activate'}</button>
              <button className="btn btn-sm" onClick={() => toggle(p, 'appVisible')}>{p.appVisible ? 'Hide in App' : 'Show in App'}</button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={`Create ${title}`}>
        <form onSubmit={savePlan}>
          <div className="grid-2">
            <div className="form-field"><label className="form-label">Plan Code</label><input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></div>
            <div className="form-field"><label className="form-label">Plan Name</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          </div>
          <div className="grid-3">
            <div className="form-field"><label className="form-label">Duration (days)</label><input className="input" type="number" value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} /></div>
            <div className="form-field"><label className="form-label">Base Amount (minor)</label><input className="input" type="number" value={form.baseAmountMinor} onChange={(e) => setForm({ ...form, baseAmountMinor: e.target.value })} /></div>
            <div className="form-field"><label className="form-label">Currency</label><input className="input" value={form.currencyCode} onChange={(e) => setForm({ ...form, currencyCode: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn btn-primary">Save Plan</button>
        </form>
      </Modal>
    </div>
  );
}

export function OutstationAdsPage() {
  const { notify } = useToast();
  const [ads, setAds] = useState<any[]>([]);
  const [form, setForm] = useState({ agencyName: '', title: '', placement: 'outstation', adLevel: '1' });

  const load = useCallback(async () => {
    try { setAds(await adminApi.listAds()); } catch (err) { notify(extractErrorMessage(err), true); }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createAd({ ...form, adLevel: Number(form.adLevel) });
      notify('Advertisement saved as pending review');
      setForm({ agencyName: '', title: '', placement: 'outstation', adLevel: '1' });
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const review = async (id: string, approvalStatus: 'approved' | 'rejected') => {
    try {
      await adminApi.reviewAd(id, approvalStatus, approvalStatus === 'approved');
      notify(`Ad ${approvalStatus}`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Outstation Ads & Agencies" subtitle="Manage advertiser campaigns; Rider app placements remain disabled cleanly when unsupported in Rider UI" />
      <div className="card">
        <form onSubmit={submit} className="toolbar">
          <input className="input" style={{ width: 180 }} placeholder="Agency / Driver Name" value={form.agencyName} onChange={(e) => setForm({ ...form, agencyName: e.target.value })} required />
          <input className="input" style={{ width: 200 }} placeholder="Campaign Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <select className="select" style={{ width: 130 }} value={form.adLevel} onChange={(e) => setForm({ ...form, adLevel: e.target.value })}>
            <option value="1">Level 1</option><option value="2">Level 2</option><option value="3">Level 3</option>
          </select>
          <button type="submit" className="btn btn-primary btn-sm">Add Campaign</button>
        </form>
        {ads.length === 0 ? <EmptyState /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Title / Agency</th><th>Level / Placement</th><th>Rider UI Support</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {ads.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{a.agencyName}</div></td>
                    <td>Level {a.adLevel} · {a.placement}</td>
                    <td><StatusBadge status={a.riderPlacementSupported ? 'supported' : 'unpublished'} /></td>
                    <td><StatusBadge status={a.approvalStatus} /></td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => review(a.id, 'approved')}>Approve</button>
                      <button className="btn btn-sm btn-danger" onClick={() => review(a.id, 'rejected')}>Reject</button>
                    </td>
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
