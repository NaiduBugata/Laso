import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { adminApi, extractErrorMessage } from '../services/api';
import {
  EmptyState,
  ErrorState,
  formatDate,
  formatMoney,
  LoadingState,
  PageHeader,
  StatusBadge,
  SummaryCard,
  useToast,
} from '../components/UiPrimitives';

export function SystemAnalyticsPage() {
  const { notify } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [includeTest, setIncludeTest] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi.systemAnalytics({ includeTest: includeTest ? 'true' : undefined }));
    } catch (err) {
      notify(extractErrorMessage(err), true);
    } finally {
      setLoading(false);
    }
  }, [includeTest, notify]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHeader
        title="System Analytics"
        subtitle="Reconciles Gross Ride Booking Value vs Recognized Platform Revenue by segment & cancellation taxonomy"
        actions={
          <label style={{ display: 'flex', gap: 6, fontSize: 12, alignItems: 'center' }}>
            <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
            Include Synthetic Rides
          </label>
        }
      />
      {loading || !data ? <LoadingState /> : (
        <>
          <div className="kpi-grid">
            <SummaryCard label="Total Ride Requests" value={data.rideMetrics?.totalRequests || 0} />
            <SummaryCard label="Completed Rides" value={data.rideMetrics?.completedCount || 0} foot={`${data.rideMetrics?.completionPct || 0}% completion`} />
            <SummaryCard label="Cancelled Rides" value={data.rideMetrics?.cancelledCount || 0} foot={`${data.rideMetrics?.cancellationPct || 0}% cancel`} />
            <SummaryCard label="Active / Searching" value={`${data.rideMetrics?.activeCount || 0} / ${data.rideMetrics?.searchingCount || 0}`} />
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Completed Rides & Recognized Revenue by Segment</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Segment</th><th>Completed</th><th>Share</th><th>Gross Booking</th><th>Platform Rev</th><th>Avg Dist</th></tr></thead>
                  <tbody>
                    {(data.completedBySegment || []).map((s: any, i: number) => (
                      <tr key={i}>
                        <td><strong>{s.segmentSlug}</strong> ({s.currencyCode})</td>
                        <td>{s.completed}</td>
                        <td>{s.sharePct}%</td>
                        <td>{formatMoney(s.grossRevenueMinor, s.currencyCode)}</td>
                        <td style={{ color: 'var(--green)', fontWeight: 600 }}>{formatMoney(s.recognizedPlatformRevenueMinor, s.currencyCode)}</td>
                        <td>{s.avgDistanceKm} km</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Cancellation & No-Driver Breakdown</h3>
              {(data.cancellations || []).length === 0 ? <EmptyState message="No cancellations recorded." /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Status Code</th><th>Reason Code</th><th>Count</th></tr></thead>
                    <tbody>
                      {(data.cancellations || []).map((c: any, i: number) => (
                        <tr key={i}>
                          <td><StatusBadge status={c.statusCode === 20 ? 'NO_DRIVER' : `CODE_${c.statusCode}`} /></td>
                          <td><code>{c.reasonCode}</code></td>
                          <td><strong>{c.count}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function CustomerRetentionPage() {
  const { notify } = useToast();
  const [preset, setPreset] = useState('30d');
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    adminApi.retentionAnalytics({ preset }).then(setData).catch((err) => notify(extractErrorMessage(err), true));
  }, [preset, notify]);

  return (
    <div>
      <PageHeader
        title="Customer Retention & Demand Analytics"
        subtitle="Explicit sample-aware retention rates, regional hotspots & hourly booking distribution"
        actions={
          <select className="select" style={{ width: 150 }} value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        }
      />
      {!data ? <LoadingState /> : (
        <>
          <div className="card" style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>
            <strong>Definition:</strong> {data.metricDefinition}
            {!data.sampleSufficient && <span className="badge badge-warning" style={{ marginLeft: 8 }}>Low Sample Size (&lt;5 unique customers)</span>}
          </div>
          <div className="kpi-grid">
            <SummaryCard label="Total Requests" value={data.summary?.totalRides || 0} />
            <SummaryCard label="Unique Customers" value={data.summary?.uniqueCustomers || 0} />
            <SummaryCard label="Repeat Customers (>=2)" value={data.summary?.repeatCustomers || 0} />
            <SummaryCard label="Repeat Rate" value={`${data.summary?.repeatRatePct || 0}%`} foot={`Avg ${data.summary?.avgBookingsPerCustomer || 0} / customer`} />
          </div>
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Peak Booking Hours (Asia/Thimphu)</h3>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyDemand || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="bookings" name="Bookings" fill="#0B2B57" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Top Service Regions</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Region</th><th>Total Bookings</th></tr></thead>
                  <tbody>
                    {(data.topRegions || []).map((r: any) => (
                      <tr key={r.regionSlug}><td>{r.regionSlug}</td><td><strong>{r.bookings}</strong></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function RevenueAnalyticsPage() {
  const { notify } = useToast();
  const [data, setData] = useState<any>(null);
  const [includeSandbox, setIncludeSandbox] = useState(false);

  useEffect(() => {
    adminApi.revenueAnalytics({ includeSandbox: includeSandbox ? 'true' : undefined }).then(setData).catch((err) => notify(extractErrorMessage(err), true));
  }, [includeSandbox, notify]);

  return (
    <div>
      <PageHeader
        title="Revenue Analytics & Forecasting"
        subtitle="Multi-currency recognized platform revenue and transparent month-end projections"
        actions={
          <label style={{ display: 'flex', gap: 6, fontSize: 12, alignItems: 'center' }}>
            <input type="checkbox" checked={includeSandbox} onChange={(e) => setIncludeSandbox(e.target.checked)} />
            Include Sandbox Payments
          </label>
        }
      />
      {!data ? <LoadingState /> : (
        <>
          <div className="card" style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>
            {data.disclaimer}
          </div>
          {(data.byCurrency || []).map((c: any) => (
            <div key={c.currencyCode} className="kpi-grid">
              <SummaryCard label={`Today Gross (${c.currencyCode})`} value={formatMoney(c.todayGrossMinor, c.currencyCode)} />
              <SummaryCard label={`This Month Platform (${c.currencyCode})`} value={formatMoney(c.thisMonthPlatformMinor, c.currencyCode)} foot={`${c.thisMonthCount} rides`} />
              <SummaryCard label={`Month-End Estimate (${c.currencyCode})`} value={formatMoney(c.projectedMonthEndPlatformMinor, c.currencyCode)} foot="Linear elapsed-day projection" />
              <SummaryCard
                label={`Next Month Forecast (${c.currencyCode})`}
                value={c.nextMonthForecastStatus === 'estimated' ? formatMoney(c.nextMonthForecastMinor, c.currencyCode) : c.nextMonthForecastStatus}
                foot={c.nextMonthForecastStatus === 'estimated' ? 'Trend estimate' : 'Requires >= 2 closed months'}
              />
            </div>
          ))}
          <div className="card">
            <h3 style={{ marginTop: 0, fontSize: 14 }}>30-Day Daily Recognized Revenue vs Gross Booking</h3>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(data.dailySeries || []).map((d: any) => ({ ...d, grossMajor: d.grossMinor / 100, platformMajor: d.platformMinor / 100 }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="grossMajor" name="Gross Fare" fill="#0B2B57" />
                  <Bar dataKey="platformMajor" name="Platform Fee" fill="#087A3E" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function PaymentLogsPage() {
  const { notify } = useToast();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    adminApi.paymentLogs({ limit: 40 }).then(setData).catch((err) => notify(extractErrorMessage(err), true));
  }, [notify]);

  return (
    <div>
      <PageHeader title="Payment Gateway Logs" subtitle="Sanitized gateway events (secrets/tokens/OTPs redacted; sandbox transactions marked explicitly)" />
      <div className="card">
        {!data ? <LoadingState /> : (data.items || []).length === 0 ? <EmptyState message="No payment gateway logs recorded yet." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Public ID</th><th>Entity</th><th>Gateway</th><th>Amount</th><th>Environment</th><th>Status</th><th>Timestamp</th></tr></thead>
              <tbody>
                {(data.items || []).map((p: any) => (
                  <tr key={p.id}>
                    <td><code>{p.publicId}</code></td>
                    <td>{p.entityType} · <code>{p.entityId}</code></td>
                    <td>{p.gateway}</td>
                    <td><strong>{formatMoney(p.amountMinor, p.currencyCode)}</strong></td>
                    <td><StatusBadge status={p.isSandbox ? 'SANDBOX' : 'LIVE'} /></td>
                    <td><StatusBadge status={p.status} /></td>
                    <td style={{ fontSize: 12 }}>{formatDate(p.createdAt)}</td>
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

export function SystemLogsPage() {
  const { notify } = useToast();
  const [summary, setSummary] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState('');
  const [level, setLevel] = useState('');
  const [logs, setLogs] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([
        adminApi.logsSummary(),
        adminApi.queryLogs({ category: selectedCat || undefined, level: level || undefined, limit: 40 }),
      ]);
      setSummary(s);
      setLogs(l);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [selectedCat, level]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHeader title="System Operational Logs" subtitle="17 sanitized structured log streams backed by MongoDB TTL logs (no filesystem reads)" />
      {error && <ErrorState message={error} onRetry={load} />}
      <div className="kpi-grid">
        {summary.slice(0, 8).map((c) => (
          <SummaryCard
            key={c.category}
            label={c.category}
            value={c.total}
            foot={`${c.errorCount} err · ${c.warningCount} warn`}
            active={selectedCat === c.category}
            onClick={() => setSelectedCat(selectedCat === c.category ? '' : c.category)}
          />
        ))}
      </div>
      <div className="card">
        <div className="toolbar">
          <select className="select" style={{ width: 180 }} value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)}>
            <option value="">All 17 Log Categories</option>
            {summary.map((c) => <option key={c.category} value={c.category}>{c.category} ({c.total})</option>)}
          </select>
          <select className="select" style={{ width: 130 }} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All Levels</option>
            <option value="info">Info</option><option value="warn">Warning</option><option value="error">Error</option>
          </select>
          <button className="btn btn-sm" onClick={load}>Refresh</button>
        </div>
        {(logs?.items || []).length === 0 ? <EmptyState message="No operational logs matched your filter." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Timestamp</th><th>Level</th><th>Category</th><th>Event</th><th>Message</th></tr></thead>
              <tbody>
                {(logs?.items || []).map((l: any) => (
                  <tr key={l.id}>
                    <td style={{ fontSize: 11 }}>{formatDate(l.createdAt)}</td>
                    <td><StatusBadge status={l.level} /></td>
                    <td><code>{l.category}</code></td>
                    <td>{l.event}</td>
                    <td style={{ fontSize: 12 }}>{l.message}</td>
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
