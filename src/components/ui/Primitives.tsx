import React, { useEffect } from 'react';
import { X, ShieldAlert } from 'lucide-react';

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  if (
    s.includes('released') ||
    s.includes('accepted') ||
    s.includes('completed') ||
    s.includes('paid') ||
    s.includes('delivered') ||
    s === 'pass (entered)' ||
    s === 'graded'
  ) {
    cls = 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800';
  } else if (
    s.includes('partial') ||
    s.includes('progress') ||
    s.includes('allocated') ||
    s.includes('dispatched') ||
    s.includes('posted') ||
    s.includes('reviewed') ||
    s.includes('simulated')
  ) {
    cls = 'bg-tealbrand-50 text-tealbrand-700 ring-1 ring-inset ring-tealbrand-200 dark:bg-tealbrand-950/60 dark:text-tealbrand-300 dark:ring-tealbrand-800';
  } else if (
    s.includes('pending') ||
    s.includes('open') ||
    s.includes('draft') ||
    s.includes('conditional') ||
    s.includes('planned')
  ) {
    cls = 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800';
  } else if (
    s.includes('hold') ||
    s.includes('held') ||
    s.includes('quarantine') ||
    s.includes('reject') ||
    s.includes('return') ||
    s.includes('void') ||
    s.includes('cancel') ||
    s.includes('revers') ||
    s.includes('overdue')
  ) {
    cls = 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800';
  } else if (s.includes('archived')) {
    cls = 'bg-slate-200/70 text-slate-600 dark:bg-slate-800/80 dark:text-slate-400';
  }
  return <span className={`badge ${cls}`}>{status}</span>;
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
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ocean-950 dark:text-white">{title}</h1>
        {subtitle && (
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const maxW =
    size === 'sm'
      ? 'max-w-md'
      : size === 'md'
      ? 'max-w-xl'
      : size === 'xl'
      ? 'max-w-5xl'
      : 'max-w-3xl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ocean-950/60 p-3 backdrop-blur-[1px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full ${maxW} flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-ocean-800 dark:bg-ocean-950`}
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 dark:border-ocean-800">
          <div>
            <h2 className="text-base font-semibold text-ocean-950 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-ocean-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ocean-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-ocean-800 dark:bg-ocean-950">
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 dark:border-ocean-800">
          <div>
            <h2 className="text-base font-semibold text-ocean-950 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-ocean-800 dark:hover:text-slate-200"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center dark:border-ocean-800 dark:bg-ocean-900/30">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-ocean-100 text-ocean-700 dark:bg-ocean-800 dark:text-tealbrand-300">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AccessRestrictedBanner({ moduleName, roleLabel }: { moduleName: string; roleLabel: string }) {
  return (
    <div className="card p-8 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-ocean-950 dark:text-white">
        Access Restricted for Current Demo Role
      </h2>
      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
        The active demo role <strong>{roleLabel}</strong> does not have permission to access{' '}
        <strong>{moduleName}</strong>. Switch roles using the top-bar selector (demo roles — not
        secure authentication).
      </p>
    </div>
  );
}
