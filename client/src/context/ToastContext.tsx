import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastItem['type']) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 max-w-sm md:bottom-6 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-sm shadow-xl backdrop-blur-md ${
                t.type === 'error'
                  ? 'theme-pill-danger'
                  : t.type === 'success'
                    ? 'theme-pill-success'
                    : 'theme-pill-accent'
              }`}
              style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
            >
              {t.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 theme-text-danger" />
              ) : t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 theme-text-success" />
              ) : (
                <Info className="w-4 h-4 shrink-0 mt-0.5 theme-text-accent" />
              )}
              <span className="flex-1 leading-snug theme-text-primary">{t.message}</span>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="theme-text-muted hover:theme-text-primary p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
