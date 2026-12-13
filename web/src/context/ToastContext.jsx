import { createContext, useContext, useState, useCallback } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    ({ title, description, variant = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, title, description, variant }])
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-3.5 shadow-md ${
              t.variant === 'error'
                ? 'border-[#5D4037]'
                : 'border-[#D7CCC8]'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {t.variant === 'success' && (
                <CheckCircle2 className="h-4.5 w-4.5 text-[#4E342E]" />
              )}
              {t.variant === 'error' && (
                <AlertCircle className="h-4.5 w-4.5 text-[#3E2723]" />
              )}
              {t.variant === 'info' && (
                <Info className="h-4.5 w-4.5 text-[#795548]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              {t.title && (
                <p className="text-sm font-semibold text-[#3E2723] leading-snug">
                  {t.title}
                </p>
              )}
              {t.description && (
                <p className="text-xs text-[#6D4C41] mt-0.5 leading-snug">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="text-[#8D6E63] hover:text-[#3E2723] p-0.5 rounded"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
