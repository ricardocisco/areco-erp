import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface ToastInput {
  message: string;
  tone?: 'success' | 'danger';
  /** Quando existe, o aviso mostra "Desfazer" até expirar. */
  onUndo?: () => void;
  duration?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

const ToastContext = createContext<{ push: (toast: ToastInput) => void; clear: () => void }>({ push: () => {}, clear: () => {} });

export function useToast() {
  return useContext(ToastContext).push;
}

/** Fecha todos os avisos, por exemplo ao trocar de pessoa: um "Desfazer" não pode passar para outra pessoa. */
export function useClearToasts() {
  return useContext(ToastContext).clear;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback((toast: ToastInput) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { ...toast, id }]);
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({ push, clear }), [push, clear]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2">
        {items.map((t) => (
          <ToastView key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const duration = toast.duration ?? (toast.onUndo ? 6000 : 4000);

  useEffect(() => {
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss]);

  return (
    <div className="pointer-events-auto relative w-[420px] max-w-[calc(100vw-2rem)] animate-slide-up overflow-hidden rounded-md bg-text text-text-inverse shadow-overlay">
      <div className="flex items-center gap-3 px-4 py-3">
        {toast.tone === 'danger' ? (
          <XCircle className="h-4 w-4 shrink-0 text-danger-soft" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success-soft" />
        )}
        <p className="flex-1 text-sm">{toast.message}</p>
        {toast.onUndo && (
          <button
            className="rounded-sm px-2 py-1 text-sm font-semibold text-primary-soft hover:bg-text-inverse/10"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
          >
            Desfazer
          </button>
        )}
        <button className="rounded-sm p-1 text-text-inverse/60 hover:text-text-inverse" onClick={onDismiss} aria-label="Fechar aviso">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {toast.onUndo && (
        <div
          className={cn('absolute bottom-0 left-0 h-0.5 w-full origin-left bg-primary-soft/70')}
          style={{ animation: `shrink ${duration}ms linear forwards` }}
        />
      )}
    </div>
  );
}
