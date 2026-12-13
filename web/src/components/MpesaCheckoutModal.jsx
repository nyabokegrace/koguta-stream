import { useState } from 'react'
import { X, Loader2, ArrowRight } from 'lucide-react'
import api from '../lib/api'
import { useToast } from '../context/ToastContext'

export default function MpesaCheckoutModal({ unit, onClose }) {
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  if (!unit) return null

  const handleCheckout = async () => {
    setSubmitting(true)
    try {
      const res = await api.post('/api/payments/initialize', {
        unit_id: unit.id,
      })
      const { authorization_url } = res.data
      if (authorization_url) {
        window.location.href = authorization_url
      } else {
        throw new Error('Checkout link unavailable.')
      }
    } catch (err) {
      toast({
        title: 'Checkout failed',
        description: err.response?.data?.error || err.message || 'Please try again.',
        variant: 'error',
      })
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1B17]/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-xl bg-white border border-[#D7CCC8] shadow-xl overflow-hidden">
        <div className="bg-[#4E342E] px-5 py-4 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-[#D7CCC8]">
              {unit.code}
            </span>
            <h3 className="text-base font-bold leading-snug">{unit.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1 text-white/80 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EFEBE9] pb-3">
            <span className="text-xs text-[#6D4C41]">
              {unit.access_duration_days || 180} days access &bull; M-PESA / Card
            </span>
            <span className="text-lg font-bold text-[#3E2723]">
              KES {Number(unit.price_kes).toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 rounded-lg border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={submitting}
              className="flex-[1.5] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4E342E] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#3E2723] disabled:opacity-70 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>Pay with M-PESA</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
