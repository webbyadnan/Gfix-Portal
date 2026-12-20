import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';
import './Toast.css';
import { UISound } from '../../lib/animatedUi';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface Toast {
  id: number;
  message: string;
  description?: string;
  type: ToastType;
  leaving?: boolean;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType, description?: string) => void;
  success: (message: string, description?: string) => void;
  error: (message: string, description?: string) => void;
  info: (message: string, description?: string) => void;
  warning: (message: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 260);
  }, []);

  const addToast = useCallback((message: string, type: ToastType = 'info', description?: string) => {
    if (type === 'error') UISound.error();
    else if (type === 'success') UISound.success();
    else if (type === 'info') UISound.info();
    const id = ++nextId;
    setToasts((prev) => [...prev, { id, message, description, type }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);

  const value: ToastContextValue = {
    toast: addToast,
    success: (m, d) => addToast(m, 'success', d),
    error: (m, d) => addToast(m, 'error', d),
    info: (m, d) => addToast(m, 'info', d),
    warning: (m, d) => addToast(m, 'warning', d),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}${t.leaving ? ' toast--leaving' : ''}`} role={t.type === 'error' ? 'alert' : 'status'}>
            <div className="toast__body">
              <span className="toast__icon">
                {t.type === 'success' && <CheckCircle size={22} />}
                {t.type === 'error' && <AlertCircle size={22} />}
                {t.type === 'info' && <Info size={22} />}
                {t.type === 'warning' && <AlertCircle size={22} />}
              </span>
              <div className="toast__content">
                <p className="toast__title">{t.message}</p>
                {t.description && <p className="toast__message">{t.description}</p>}
              </div>
              <button type="button" className="toast__close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                <X size={18} />
              </button>
            </div>
            <div className="toast__progress">
              <div className="toast__progress-bar" />
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}