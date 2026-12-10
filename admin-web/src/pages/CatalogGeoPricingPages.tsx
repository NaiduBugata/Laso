import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, extractErrorMessage } from '../services/api';
import { AsyncState, formatMoney, PageHeader, StatusBadge, useToast } from '../components/UiPrimitives';

export function ServiceCategoriesPage() {
  const { notify } = useToast();
  const [services, setServices] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, v] = await Promise.all([adminApi.listServiceCategories(), adminApi.listVehicleCategories()]);
      setServices(s || []);
      setVehicles(v || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleService = async (svc: any) => {
    try {
      await adminApi.upsertServiceCategory(svc.slug, { isActive: !svc.isActive, comingSoon: svc.comingSoon });
      notify(`${svc.slug} updated`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggleVehicle = async (veh: any) => {
    try {
      await adminApi.upsertVehicleCategory(veh.slug, { isActive: !veh.isActive });
      notify(`${veh.slug} updated`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Service & Vehicle Categories" subtitle="Manage ride service modes (Daily, Pool, Rental, Outstation, Tempo, Corporate, Parcel) & capacities" />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Service Categories ({services.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Slug</th>
                  <th>Display Name</th>
                  <th>Ride Type Code</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.slug}>
                    <td><code>{s.slug}</code></td>
                    <td>{s.displayName?.en || s.slug}</td>
                    <td>{s.legacyRideTypeCode ?? '—'}</td>
                    <td><StatusBadge status={s.isActive ? 'active' : 'inactive'} /></td>
                    <td>
                      <button className="btn btn-sm" onClick={() => toggleService(s)}>
                        {s.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Vehicle Categories & Capacity Matrix ({vehicles.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Slug</th>
                  <th>Name</th>
                  <th>Seats</th>
                  <th>Max Payload</th>
                  <th>Max Qty</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.slug}>
                    <td><code>{v.slug}</code></td>
                    <td>{v.displayName?.en || v.slug}</td>
                    <td>{v.passengerCapacity}</td>
                    <td>{v.maxWeightKg} kg</td>
                    <td>{v.maxParcelQuantity}</td>
                    <td><StatusBadge status={v.isActive ? 'active' : 'inactive'} /></td>
                    <td>
                      <button className="btn btn-sm" onClick={() => toggleVehicle(v)}>
                        {v.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </td>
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

export function RegionsPage() {
  const { notify } = useToast();
  const [countries, setCountries] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<any>(null);
  const [coordsText, setCoordsText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, r] = await Promise.all([adminApi.listCountries(), adminApi.listRegions()]);
      setCountries(c || []);
      setRegions(r || []);
      if (r?.[0] && !selectedRegion) {
        setSelectedRegion(r[0]);
        setCoordsText(JSON.stringify(r[0].boundary?.coordinates?.[0] || [], null, 2));
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedRegion]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleCountry = async (c: any) => {
    try {
      await adminApi.upsertCountry(c.iso2, { isServiceActive: !c.isServiceActive });
      notify(`Updated country ${c.iso2}`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const savePolygon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegion) return;
    try {
      const ring = JSON.parse(coordsText);
      await adminApi.upsertRegion(selectedRegion.slug, {
        boundary: { type: 'Polygon', coordinates: [ring] },
        isActive: selectedRegion.isActive,
      });
      notify(`Saved GeoJSON boundary for ${selectedRegion.slug}`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const ring: number[][] = selectedRegion?.boundary?.coordinates?.[0] || [];
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const minX = Math.min(...xs, 89), maxX = Math.max(...xs, 90), minY = Math.min(...ys, 27), maxY = Math.max(...ys, 28);
  const svgPoints = ring
    .map((p) => {
      const px = 20 + ((p[0] - minX) / (maxX - minX || 1)) * 360;
      const py = 180 - ((p[1] - minY) / (maxY - minY || 1)) * 160;
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <PageHeader title="Countries & GeoJSON Service Regions" subtitle="Configure Bhutan & international corridors, currencies and service polygons" />
      <AsyncState loading={loading} error={error} onRetry={load}>
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Service Countries ({countries.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ISO2</th>
                    <th>Country</th>
                    <th>Calling / Currency</th>
                    <th>Service Active</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {countries.map((c) => (
                    <tr key={c.iso2}>
                      <td><strong>{c.iso2}</strong></td>
                      <td>{c.name}</td>
                      <td>{String(c.callingCode).startsWith('+') ? c.callingCode : `+${c.callingCode}`} · {c.currencyCode}</td>
                      <td><StatusBadge status={c.isServiceActive ? 'active' : 'inactive'} /></td>
                      <td><button className="btn btn-sm" onClick={() => toggleCountry(c)}>{c.isServiceActive ? 'Disable' : 'Activate'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>GeoJSON Region Polygon Editor</h3>
            <div className="form-field">
              <label className="form-label">Select Region</label>
              <select
                className="select"
                value={selectedRegion?.slug || ''}
                onChange={(e) => {
                  const found = regions.find((rg) => rg.slug === e.target.value);
                  setSelectedRegion(found || null);
                  setCoordsText(JSON.stringify(found?.boundary?.coordinates?.[0] || [], null, 2));
                }}
              >
                {regions.map((rg) => (
                  <option key={rg.slug} value={rg.slug}>{rg.name} ({rg.countryCode} · {rg.currencyCode})</option>
                ))}
              </select>
            </div>
            {svgPoints && (
              <svg viewBox="0 0 400 200" style={{ width: '100%', height: 180, background: 'var(--surface-alt)', borderRadius: 10, border: '1px solid var(--border)', marginBottom: 12 }}>
                <polygon points={svgPoints} fill="rgba(8,122,62,0.22)" stroke="#087a3e" strokeWidth="2.5" />
              </svg>
            )}
            <form onSubmit={savePolygon}>
              <div className="form-field">
                <label className="form-label">GeoJSON Exterior Ring [[lng, lat], ...]</label>
                <textarea className="textarea" rows={5} value={coordsText} onChange={(e) => setCoordsText(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary">Save Region Boundary</button>
            </form>
          </div>
        </div>
      </AsyncState>
    </div>
  );
}

export function PricingPage() {
  const { notify } = useToast();
  const [rules, setRules] = useState<any[]>([]);
  const [regionFilter, setRegionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [regionSlug, setRegionSlug] = useState('thimphu');
  const [vehicleCategorySlug, setVehicleCategorySlug] = useState('laso-mini');
  const [rideType, setRideType] = useState('10');
  const [baseFareMinor, setBaseFareMinor] = useState('5000');
  const [perKmMinor, setPerKmMinor] = useState('2200');
  const [perMinMinor, setPerMinMinor] = useState('200');
  const [minimumFareMinor, setMinimumFareMinor] = useState('6000');
  const [commissionBps, setCommissionBps] = useState('1500');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRules(await adminApi.listPricingRules(regionFilter || undefined));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [regionFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.publishPricingRule({
        regionSlug,
        vehicleCategorySlug,
        rideType: Number(rideType),
        currencyCode: 'BTN',
        baseFareMinor: Number(baseFareMinor),
        perKmMinor: Number(perKmMinor),
        perMinMinor: Number(perMinMinor),
        minimumFareMinor: Number(minimumFareMinor),
        commissionBps: Number(commissionBps),
        taxBps: 0,
      });
      notify('Published new versioned pricing tariff');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const toggleRule = async (r: any) => {
    try {
      await adminApi.togglePricingRule(r._id, !r.isActive);
      notify(`Pricing rule v${r.version} ${!r.isActive ? 'activated' : 'deactivated'}`);
      await load();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div>
      <PageHeader title="Versioned Pricing Engine" subtitle="Publish tariff versions with minor-unit rates without mutating past fare quotes" />
      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Publish New Tariff Version</h3>
          <form onSubmit={publish}>
            <div className="grid-2">
              <div className="form-field">
                <label className="form-label">Region Slug</label>
                <input className="input" value={regionSlug} onChange={(e) => setRegionSlug(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Vehicle Category</label>
                <input className="input" value={vehicleCategorySlug} onChange={(e) => setVehicleCategorySlug(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Ride Type (10/11/12/20)</label>
                <input className="input" type="number" value={rideType} onChange={(e) => setRideType(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Base Fare (Minor)</label>
                <input className="input" type="number" value={baseFareMinor} onChange={(e) => setBaseFareMinor(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Per Km (Minor)</label>
                <input className="input" type="number" value={perKmMinor} onChange={(e) => setPerKmMinor(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Per Min (Minor)</label>
                <input className="input" type="number" value={perMinMinor} onChange={(e) => setPerMinMinor(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Minimum Fare (Minor)</label>
                <input className="input" type="number" value={minimumFareMinor} onChange={(e) => setMinimumFareMinor(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label">Commission (bps, 1500=15%)</label>
                <input className="input" type="number" value={commissionBps} onChange={(e) => setCommissionBps(e.target.value)} required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">Publish Tariff Version</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Published Pricing Rules</h3>
          <div className="toolbar">
            <input className="input" placeholder="Filter by region slug" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} />
            <button className="btn" onClick={load}>Filter</button>
          </div>
          <AsyncState loading={loading} error={error} empty={rules.length === 0} onRetry={load}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Region / Cat</th>
                    <th>Ver</th>
                    <th>Base / Km</th>
                    <th>Min / Comm</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r._id}>
                      <td>{r.regionSlug} · {r.vehicleCategorySlug} (RT {r.rideType})</td>
                      <td>v{r.version}</td>
                      <td>{formatMoney(r.baseFareMinor, r.currencyCode)} + {formatMoney(r.perKmMinor, r.currencyCode)}/km</td>
                      <td>{formatMoney(r.minimumFareMinor, r.currencyCode)} · {(r.commissionBps || 0) / 100}%</td>
                      <td><StatusBadge status={r.isActive ? 'active' : 'inactive'} /></td>
                      <td><button className="btn btn-sm" onClick={() => toggleRule(r)}>{r.isActive ? 'Deactivate' : 'Activate'}</button></td>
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
