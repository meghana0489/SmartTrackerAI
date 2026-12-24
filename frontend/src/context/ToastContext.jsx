import React, { createContext, useCallback, useContext, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (message, type = 'info', duration = 3800) => {
      const id = `${Date.now()}-${Math.random()}`
      setToasts((prev) => [...prev.slice(-4), { id, message, type }])
      setTimeout(() => removeToast(id), duration)
    },
    [removeToast]
  )

  const iconFor = (type) => {
    if (type === 'success') return <CheckCircle2 size={18} color="#34d399" />
    if (type === 'error') return <XCircle size={18} color="#fb7185" />
    if (type === 'warning') return <AlertTriangle size={18} color="#fbbf24" />
    return <Info size={18} color="#38bdf8" />
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {iconFor(t.type)}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              className="btn-ghost"
              style={{ padding: 2 }}
              onClick={() => removeToast(t.id)}
              aria-label="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}

