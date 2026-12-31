import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore();
  if (!toasts.length) return null;

  return (
    <div
      className="no-print fixed bottom-4 right-4 z-[80] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const styles =
          t.variant === 'success'
            ? 'border-emerald-200 bg-white text-emerald-900 dark:border-emerald-800 dark:bg-ocean-950 dark:text-emerald-200'
            : t.variant === 'error'
            ? 'border-rose-200 bg-white text-rose-900 dark:border-rose-800 dark:bg-ocean-950 dark:text-rose-200'
            : t.variant === 'warning'
            ? 'border-amber-200 bg-white text-amber-900 dark:border-amber-800 dark:bg-ocean-950 dark:text-amber-200'
            : 'border-sky-200 bg-white text-sky-900 dark:border-sky-800 dark:bg-ocean-950 dark:text-sky-200';
        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'error'
            ? XCircle
            : t.variant === 'warning'
            ? AlertTriangle
            : Info;
        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg ${styles}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 text-xs">
              <div className="font-semibold">{t.title}</div>
              {t.description && <div className="mt-0.5 opacity-85">{t.description}</div>}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
