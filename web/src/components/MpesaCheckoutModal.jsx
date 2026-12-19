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

  const [phone, setPhone] = useState(user?.phone || '0712 345 678')
  const [stage, setStage] = useState('idle') // 'idle' | 'sending' | 'pin' | 'confirmed'
  const [receipt, setReceipt] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  if (!unit) return null

  const handleSimulateStkPush = async (e) => {
    e.preventDefault()
    const digits = phone.replace(/\D/g, '')
    const isValidKenyan =
      (digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10 ||
      (digits.startsWith('2547') || digits.startsWith('2541')) && digits.length === 12
    if (!isValidKenyan) {
      setErrorMsg('Enter a valid Kenyan M-PESA number (e.g. 0712 345 678).')
      return
    }

    setErrorMsg('')
    setStage('sending')

    try {
      await new Promise((r) => setTimeout(r, 850))
      setStage('pin')
      await new Promise((r) => setTimeout(r, 1150))

      const res = await api.post('/api/payments/mpesa-simulate', {
        unit_id: unit.id,
        phone,
      })

      setReceipt(res.data)
      setStage('confirmed')

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['units'] }),
        queryClient.invalidateQueries({ queryKey: ['unit-lessons', unit.id] }),
        queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] }),
      ])

      toast({
        title: `${unit.code} unlocked via M-PESA`,
        description: `Payment confirmed (Ref ${res.data.receipt}) — ${unit.title} is now ready to stream.`,
        variant: 'success',
      })
    } catch (err) {
      setStage('idle')
      setErrorMsg(err.response?.data?.error || 'Checkout failed.')
    }
  }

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
                disabled={stage === 'sending' || stage === 'pin'}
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
                  Unlocked!
                </h3>
                <p className="text-xs text-[#8D6E63] mt-0.5">
                  {unit.code} &bull; {unit.title}
                </p>
              </div>

              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-4 py-3 flex items-center justify-between text-xs">
                <span className="text-[#8D6E63]">M-PESA Ref</span>
                <span className="font-mono font-bold text-[#3E2723]">
                  {receipt?.receipt}
                </span>
              </div>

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
          ) : stage === 'sending' || stage === 'pin' ? (
            <div className="py-6 text-center space-y-4">
              <Loader2 className="h-8 w-8 text-[#3E2723] animate-spin mx-auto" />
              <div>
                <p className="font-serif text-lg font-bold text-[#3E2723]">
                  {stage === 'sending'
                    ? 'Sending M-PESA STK Push…'
                    : 'Confirming M-PESA Payment…'}
                </p>
                <p className="font-mono text-xs text-[#8D6E63] mt-1">{phone}</p>
                <p className="text-[11px] text-[#8D6E63] mt-1">
                  {stage === 'sending'
                    ? 'Prompting Safaricom handset'
                    : `Verifying KES ${Number(unit.price_kes).toLocaleString()} receipt`}
                </p>
              </div>
              <div className="h-1.5 w-48 mx-auto rounded-full bg-[#EFEBE9] overflow-hidden">
                <div
                  className={`h-full rounded-full bg-[#3E2723] transition-all duration-700 ${
                    stage === 'sending' ? 'w-2/5' : 'w-11/12'
                  }`}
                />
              </div>
            </div>
          ) : (
            <form onSubmit={handleSimulateStkPush} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                    {unit.title}
                  </h3>
                  <p className="text-xs text-[#8D6E63] mt-0.5">
                    {unit.access_duration_days || 180} days &bull; M-PESA
                  </p>
                </div>
                <span className="font-mono text-base font-bold text-[#3E2723] shrink-0">
                  KES {Number(unit.price_kes).toLocaleString()}
                </span>
              </div>

              <div>
                <label
                  htmlFor="mpesa-phone"
                  className="block text-xs font-semibold text-[#5D4037] mb-1.5"
                >
                  M-PESA Number
                </label>
                <div className="relative">
                  <Smartphone className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="mpesa-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-4 py-2.5 font-mono text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
                  />
                </div>
                {errorMsg && (
                  <p className="text-xs text-[#5D4037] mt-1.5">{errorMsg}</p>
                )}
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors cursor-pointer"
              >
                <span>Pay KES {Number(unit.price_kes).toLocaleString()}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
