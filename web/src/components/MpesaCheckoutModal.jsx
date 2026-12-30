import { useCallback, useEffect, useState } from 'react'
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
  Hash,
  HeartHandshake,
  Phone,
  Clock,
  CreditCard,
} from 'lucide-react'
import {
  claimMpesaReference,
  initializePaystackCheckout,
  initiateMpesaStkPush,
  normalizeKenyanMpesaPhone,
  verifyPaymentReference,
} from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { UnitVisualBanner } from './AcademyGraphics'

const STK_WAIT_SECONDS = 180
const STK_POLL_INTERVAL_MS = 4000

function formatCountdown(seconds) {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function MpesaCheckoutModal({
  unit,
  lesson = null,
  onClose,
  onUnlocked,
  onRequestFreeAccess,
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  // 'stk' (Paystack M-PESA STK Push) | 'mpesa_claim' (Manual M-PESA Code)
  const [method, setMethod] = useState('stk')
  // 'idle' | 'initializing' | 'stk_waiting' | 'stk_timeout' | 'redirecting' | 'verifying' | 'confirmed' | 'claimed'
  const [stage, setStage] = useState('idle')
  const [phoneInput, setPhoneInput] = useState('')
  const [stkSession, setStkSession] = useState(null)
  const [secondsLeft, setSecondsLeft] = useState(STK_WAIT_SECONDS)
  const [checkoutSession, setCheckoutSession] = useState(null)
  const [mpesaCode, setMpesaCode] = useState('')
  const [claimedTx, setClaimedTx] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  const isSingleRecording = Boolean(lesson)
  const amountKes = isSingleRecording
    ? Number(lesson?.price_kes ?? 100)
    : Number(unit?.price_kes ?? 0)
  const displayCode = unit?.code || 'KSL'
  const displayTitle = isSingleRecording ? lesson?.title : unit?.title
  const targetUnitId = unit?.id || lesson?.unit_id

  const normalizedPhone = normalizeKenyanMpesaPhone(phoneInput)
  const hasPhoneInput = phoneInput.trim().length > 0
  const isPhoneValid = Boolean(normalizedPhone)

  const invalidateEnrollmentQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['units'] }),
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] }),
      queryClient.invalidateQueries({ queryKey: ['lesson-play'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] }),
    ])
  }, [queryClient])

  const markPaymentConfirmed = useCallback(
    async (data) => {
      await invalidateEnrollmentQueries()
      setStage('confirmed')
      onUnlocked?.(data)
      toast({
        title: isSingleRecording ? 'Recording unlocked' : `${displayCode} unlocked`,
        description:
          data?.message ||
          (isSingleRecording
            ? `"${lesson?.title}" is now ready to stream.`
            : `${unit?.title} is now ready to stream.`),
        variant: 'success',
      })
    },
    [displayCode, invalidateEnrollmentQueries, isSingleRecording, lesson?.title, onUnlocked, toast, unit?.title]
  )

  // Countdown timer during M-PESA STK push waiting window (~180s)
  useEffect(() => {
    if (stage !== 'stk_waiting') return
    if (secondsLeft <= 0) {
      setStage('stk_timeout')
      return
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setStage('stk_timeout')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [stage, secondsLeft])

  // Poll /api/payments/verify/:reference every 4s while waiting on STK push
  useEffect(() => {
    if (stage !== 'stk_waiting' || !stkSession?.reference) return
    let cancelled = false
    let inFlight = false

    const pollOnce = async () => {
      if (cancelled || inFlight) return
      inFlight = true
      try {
        const data = await verifyPaymentReference(stkSession.reference)
        if (cancelled) return

        const status = (data?.status || '').toLowerCase()
        if (status === 'success') {
          await markPaymentConfirmed(data)
          return
        }
        if (status === 'failed' || status === 'abandoned' || status === 'reversed') {
          setStage('idle')
          setErrorMsg(
            data?.message ||
              data?.gateway_response ||
              'M-PESA prompt was cancelled or declined. Please try again.'
          )
        }
      } catch {
        // Ignore transient poll errors while waiting for customer PIN entry
      } finally {
        inFlight = false
      }
    }

    const interval = setInterval(pollOnce, STK_POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [stage, stkSession?.reference, markPaymentConfirmed])

  if (!unit && !lesson) return null

  const handleStkPushSubmit = async (e) => {
    e.preventDefault()
    if (!isPhoneValid) {
      setErrorMsg(
        'Enter a valid Kenyan M-PESA phone number (e.g. 0712345678, 0112345678, or +254712345678).'
      )
      return
    }

    setErrorMsg('')
    setStage('initializing')

    try {
      const data = await initiateMpesaStkPush({
        phone: normalizedPhone,
        unitId: unit?.id,
        lessonId: lesson?.id,
      })

      setStkSession(data)
      if ((data?.status || '').toLowerCase() === 'success') {
        await markPaymentConfirmed(data)
        return
      }

      setSecondsLeft(STK_WAIT_SECONDS)
      setStage('stk_waiting')
    } catch (err) {
      setStage('idle')
      const code = err.response?.data?.code
      if (err.response?.status === 409 && code === 'ALREADY_UNLOCKED') {
        await markPaymentConfirmed({ message: 'You already have active access.' })
        return
      }
      setErrorMsg(
        err.response?.data?.error ||
          err.message ||
          'Unable to send M-PESA STK push prompt.'
      )
    }
  }

  const handleManualVerifyStk = async () => {
    if (!stkSession?.reference) return
    setErrorMsg('')
    setStage('verifying')

    try {
      const data = await verifyPaymentReference(stkSession.reference)
      const status = (data?.status || '').toLowerCase()
      if (status === 'success') {
        await markPaymentConfirmed(data)
        return
      }
      if (status === 'failed' || status === 'abandoned' || status === 'reversed') {
        setStage('idle')
        setErrorMsg(
          data?.message ||
            data?.gateway_response ||
            'M-PESA payment was cancelled or failed. Please try again.'
        )
        return
      }
      if (secondsLeft > 0) {
        setStage('stk_waiting')
      } else {
        setStage('stk_timeout')
      }
      setErrorMsg(
        data?.message ||
          'Still waiting for M-PESA confirmation. Complete the PIN prompt on your phone.'
      )
    } catch (err) {
      setStage(secondsLeft > 0 ? 'stk_waiting' : 'stk_timeout')
      setErrorMsg(
        err.response?.data?.error || err.message || 'Could not verify payment status yet.'
      )
    }
  }

  const handleInitializeHostedCheckout = async () => {
    setErrorMsg('')
    setStage('initializing')

    try {
      const data = await initializePaystackCheckout({
        unitId: unit?.id,
        lessonId: lesson?.id,
      })
      if (!data.authorization_url || !data.reference) {
        throw new Error('Paystack checkout session did not return a payment URL.')
      }

      setCheckoutSession(data)
      setStage('redirecting')
      window.location.assign(data.authorization_url)
    } catch (err) {
      setStage('idle')
      setErrorMsg(
        err.response?.data?.error ||
          err.message ||
          'Unable to initialize Paystack web checkout.'
      )
      if (err.response?.status === 409) {
        await invalidateEnrollmentQueries()
      }
    }
  }

  const handleVerifyHostedReference = async () => {
    if (!checkoutSession?.reference) return
    setErrorMsg('')
    setStage('verifying')

    try {
      const data = await verifyPaymentReference(checkoutSession.reference)
      if ((data?.status || '').toLowerCase() === 'success') {
        await markPaymentConfirmed(data)
      } else {
        setStage('redirecting')
        setErrorMsg(
          data?.message ||
            'Payment has not completed yet. Complete payment on Paystack and try verifying again.'
        )
      }
    } catch (err) {
      setStage('redirecting')
      setErrorMsg(
        err.response?.data?.error || err.message || 'Could not verify payment status.'
      )
    }
  }

  const handleClaimMpesa = async (e) => {
    e.preventDefault()
    const cleanRef = mpesaCode.trim().toUpperCase()
    if (cleanRef.length < 4) {
      setErrorMsg('Please enter a valid M-PESA confirmation code (at least 4 characters).')
      return
    }

    setErrorMsg('')
    setStage('initializing')

    try {
      const data = await claimMpesaReference({
        mpesaReference: cleanRef,
        unitId: unit?.id,
        lessonId: lesson?.id,
      })

      await invalidateEnrollmentQueries()
      setClaimedTx(data.transaction || { mpesa_reference: cleanRef, amount_kes: amountKes })
      setStage('claimed')
      toast({
        title: 'M-PESA reference submitted',
        description: data.message || `Reference ${cleanRef} recorded for verification.`,
        variant: 'success',
      })
    } catch (err) {
      setStage('idle')
      const code = err.response?.data?.code
      if (err.response?.status === 409 && code === 'DUPLICATE_MPESA_REFERENCE') {
        setErrorMsg(
          'This M-PESA confirmation code has already been claimed and cannot be reused.'
        )
      } else if (err.response?.status === 409 && code === 'ALREADY_UNLOCKED') {
        await markPaymentConfirmed({ message: 'You already have active access.' })
      } else {
        setErrorMsg(
          err.response?.data?.error ||
            err.message ||
            'Could not submit M-PESA reference.'
        )
      }
    }
  }

  const busy = stage === 'initializing' || stage === 'verifying'
  const waitProgressPct = Math.round(
    ((STK_WAIT_SECONDS - secondsLeft) / STK_WAIT_SECONDS) * 100
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231714]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#EFEBE9] shadow-2xl overflow-hidden">
        <div className="relative">
          <UnitVisualBanner
            code={
              isSingleRecording
                ? `${displayCode} • WEEK ${lesson.week_number || 1}`
                : displayCode
            }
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
                  {isSingleRecording ? 'Recording Unlocked!' : 'Unit Unlocked!'}
                </h3>
                <p className="text-xs text-[#8D6E63] mt-0.5">
                  {displayCode} &bull; {displayTitle}
                </p>
              </div>

              {(stkSession?.reference || checkoutSession?.reference) && (
                <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-4 py-3 flex items-center justify-between text-xs">
                  <span className="text-[#8D6E63]">Reference</span>
                  <span className="font-mono font-bold text-[#3E2723]">
                    {stkSession?.reference || checkoutSession?.reference}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose()
                  if (targetUnitId) {
                    navigate(
                      isSingleRecording
                        ? `/units/${targetUnitId}?lesson=${lesson.id}`
                        : `/units/${targetUnitId}`
                    )
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start Watching</span>
              </button>
            </div>
          ) : stage === 'stk_waiting' && stkSession ? (
            <div className="space-y-4 py-1">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-2xl bg-[#FAF7F5] border border-[#D7CCC8] text-[#3E2723] flex items-center justify-center shrink-0">
                  <Loader2 className="h-5 w-5 animate-spin text-[#3E2723]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-tight">
                    Check Your Phone
                  </h3>
                  <p className="text-xs text-[#6D4C41] mt-1 leading-relaxed">
                    {stkSession.display_text ||
                      'Enter your M-PESA PIN on your phone to authorize this payment.'}
                  </p>
                </div>
              </div>

              {/* Waiting Countdown & Progress Bar (~180s) */}
              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#5D4037] font-medium">
                    <Clock className="h-3.5 w-3.5 text-[#C59B6D]" />
                    <span>Waiting for M-PESA…</span>
                  </span>
                  <span className="font-mono font-bold text-[#3E2723]">
                    {formatCountdown(secondsLeft)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#3E2723] transition-all duration-1000 ease-linear"
                    style={{ width: `${Math.min(100, Math.max(4, waitProgressPct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#8D6E63]">
                  <span className="font-mono">{stkSession.phone || normalizedPhone}</span>
                  <span className="font-mono font-semibold text-[#3E2723]">
                    KES {Number(stkSession.amount_kes ?? amountKes).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#8D6E63] pt-1 border-t border-[#EFEBE9]">
                  <span>Ref</span>
                  <span className="font-mono">{stkSession.reference}</span>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleManualVerifyStk}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>I&apos;ve Entered PIN — Check Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStage('idle')
                    setErrorMsg('')
                  }}
                  className="w-full rounded-full border border-[#D7CCC8] bg-white px-5 py-2 text-xs font-semibold text-[#5D4037] hover:bg-[#FAF7F5] cursor-pointer"
                >
                  Change Phone Number
                </button>
              </div>
            </div>
          ) : stage === 'stk_timeout' && stkSession ? (
            <div className="space-y-4 py-1">
              <div className="text-center space-y-1.5">
                <div className="mx-auto h-11 w-11 rounded-full bg-[#FAF7F5] border border-[#D7CCC8] flex items-center justify-center text-[#8D6E63]">
                  <Clock className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-bold text-[#3E2723]">
                  Confirmation Timed Out
                </h3>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  We didn&apos;t receive confirmation within 3 minutes. If you already entered your
                  M-PESA PIN, tap <strong>Check Status</strong> or submit your M-PESA code below.
                </p>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleManualVerifyStk}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Check Payment Status</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStage('idle')
                      setMethod('stk')
                      setErrorMsg('')
                    }}
                    className="rounded-full border border-[#D7CCC8] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer"
                  >
                    Resend Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStage('idle')
                      setMethod('mpesa_claim')
                      setErrorMsg('')
                    }}
                    className="rounded-full border border-[#D7CCC8] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer"
                  >
                    Enter M-PESA Code
                  </button>
                </div>
              </div>
            </div>
          ) : stage === 'claimed' && claimedTx ? (
            <div className="text-center space-y-4 py-1">
              <div className="mx-auto h-13 w-13 rounded-full bg-[#FAF7F5] border-2 border-[#3E2723] flex items-center justify-center text-[#3E2723]">
                <CheckCircle2 className="h-6 w-6" />
              </div>

              <div>
                <h3 className="font-serif text-xl font-bold text-[#3E2723]">
                  M-PESA Code Submitted
                </h3>
                <p className="text-xs text-[#6D4C41] mt-1 leading-relaxed">
                  Your M-PESA reference has been logged for verification. Once confirmed by the
                  admin, your access will activate automatically.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-4 py-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#8D6E63]">M-PESA Code</span>
                  <span className="font-mono font-bold text-[#3E2723]">
                    {claimedTx.mpesa_reference}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8D6E63]">Amount</span>
                  <span className="font-mono font-semibold text-[#3E2723]">
                    KES {Number(claimedTx.amount_kes ?? amountKes).toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full inline-flex items-center justify-center rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : stage === 'initializing' || stage === 'verifying' ? (
            <div className="py-6 text-center space-y-4">
              <Loader2 className="h-8 w-8 text-[#3E2723] animate-spin mx-auto" />
              <div>
                <p className="font-serif text-lg font-bold text-[#3E2723]">
                  {stage === 'verifying'
                    ? 'Verifying Payment…'
                    : method === 'mpesa_claim'
                    ? 'Submitting M-PESA Reference…'
                    : 'Sending M-PESA Prompt…'}
                </p>
                <p className="text-[11px] text-[#8D6E63] mt-1">
                  {stage === 'verifying'
                    ? `Confirming reference ${stkSession?.reference || checkoutSession?.reference || ''}`
                    : method === 'mpesa_claim'
                    ? `Checking code ${mpesaCode.trim().toUpperCase()}`
                    : `Preparing KES ${amountKes.toLocaleString()} STK push`}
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
                  Redirecting you to Paystack checkout. Once paid, you will return automatically or
                  you can verify below.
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
                  onClick={handleVerifyHostedReference}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#D7CCC8] bg-white px-5 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>I&apos;ve Paid — Verify Now</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8D6E63]">
                    {isSingleRecording
                      ? `Single Recording • Week ${lesson.week_number || 1}`
                      : 'Full Unit Bundle'}
                  </span>
                  <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug mt-0.5">
                    {displayTitle}
                  </h3>
                  {isSingleRecording && lesson.topic && (
                    <p className="text-[11px] font-medium text-[#5D4037] mt-0.5">
                      {lesson.topic}
                    </p>
                  )}
                  <p className="text-xs text-[#8D6E63] mt-0.5">
                    {unit?.access_duration_days || 180} days &bull; Instant M-PESA unlock
                  </p>
                </div>
                <span className="font-mono text-base font-bold text-[#3E2723] shrink-0">
                  KES {amountKes.toLocaleString()}
                </span>
              </div>

              {/* Payment Method Switcher */}
              <div className="grid grid-cols-2 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('stk')
                    setErrorMsg('')
                  }}
                  className={`rounded-full py-1.5 transition-colors cursor-pointer ${
                    method === 'stk'
                      ? 'bg-[#3E2723] text-white'
                      : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  M-PESA Prompt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('mpesa_claim')
                    setErrorMsg('')
                  }}
                  className={`rounded-full py-1.5 transition-colors cursor-pointer ${
                    method === 'mpesa_claim'
                      ? 'bg-[#3E2723] text-white'
                      : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  Have M-PESA Code?
                </button>
              </div>

              {method === 'stk' ? (
                <form onSubmit={handleStkPushSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="modal-mpesa-phone"
                      className="block text-xs font-semibold text-[#5D4037] mb-1"
                    >
                      M-PESA Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="modal-mpesa-phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phoneInput}
                        onChange={(e) => {
                          setPhoneInput(e.target.value)
                          if (errorMsg) setErrorMsg('')
                        }}
                        placeholder="0712 345 678 or 0112 345 678"
                        className={`w-full rounded-xl border bg-white pl-10 pr-3.5 py-2.5 font-mono text-sm text-[#2B1B17] placeholder:font-sans placeholder:text-[#8D6E63] focus:outline-none ${
                          hasPhoneInput
                            ? isPhoneValid
                              ? 'border-[#3E2723] bg-[#FAF7F5]/40'
                              : 'border-red-400 focus:border-red-500'
                            : 'border-[#D7CCC8] focus:border-[#3E2723]'
                        }`}
                      />
                    </div>
                    {hasPhoneInput ? (
                      isPhoneValid ? (
                        <p className="mt-1 text-[11px] text-[#3E2723] inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3 text-[#3E2723]" />
                          <span>
                            STK push will be sent to{' '}
                            <strong className="font-mono">{normalizedPhone}</strong>
                          </span>
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-red-700 inline-flex items-center gap-1">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Use a Kenyan number: 07…, 01…, or +254…</span>
                        </p>
                      )
                    ) : (
                      <p className="mt-1 text-[11px] text-[#8D6E63]">
                        You&apos;ll receive an M-PESA PIN prompt directly on your phone.
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#6D4C41]">
                      <Smartphone className="h-3.5 w-3.5 text-[#C59B6D] shrink-0" />
                      <span>Account</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#3E2723] truncate max-w-[190px]">
                      {user?.email}
                    </span>
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                      <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={hasPhoneInput && !isPhoneValid}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <span>Send M-PESA Prompt (KES {amountKes.toLocaleString()})</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#8D6E63]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#C59B6D]" />
                      <span>Powered by Paystack</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleInitializeHostedCheckout}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5D4037] hover:text-[#3E2723] underline underline-offset-2 cursor-pointer"
                    >
                      <CreditCard className="h-3 w-3" />
                      <span>Pay by Card / Web</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleClaimMpesa} className="space-y-4">
                  <div className="rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] p-3.5 text-[11px] text-[#6D4C41] leading-relaxed">
                    Already paid{' '}
                    <strong className="text-[#3E2723]">KES {amountKes.toLocaleString()}</strong> via
                    direct M-PESA? Paste your M-PESA transaction code below. Each code can only be
                    claimed once.
                  </div>

                  <div>
                    <label
                      htmlFor="modal-mpesa-code"
                      className="block text-xs font-semibold text-[#5D4037] mb-1"
                    >
                      M-PESA Confirmation Code
                    </label>
                    <div className="relative">
                      <Hash className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="modal-mpesa-code"
                        type="text"
                        required
                        minLength={4}
                        maxLength={64}
                        value={mpesaCode}
                        onChange={(e) => {
                          setMpesaCode(e.target.value)
                          if (errorMsg) setErrorMsg('')
                        }}
                        placeholder="e.g. SJ48ABC123"
                        className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-3.5 py-2.5 font-mono text-sm uppercase text-[#2B1B17] placeholder:normal-case placeholder:font-sans placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
                      />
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
                    <span>Submit M-PESA Code</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}

              {onRequestFreeAccess && (
                <div className="pt-2 border-t border-[#EFEBE9] text-center">
                  <button
                    type="button"
                    onClick={() => onRequestFreeAccess(unit, lesson)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5D4037] hover:text-[#3E2723] cursor-pointer"
                  >
                    <HeartHandshake className="h-3.5 w-3.5 text-[#C59B6D]" />
                    <span>Need financial assistance? Request Free Access</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
