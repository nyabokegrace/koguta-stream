import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  X,
  Loader2,
  ArrowRight,
  Smartphone,
  CheckCircle2,
  Play,
  ExternalLink,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { UnitVisualBanner } from './AcademyGraphics'

export default function MpesaCheckoutModal({ unit, onClose }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [stage, setStage] = useState('idle') // 'idle' | 'initializing' | 'redirecting' | 'verifying' | 'confirmed'
  const [checkoutSession, setCheckoutSession] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  if (!unit) return null

  const invalidateEnrollmentQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['units'] }),
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] }),
    ])
  }

  const handleInitializePayment = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setStage('initializing')

    try {
      const res = await api.post('/api/payments/initialize', {
        unit_id: unit.id,
      })

      const data = res.data || {}
      if (!data.authorization_url || !data.reference) {
        throw new Error('Paystack checkout session did not return a payment URL.')
      }

      setCheckoutSession(data)
      setStage('redirecting')

      // Redirect browser to Paystack hosted checkout (M-PESA & Card).
      // Paystack redirects back to /dashboard?payment=verify&reference=...
      window.location.assign(data.authorization_url)
    } catch (err) {
      setStage('idle')
      const msg =
        err.response?.data?.error ||
        err.message ||
        'Unable to initialize Paystack checkout.'
      setErrorMsg(msg)

      // If backend reports 409 (already enrolled), refresh dashboard enrollments cleanly
      if (err.response?.status === 409) {
        await invalidateEnrollmentQueries()
      }
    }
  }

  const handleVerifyReference = async () => {
    if (!checkoutSession?.reference) return
    setErrorMsg('')
    setStage('verifying')

    try {
      const res = await api.post(
        `/api/payments/verify/${encodeURIComponent(checkoutSession.reference)}`
      )
      const data = res.data || {}

      if (data.status === 'success') {
        await invalidateEnrollmentQueries()
        setStage('confirmed')
        toast({
          title: `${unit.code} unlocked`,
          description: data.message || `${unit.title} is now ready to stream.`,
          variant: 'success',
        })
      } else {
        setStage('redirecting')
        setErrorMsg(
          data.message ||
            'Payment has not completed yet. Complete the M-PESA prompt on Paystack and try verifying again.'
        )
      }
    } catch (err) {
      setStage('redirecting')
      setErrorMsg(
        err.response?.data?.error || err.message || 'Could not verify payment status.'
      )
    }
  }

  const busy = stage === 'initializing' || stage === 'verifying'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231714]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#EFEBE9] shadow-2xl overflow-hidden">
        <div className="relative">
          <UnitVisualBanner
            code={unit.code}
            enrolled
            compact
            rightBadge={
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="rounded-full p-1 text-white/80 hover:text-white hover:bg-white/15 cursor-pointer disabled:opacity-40"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            }
          />
        </div>

        <div className="p-6">
          {stage === 'confirmed' ? (
            <div className="text-center space-y-5 py-1">
              <div className="mx-auto h-13 w-13 rounded-full bg-[#FAF7F5] border-2 border-[#3E2723] flex items-center justify-center text-[#3E2723]">
                <CheckCircle2 className="h-6 w-6" />
              </div>

              <div>
                <h3 className="font-serif text-xl font-bold text-[#3E2723]">
                  Unit Unlocked!
                </h3>
                <p className="text-xs text-[#8D6E63] mt-0.5">
                  {unit.code} &bull; {unit.title}
                </p>
              </div>

              {checkoutSession?.reference && (
                <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-4 py-3 flex items-center justify-between text-xs">
                  <span className="text-[#8D6E63]">Paystack Ref</span>
                  <span className="font-mono font-bold text-[#3E2723]">
                    {checkoutSession.reference}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate(`/units/${unit.id}`)
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start Watching</span>
              </button>
            </div>
          ) : stage === 'initializing' || stage === 'verifying' ? (
            <div className="py-6 text-center space-y-4">
              <Loader2 className="h-8 w-8 text-[#3E2723] animate-spin mx-auto" />
              <div>
                <p className="font-serif text-lg font-bold text-[#3E2723]">
                  {stage === 'initializing'
                    ? 'Connecting to Paystack…'
                    : 'Verifying Payment…'}
                </p>
                <p className="text-[11px] text-[#8D6E63] mt-1">
                  {stage === 'initializing'
                    ? `Preparing KES ${Number(unit.price_kes).toLocaleString()} M-PESA checkout`
                    : `Confirming reference ${checkoutSession?.reference || ''}`}
                </p>
              </div>
            </div>
          ) : stage === 'redirecting' && checkoutSession ? (
            <div className="space-y-4 py-1">
              <div className="space-y-1">
                <p className="font-serif text-lg font-bold text-[#3E2723]">
                  Complete Payment on Paystack
                </p>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  Redirecting you to Paystack M-PESA checkout. Once paid, you will return to your
                  dashboard automatically or you can verify below.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-4 py-3 flex items-center justify-between text-xs">
                <span className="text-[#8D6E63]">Reference</span>
                <span className="font-mono font-bold text-[#3E2723]">
                  {checkoutSession.reference}
                </span>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2">
                <a
                  href={checkoutSession.authorization_url}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                >
                  <span>Open Paystack Checkout</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <button
                  type="button"
                  onClick={handleVerifyReference}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#D7CCC8] bg-white px-5 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>I&apos;ve Paid — Verify Now</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInitializePayment} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                    {unit.title}
                  </h3>
                  <p className="text-xs text-[#8D6E63] mt-0.5">
                    {unit.access_duration_days || 180} days &bull; M-PESA &amp; Card via Paystack
                  </p>
                </div>
                <span className="font-mono text-base font-bold text-[#3E2723] shrink-0">
                  KES {Number(unit.price_kes).toLocaleString()}
                </span>
              </div>

              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] p-3.5 space-y-2 text-xs text-[#5D4037]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8D6E63]">Student Account</span>
                  <span className="font-mono text-[11px] font-semibold text-[#3E2723] truncate max-w-[180px]">
                    {user?.email}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#6D4C41]">
                  <Smartphone className="h-3.5 w-3.5 text-[#C59B6D] shrink-0" />
                  <span>Pay with M-PESA STK Push or Card on Paystack&apos;s secure page.</span>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors cursor-pointer"
              >
                <span>Pay KES {Number(unit.price_kes).toLocaleString()} with Paystack</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[10px] text-[#8D6E63]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C59B6D]" />
                <span>Verified automatically on return &amp; via webhook</span>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
