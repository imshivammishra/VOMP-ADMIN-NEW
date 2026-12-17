// Developed by Builtify.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { AdminIcon } from '@/components/admin';

export type ToastTone = 'success' | 'error' | 'info';

export type Toast = {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
};

type ToastContextValue = {
  toast: (input: Omit<Toast, 'id'>) => string;
  dismiss: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_TTL_MS = 4500;

export function AdminToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const toast = useCallback(
    (input: Omit<Toast, 'id'>) => {
      const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      setToasts((current) => [...current, { ...input, id }]);
      const timer = setTimeout(() => dismiss(id), TOAST_TTL_MS);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const timersMap = timers.current;
    return () => {
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed bottom-6 right-6 z-[80] flex w-full max-w-sm flex-col gap-3"
      >
        {toasts.map((entry) => (
          <ToastCard key={entry.id} toast={entry} onDismiss={() => dismiss(entry.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error('useToast must be used inside <AdminToastProvider>.');
  }
  return value;
}

const toneStyles: Record<ToastTone, { ring: string; icon: 'checkCircle' | 'alert' | 'note'; iconColor: string }> = {
  success: { ring: 'border-emerald-200 bg-emerald-50', icon: 'checkCircle', iconColor: 'text-emerald-600' },
  error: { ring: 'border-rose-200 bg-rose-50', icon: 'alert', iconColor: 'text-rose-600' },
  info: { ring: 'border-slate-200 bg-white', icon: 'note', iconColor: 'text-slate-600' },
};

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }): JSX.Element {
  const style = toneStyles[toast.tone];
  return (
    <div
      role="status"
      className={`pointer-events-auto rounded-[10px] border ${style.ring} px-4 py-3 shadow-[var(--shadow-sm)]`}
    >
      <div className="flex items-start gap-3">
        <AdminIcon name={style.icon} className={`mt-0.5 h-5 w-5 ${style.iconColor}`} />
        <div className="flex-1">
          <p className="text-sm font-semibold text-slate-950">{toast.title}</p>
          {toast.description ? (
            <p className="mt-1 text-sm text-slate-600">{toast.description}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="Dismiss notification"
        >
          <AdminIcon name="close" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
