import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  Database,
  FileCheck,
  FileText,
  Globe2,
  History,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Maximize2,
  Megaphone,
  Menu,
  Moon,
  Navigation,
  Package,
  Receipt,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Sliders,
  Sun,
  Tag,
  Terminal,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { adminApi } from '../services/api';

export interface NavItemConfig {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles?: string[];
  badgeKey?: 'pendingKyc' | 'pendingVehicles' | 'pendingPayouts';
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export const SIDEBAR_GROUPS: NavGroupConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    items: [
      { label: 'Overview', to: '/', icon: <LayoutDashboard size={15} /> },
      { label: 'Live Operations', to: '/live-rides', icon: <Navigation size={15} /> },
      { label: 'Pending Approvals', to: '/kyc', icon: <FileCheck size={15} />, badgeKey: 'pendingKyc' },
    ],
  },
  {
    id: 'daily_reports',
    label: 'Daily Ride Reports',
    items: [
      { label: 'All Reports', to: '/reports/daily-rides', icon: <FileText size={15} /> },
      { label: 'Success Reports', to: '/reports/daily-rides?cat=completed', icon: <FileCheck size={15} /> },
      { label: 'Cancel Reports', to: '/reports/daily-rides?cat=cancelled', icon: <ShieldAlert size={15} /> },
      { label: 'Ongoing Reports', to: '/reports/daily-rides?cat=ongoing', icon: <Navigation size={15} /> },
      { label: 'Requested Rides', to: '/reports/daily-rides?cat=requested', icon: <Activity size={15} /> },
      { label: 'Accepted Rides', to: '/reports/daily-rides?cat=accepted', icon: <UserCheck size={15} /> },
    ],
  },
  {
    id: 'outstation',
    label: 'Outstation Reports',
    items: [
      { label: 'All Requests & Bids', to: '/outstation/requests', icon: <Compass size={15} /> },
      { label: 'Created Requests', to: '/outstation/requests?status=created', icon: <Activity size={15} /> },
      { label: 'Booked Trips', to: '/outstation/requests?status=booked', icon: <FileCheck size={15} /> },
    ],
  },
  {
    id: 'pool',
    label: 'Pool Ride Reports',
    items: [{ label: 'All Pool Reports', to: '/reports/pool-rides', icon: <Users size={15} /> }],
  },
  {
    id: 'services',
    label: 'Additional Ride Services',
    items: [{ label: 'Rental, Corporate & Catalog', to: '/services', icon: <Layers size={15} /> }],
  },
  {
    id: 'vehicles',
    label: 'Manage Vehicles',
    items: [
      { label: 'Manage Segments', to: '/vehicles/segments', icon: <Car size={15} /> },
      { label: 'Segment Grouping', to: '/vehicles/grouping', icon: <Layers size={15} /> },
      { label: 'Segment Price Fare', to: '/pricing', icon: <Tag size={15} /> },
      { label: 'Vehicle Types', to: '/vehicles/types', icon: <Car size={15} /> },
      { label: 'Outstation Vehicle Types', to: '/vehicles/outstation-types', icon: <Compass size={15} /> },
      { label: 'Driver Subscription Plans', to: '/vehicles/subscriptions', icon: <Award size={15} /> },
      { label: 'Outstation Subscriptions', to: '/vehicles/outstation-subscriptions', icon: <Award size={15} /> },
      { label: 'Ads Subscription', to: '/vehicles/ads-subscriptions', icon: <Megaphone size={15} /> },
    ],
  },
  {
    id: 'parcels',
    label: 'Parcel & Logistics',
    items: [
      { label: 'All Shipments', to: '/parcels', icon: <Package size={15} /> },
      { label: 'Claims and Returns', to: '/claims', icon: <ShieldAlert size={15} /> },
    ],
  },
  {
    id: 'users',
    label: 'Manage Users',
    items: [{ label: 'All Riders', to: '/riders', icon: <Users size={15} /> }],
  },
  {
    id: 'drivers',
    label: 'Manage Drivers',
    items: [
      { label: 'Manage Driver List', to: '/drivers', icon: <UserCheck size={15} /> },
      { label: 'Daily Ride KYC', to: '/kyc', icon: <FileCheck size={15} />, badgeKey: 'pendingKyc' },
      { label: 'Outstation KYC', to: '/kyc/outstation', icon: <Compass size={15} /> },
      { label: 'Driver Vehicles', to: '/vehicles', icon: <Car size={15} />, badgeKey: 'pendingVehicles' },
      { label: 'Driver Earnings', to: '/driver-earnings', icon: <Wallet size={15} /> },
      { label: 'Driver Payouts', to: '/payouts', icon: <Receipt size={15} />, badgeKey: 'pendingPayouts', roles: ['super_admin', 'finance'] },
    ],
  },
  {
    id: 'ads',
    label: 'Outstation Ads',
    items: [{ label: 'Advertisements & Agencies', to: '/ads', icon: <Megaphone size={15} /> }],
  },
  {
    id: 'support',
    label: 'Support & Communication',
    items: [
      { label: 'Support Reasons', to: '/support/reasons', icon: <LifeBuoy size={15} /> },
      { label: 'Support Tickets', to: '/support', icon: <LifeBuoy size={15} /> },
      { label: 'Required Actions', to: '/required-actions', icon: <Sliders size={15} /> },
      { label: 'Push Notifications', to: '/notifications', icon: <Bell size={15} /> },
      { label: 'Safety and SOS', to: '/safety', icon: <ShieldAlert size={15} /> },
    ],
  },
  {
    id: 'location',
    label: 'Manage Location',
    items: [
      { label: 'Countries, Districts & Cities', to: '/locations/hierarchy', icon: <Globe2 size={15} /> },
      { label: 'Service Regions (GeoJSON)', to: '/regions', icon: <Compass size={15} /> },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    items: [
      { label: 'System Analytics', to: '/analytics/system', icon: <BarChart3 size={15} /> },
      { label: 'Customer Retention', to: '/analytics/retention', icon: <Users size={15} /> },
      { label: 'Revenue Analytics', to: '/analytics/revenue', icon: <Receipt size={15} /> },
      { label: 'Payment Logs', to: '/analytics/payment-logs', icon: <CreditCard size={15} /> },
      { label: 'System Logs', to: '/analytics/system-logs', icon: <Terminal size={15} /> },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      { label: 'Ledger & Wallets', to: '/wallets', icon: <Wallet size={15} />, roles: ['super_admin', 'finance'] },
      { label: 'Payments & Refunds', to: '/payments', icon: <CreditCard size={15} />, roles: ['super_admin', 'finance', 'support'] },
      { label: 'Payouts', to: '/payouts', icon: <Receipt size={15} />, roles: ['super_admin', 'finance'] },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    items: [
      { label: 'Promotions', to: '/promotions', icon: <Award size={15} /> },
      { label: 'Rewards & Ride Pass', to: '/rewards', icon: <Activity size={15} /> },
    ],
  },
  {
    id: 'content',
    label: 'Manage Site Content',
    items: [{ label: 'Policies & Announcements', to: '/content', icon: <FileText size={15} /> }],
  },
  {
    id: 'admin',
    label: 'Administration',
    items: [
      { label: 'Admin Users', to: '/admin-users', icon: <Users size={15} />, roles: ['super_admin'] },
      { label: 'Roles & Permissions', to: '/roles', icon: <Shield size={15} /> },
      { label: 'Audit Logs', to: '/audit-logs', icon: <History size={15} /> },
      { label: 'Email Templates', to: '/admin/email-templates', icon: <Mail size={15} /> },
      { label: 'System Information', to: '/admin/system-info', icon: <Server size={15} /> },
      { label: 'Cache Management', to: '/admin/cache', icon: <Database size={15} />, roles: ['super_admin', 'ops_dispatch'] },
      { label: 'Dev Ride Generator', to: '/admin/ride-generator', icon: <Wrench size={15} />, roles: ['super_admin', 'ops_dispatch'] },
      { label: 'Settings', to: '/settings', icon: <Settings size={15} /> },
    ],
  },
];

export function Layout() {
  const { admin, theme, toggleTheme, socketConnected, logout, hasRole, liveEvents } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [quickJump, setQuickJump] = useState('');
  const [accessOpen, setAccessOpen] = useState(false);
  const [badges, setBadges] = useState<{ pendingKyc: number; pendingVehicles: number; pendingPayouts: number }>({
    pendingKyc: 0,
    pendingVehicles: 0,
    pendingPayouts: 0,
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('laso_sidebar_groups');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { dashboard: true, daily_reports: true, drivers: true, vehicles: true, analytics: true, admin: true };
  });

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    adminApi
      .dashboardOverview({ preset: '30d' })
      .then((d) => {
        setBadges({
          pendingKyc: d?.drivers?.pendingKyc || 0,
          pendingVehicles: d?.drivers?.pendingVehicles || 0,
          pendingPayouts: (d?.financialsByCurrency || []).reduce((s: number, c: any) => s + (c.pendingPayoutsCount || 0), 0),
        });
      })
      .catch(() => {});
  }, [location.pathname]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem('laso_sidebar_groups', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const filteredGroups = SIDEBAR_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(
      (i) => hasRole(i.roles) && (!navSearch.trim() || i.label.toLowerCase().includes(navSearch.toLowerCase()) || g.label.toLowerCase().includes(navSearch.toLowerCase())),
    ),
  })).filter((g) => g.items.length > 0);

  const flatItems = SIDEBAR_GROUPS.flatMap((g) => g.items.filter((i) => hasRole(i.roles)));
  const currentItem = flatItems.find((i) => (location.pathname + location.search) === i.to || location.pathname === i.to.split('?')[0]);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Primary Sidebar">
        <div className="sidebar-header">
          <div className="brand-wrap">
            <img src="/laso-logo.png" alt="LaSO Logo" className="brand-logo" />
            {!collapsed && (
              <div>
                <div className="brand-title">LaSO Admin</div>
                <div className="brand-sub">{admin?.role || 'Console'}</div>
              </div>
            )}
          </div>
          <button
            className="icon-btn"
            style={{ background: '#133A6E', borderColor: '#24518E', color: '#FFFFFF' }}
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <div className="sidebar-search-box">
          <input
            className="sidebar-search-input"
            placeholder="Filter navigation..."
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            aria-label="Filter navigation"
          />
        </div>

        <nav className="sidebar-nav">
          {filteredGroups.map((group) => {
            const isOpen = navSearch.trim().length > 0 || collapsed || Boolean(openGroups[group.id]);
            return (
              <div key={group.id} className="nav-group">
                <button type="button" className="nav-group-btn" onClick={() => toggleGroup(group.id)}>
                  <span className="nav-group-left">{group.label}</span>
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
                {isOpen && (
                  <div className="nav-sublist">
                    {group.items.map((item) => {
                      const countVal = item.badgeKey ? badges[item.badgeKey] : 0;
                      const fullPath = location.pathname + location.search;
                      const isActive = item.to === '/' ? location.pathname === '/' : fullPath === item.to || (!item.to.includes('?') && location.pathname === item.to);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className={`nav-item ${isActive ? 'active' : ''}`}
                        >
                          <span className="nav-item-left">
                            {item.icon}
                            <span className="nav-label">{item.label}</span>
                          </span>
                          {countVal > 0 && <span className="nav-count-pill">{countVal}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn mobile-menu-btn" onClick={() => setMobileOpen((m) => !m)} aria-label="Open menu">
              <Menu size={17} />
            </button>
            <div className="breadcrumb-bar">
              <span>LaSO Portal</span>
              <span>/</span>
              <strong>{currentItem?.label || 'Operations'}</strong>
            </div>
            <span className={`badge ${socketConnected ? 'badge-green' : 'badge-warning'}`}>
              {socketConnected ? 'Live Socket' : 'Connecting'}
            </span>
          </div>

          <div className="topbar-right">
            <input
              className="global-jump-input"
              list="laso-quick-routes"
              placeholder="Jump to screen or Ride ID..."
              value={quickJump}
              onChange={(e) => {
                setQuickJump(e.target.value);
                const match = flatItems.find((i) => i.label.toLowerCase() === e.target.value.toLowerCase());
                if (match) {
                  navigate(match.to);
                  setQuickJump('');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickJump.trim()) {
                  navigate(`/reports/daily-rides?rideId=${encodeURIComponent(quickJump.trim())}`);
                  setQuickJump('');
                }
              }}
            />
            <datalist id="laso-quick-routes">
              {flatItems.map((i) => (
                <option key={i.to} value={i.label} />
              ))}
            </datalist>

            <button className="btn btn-sm" onClick={() => navigate('/notifications')} title="Recent Live Events">
              <Bell size={14} /> {liveEvents.length}
            </button>
            <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle Light/Dark">
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button className="icon-btn" onClick={toggleFullscreen} aria-label="Toggle fullscreen" title="Fullscreen">
              <Maximize2 size={15} />
            </button>
            <button className="btn btn-sm btn-navy" onClick={() => setAccessOpen(true)}>
              <Sliders size={13} /> Site Access Control
            </button>
            <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
              <div style={{ fontWeight: 600, fontSize: 12 }}>{admin?.fullName}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{admin?.role}</div>
            </div>
            <button className="btn btn-sm" onClick={handleLogout}>
              <LogOut size={13} /> Logout
            </button>
          </div>
        </header>

        <main className="content-wrap">
          <Outlet />
        </main>

        <footer className="app-footer">
          <span>LaSO Mobility Platform · Operations & Administrative Console</span>
          <span>© {new Date().getFullYear()} LaSO · Portal v2.0.0</span>
        </footer>
      </div>

      {accessOpen && (
        <div className="drawer-backdrop" onClick={() => setAccessOpen(false)}>
          <div className="drawer-panel navy" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 17, color: '#FFFFFF' }}>Site Access Control</h2>
              <button className="btn btn-sm" onClick={() => setAccessOpen(false)}>Close</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'System Information & Runtime Health', to: '/admin/system-info' },
                { label: 'Email Templates & Preview', to: '/admin/email-templates' },
                { label: 'Development Ride Generator (Isolated)', to: '/admin/ride-generator' },
                { label: 'Safe Cache Management', to: '/admin/cache' },
                { label: 'System Operational Logs', to: '/analytics/system-logs' },
                { label: 'Site Content & Legal Drafts', to: '/content' },
                { label: 'App Configuration & Feature Flags', to: '/settings' },
                { label: 'Immutable Audit Logs', to: '/audit-logs' },
              ].map((link) => (
                <button
                  key={link.to}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'flex-start', background: '#133A6E', color: '#FFFFFF', borderColor: '#24518E' }}
                  onClick={() => {
                    setAccessOpen(false);
                    navigate(link.to);
                  }}
                >
                  {link.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
