import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { newId } from '../lib/ids';
import { cn } from '../lib/cn';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  detail?: string;
}

interface ToastApi {
  success: (message: string, detail?: string) => void;
  error: (message: string, detail?: string) => void;
  info: (message: string, detail?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    setToasts((items) => items.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const show = useCallback(
    (kind: ToastKind, message: string, detail?: string) => {
      const id = newId('toast');
      setToasts((items) => [...items.slice(-2), { id, kind, message, detail }]);
      const timer = setTimeout(() => dismiss(id), kind === 'error' ? 6500 : 4200);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    return () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
    };
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message, detail) => show('success', message, detail),
      error: (message, detail) => show('error', message, detail),
      info: (message, detail) => show('info', message, detail),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== 'undefined'
        ? createPortal(
            <div className="toast-stack" aria-live="polite" aria-atomic="false">
              {toasts.map((toast) => (
                <div key={toast.id} className={cn('toast', `toast--${toast.kind}`)} role="status">
                  <span className="toast__icon" aria-hidden="true">
                    {toast.kind === 'success' ? <CheckCircle2 size={18} /> : null}
                    {toast.kind === 'error' ? <CircleAlert size={18} /> : null}
                    {toast.kind === 'info' ? <Info size={18} /> : null}
                  </span>
                  <div className="toast__body">
                    <strong>{toast.message}</strong>
                    {toast.detail ? <span>{toast.detail}</span> : null}
                  </div>
                  <button type="button" className="toast__close" onClick={() => dismiss(toast.id)} aria-label="关闭提示">
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}
