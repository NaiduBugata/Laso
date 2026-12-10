import React, { createContext, useCallback, useContext, useState } from 'react';

interface ToastItem {
  id: string;
  message: string;
  isError?: boolean;
}

const ToastCtx = createContext<{ notify: (message: string, isError?: boolean) => void }>({ notify: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, isError = false) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastCtx.Provider value={{ notify }}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.isError ? 'error' : ''}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function formatMoney(minor = 0, currency = 'BTN'): string {
  const safe = Number.isFinite(Number(minor)) ? Number(minor) : 0;
  return `${currency} ${(safe / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export function StatusBadge({ status }: { status?: string | number | boolean | null }) {
  const s = String(status ?? 'unknown').toLowerCase();
  let cls = 'badge-neutral';
  if (['approved', 'active', 'online', 'available', 'completed', 'delivered', 'captured', 'resolved', 'published', 'healthy', 'true'].includes(s)) {
    cls = 'badge-green';
  } else if (['rejected', 'suspended', 'failed', 'cancelled', 'canceled', 'canceled_by_user', 'canceled_by_driver', 'expired', 'deleted', 'archived', 'false'].includes(s)) {
    cls = 'badge-danger';
  } else if (['pending', 'in_review', 'under_review', 'searching', 'requested', 'resubmission_required', 'queued', 'open', 'in_progress', 'draft'].includes(s)) {
    cls = 'badge-warning';
  } else if (['accepted', 'driver_arrived', 'booked', 'acknowledged', 'created', 'matched'].includes(s)) {
    cls = 'badge-info';
  } else if (['ongoing', 'in_transit', 'picked_up', 'on_hold'].includes(s)) {
    cls = 'badge-teal';
  }
  return <span className={`badge ${cls}`}>{String(status ?? '—')}</span>;
}

export function SummaryCard({
  label,
  value,
  foot,
  active,
  onClick,
  icon,
}: {
  label: string;
  value: string | number;
  foot?: string;
  active?: boolean;
  onClick?: () => void;
  icon?: React.ReactNode;
}) {
  if (onClick) {
    return (
      <button type="button" className={`kpi-card clickable ${active ? 'active-filter' : ''}`} onClick={onClick}>
        <div className="kpi-label">
          <span>{label}</span>
          {icon}
        </div>
        <div className="kpi-value">{value}</div>
        {foot && <div className="kpi-foot">{foot}</div>}
      </button>
    );
  }
  return (
    <div className="kpi-card">
      <div className="kpi-label">
        <span>{label}</span>
        {icon}
      </div>
      <div className="kpi-value">{value}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  );
}

export function Pagination({
  page,
  limit,
  total,
  onPageChange,
}: {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="pagination-bar">
      <span>
        Showing {total === 0 ? 0 : (page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} records
      </span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button className="btn btn-sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </button>
        <span>
          Page {page} / {totalPages}
        </span>
        <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>{title}</h2>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function DetailDrawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>{title}</h2>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p style={{ marginTop: 0 }}>{message}</p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function LoadingState({ label = 'Loading records...' }: { label?: string }) {
  return <div className="card empty-state">{label}</div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card" style={{ borderColor: 'var(--danger)' }}>
      <p style={{ color: 'var(--danger)', marginTop: 0 }}>{message}</p>
      {onRetry && (
        <button className="btn btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ message = 'No records found matching your filters.' }: { message?: string }) {
  return <div className="empty-state">{message}</div>;
}

export function AsyncState({
  loading,
  error,
  empty,
  onRetry,
  children,
}: {
  loading: boolean;
  error?: string | null;
  empty?: boolean;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (empty) return <EmptyState />;
  return <>{children}</>;
}
