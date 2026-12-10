import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { adminApi, extractErrorMessage } from '../services/api';
import { ErrorState, formatDate, formatMoney, LoadingState, PageHeader, SummaryCard } from '../components/UiPrimitives';

export function DashboardPage() {
  const { liveEvents, socketConnected } = useAuth();
  const navigate = useNavigate();
  const [preset, setPreset] = useState('30d');
  const [countryCode, setCountryCode] = useState('');
  const [regionSlug, setRegionSlug] = useState('');
  const [includeTest, setIncludeTest] = useState(false);
  const [data, setData] = useState<any>(null);
  const [regions, setRegions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overview, regs] = await Promise.all([
        adminApi.dashboardOverview({
          preset,
          countryCode: countryCode || undefined,
          regionSlug: regionSlug || undefined,
          includeTest: includeTest ? 'true' : undefined,
        }),
        adminApi.listRegions().catch(() => []),
      ]);
      setData(overview);
      setRegions(regs);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [preset, countryCode, regionSlug, includeTest]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (liveEvents.length > 0) void load();
  }, [liveEvents.length, load]);

  return (
    <div>
      <PageHeader
        title="Operations Dashboard"
        subtitle="Live MongoDB aggregates across Rides, Riders, Fleet, Logistics & Currency-Separated Revenue"
        actions={
          <div className="toolbar" style={{ margin: 0 }}>
            <select className="select" style={{ width: 130 }} value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Date preset">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>
            <select className="select" style={{ width: 120 }} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} aria-label="Country filter">
              <option value="">All Countries</option>
              <option value="BT">Bhutan (BT)</option>
              <option value="IN">India (IN)</option>
            </select>
            <select className="select" style={{ width: 150 }} value={regionSlug} onChange={(e) => setRegionSlug(e.target.value)} aria-label="Region filter">
              <option value="">All Regions</option>
              {regions.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
              Include Synthetic
            </label>
            <button className="btn btn-primary btn-sm" onClick={load}>
              Refresh
            </button>
          </div>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}
      {loading && !data ? (
        <LoadingState label="Aggregating operational metrics..." />
      ) : (
        data && (
          <>
            {/* Quick Actions Strip */}
            <div className="card" style={{ padding: '10px 14px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button className="btn btn-sm btn-navy" onClick={() => navigate('/kyc')}>
                    Pending KYC ({data.drivers?.pendingKyc || 0})
                  </button>
                  <button className="btn btn-sm" onClick={() => navigate('/vehicles')}>
                    Vehicle Approvals ({data.drivers?.pendingVehicles || 0})
                  </button>
                  <button className="btn btn-sm" onClick={() => navigate('/live-rides')}>
                    Live Rides ({(data.rides?.ongoing || 0) + (data.rides?.accepted || 0) + (data.rides?.requested || 0)})
                  </button>
                  <button className="btn btn-sm" onClick={() => navigate('/parcels')}>
                    Active Deliveries ({(data.logistics?.searching || 0) + (data.logistics?.inTransit || 0)})
                  </button>
                  <button className="btn btn-sm" onClick={() => navigate('/payouts')}>
                    Payout Queue ({(data.financialsByCurrency || []).reduce((s: number, c: any) => s + (c.pendingPayoutsCount || 0), 0)})
                  </button>
                  <button className="btn btn-sm" onClick={() => navigate('/support')}>
                    Support Tickets ({data.operations?.pendingTickets || 0})
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => navigate('/safety')}>
                    SOS Alerts ({data.operations?.activeSos || 0})
                  </button>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{data.scopeNote}</span>
              </div>
            </div>

            {/* Ride Summary */}
            <h3 style={{ margin: '12px 0 8px', fontSize: 14, fontWeight: 700 }}>Ride Summary</h3>
            <div className="kpi-grid">
              <SummaryCard label="Total Requests" value={data.rides?.total || 0} onClick={() => navigate('/reports/daily-rides')} />
              <SummaryCard label="Completed Rides" value={data.rides?.completed || 0} foot={`${data.rides?.completionRate || 0}% completion`} onClick={() => navigate('/reports/daily-rides?cat=completed')} />
              <SummaryCard label="Ongoing Rides" value={data.rides?.ongoing || 0} onClick={() => navigate('/reports/daily-rides?cat=ongoing')} />
              <SummaryCard label="Requested / Searching" value={data.rides?.requested || 0} onClick={() => navigate('/reports/daily-rides?cat=requested')} />
              <SummaryCard label="Accepted / Arrived" value={data.rides?.accepted || 0} onClick={() => navigate('/reports/daily-rides?cat=accepted')} />
              <SummaryCard label="Cancelled" value={data.rides?.cancelled || 0} foot={`${data.rides?.cancellationRate || 0}% cancel · ${data.rides?.noDriver || 0} no-driver`} onClick={() => navigate('/reports/daily-rides?cat=cancelled')} />
            </div>

            {/* Rider & Driver & Logistics Summaries */}
            <div className="grid-3">
              <div className="card">
                <h3 style={{ marginTop: 0, fontSize: 14 }}>Rider Summary</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                  <div>Total Registered: <strong>{data.riders?.total || 0}</strong></div>
                  <div>Active Riders: <strong>{data.riders?.active || 0}</strong></div>
                  <div>Blocked: <strong>{data.riders?.blocked || 0}</strong></div>
                  <div>Repeat Customers: <strong>{data.riders?.repeatCustomers || 0}</strong></div>
                  <div>Joined Today: <strong>{data.riders?.joinedToday || 0}</strong></div>
                  <div>Joined 7d: <strong>{data.riders?.joinedWeek || 0}</strong></div>
                </div>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0, fontSize: 14 }}>Driver Summary</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                  <div>Total Drivers: <strong>{data.drivers?.total || 0}</strong></div>
                  <div>Approved KYC: <strong>{data.drivers?.approved || 0}</strong></div>
                  <div>Pending KYC: <strong>{data.drivers?.pendingKyc || 0}</strong></div>
                  <div>Rejected: <strong>{data.drivers?.rejected || 0}</strong></div>
                  <div>Online / Available: <strong>{data.drivers?.online || 0} / {data.drivers?.available || 0}</strong></div>
                  <div>On Trip / Pend Veh: <strong>{data.drivers?.onTrip || 0} / {data.drivers?.pendingVehicles || 0}</strong></div>
                </div>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0, fontSize: 14 }}>Parcel & Logistics Summary</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                  <div>Total Shipments: <strong>{data.logistics?.total || 0}</strong></div>
                  <div>Delivered: <strong>{data.logistics?.delivered || 0}</strong></div>
                  <div>Searching / Matched: <strong>{data.logistics?.searching || 0} / {data.logistics?.assigned || 0}</strong></div>
                  <div>Picked Up / Transit: <strong>{data.logistics?.pickedUp || 0} / {data.logistics?.inTransit || 0}</strong></div>
                  <div>Cancelled: <strong>{data.logistics?.cancelled || 0}</strong></div>
                  <div>Pending Claims: <strong>{data.logistics?.pendingClaims || 0}</strong></div>
                </div>
              </div>
            </div>

            {/* Currency-Separated Financials */}
            <div className="card">
              <h3 style={{ marginTop: 0, fontSize: 14 }}>Financial Summary by Currency (Zero Unconverted Cross-Currency Mixing)</h3>
              {(data.financialsByCurrency || []).length === 0 ? (
                <div className="empty-state" style={{ padding: 14 }}>No completed ride revenue in this filter window.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Currency</th>
                        <th>Gross Booking</th>
                        <th>Platform Commission</th>
                        <th>Driver Earnings</th>
                        <th>Parcel Revenue</th>
                        <th>Subscriptions</th>
                        <th>Ads</th>
                        <th>Refunds</th>
                        <th>Pending Payouts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.financialsByCurrency || []).map((c: any) => (
                        <tr key={c.currencyCode}>
                          <td><strong>{c.currencyCode}</strong></td>
                          <td>{formatMoney(c.grossBookingMinor, c.currencyCode)}</td>
                          <td style={{ color: 'var(--green)', fontWeight: 600 }}>{formatMoney(c.platformCommissionMinor, c.currencyCode)}</td>
                          <td>{formatMoney(c.driverEarningsMinor, c.currencyCode)}</td>
                          <td>{formatMoney(c.parcelRevenueMinor, c.currencyCode)}</td>
                          <td>{formatMoney(c.subscriptionRevenueMinor, c.currencyCode)}</td>
                          <td>{formatMoney(c.advertisementRevenueMinor, c.currencyCode)}</td>
                          <td style={{ color: 'var(--danger)' }}>{formatMoney(c.refundsMinor, c.currencyCode)}</td>
                          <td>{c.pendingPayoutsCount} ({formatMoney(c.pendingPayoutsMinor, c.currencyCode)})</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Charts + Live Event Feed */}
            <div className="grid-2">
              <div className="card">
                <h3 style={{ marginTop: 0, fontSize: 14 }}>14-Day Completed vs Cancelled Ride Trends</h3>
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.dailyTrends || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="completed" name="Completed" fill="#087A3E" />
                      <Bar dataKey="cancelled" name="Cancelled" fill="#B42318" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 14 }}>Live Socket.IO Activity</h3>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {socketConnected ? 'Subscribed to admin:ops' : 'Reconnecting...'}
                  </span>
                </div>
                {liveEvents.length === 0 ? (
                  <div className="empty-state" style={{ padding: 20 }}>
                    Waiting for live ride, driver location, KYC, or parcel updates.
                  </div>
                ) : (
                  <div className="table-wrap" style={{ maxHeight: 220, overflowY: 'auto' }}>
                    <table>
                      <thead>
                        <tr><th>Event</th><th>Summary</th><th>Time</th></tr>
                      </thead>
                      <tbody>
                        {liveEvents.slice(0, 12).map((ev, idx: number) => (
                          <tr key={idx}>
                            <td><strong>{ev.event}</strong></td>
                            <td style={{ fontSize: 12 }}>{String(ev.payload?.rideId || ev.payload?.driverId || ev.payload?.parcelId || JSON.stringify(ev.payload).slice(0, 50))}</td>
                            <td style={{ fontSize: 11 }}>{formatDate(ev.receivedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
