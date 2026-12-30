import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  X,
  Loader2,
  Send,
  AlertCircle,
  CheckCircle2,
  HeartHandshake,
} from 'lucide-react'
import api from '../lib/api'
import { useToast } from '../context/ToastContext'

export default function RequestFreeAccessModal({
  units = [],
  initialUnit = null,
  initialLesson = null,
  onClose,
}) {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [scope, setScope] = useState(initialLesson ? 'lesson' : 'unit')
  const [selectedUnitId, setSelectedUnitId] = useState(
    initialUnit?.id || initialLesson?.unit_id || units[0]?.id || ''
  )
  const [selectedLessonId, setSelectedLessonId] = useState(initialLesson?.id || '')
  const [reason, setReason] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [submittedRequest, setSubmittedRequest] = useState(null)

  const selectedUnit =
    units.find((u) => u.id === selectedUnitId) || initialUnit || null
  const availableLessons = selectedUnit?.lessons || (initialLesson ? [initialLesson] : [])
  const effectiveLessonId = availableLessons.some((l) => l.id === selectedLessonId)
    ? selectedLessonId
    : availableLessons[0]?.id || ''

  const submitMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/access-requests', payload)
      return res.data
    },
    onSuccess: (data) => {
      setErrorMsg('')
      setSubmittedRequest(data.request)
      queryClient.invalidateQueries({ queryKey: ['my-access-requests'] })
      queryClient.invalidateQueries({ queryKey: ['admin-access-requests'] })
      toast({
        title: 'Free access request submitted',
        description: data.message || 'Your request has been added to the review queue.',
        variant: 'success',
      })
    },
    onError: (err) => {
      const isDuplicate =
        err.response?.status === 409 &&
        err.response?.data?.code === 'DUPLICATE_PENDING_REQUEST'
      const msg = isDuplicate
        ? 'You already have a pending free-access request for this item. Please wait for review.'
        : err.response?.data?.error ||
          err.message ||
          'Could not submit your free-access request.'
      setErrorMsg(msg)
    },
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanReason = reason.trim()
    if (cleanReason.length < 5) {
      setErrorMsg('Please briefly explain your request (at least 5 characters).')
      return
    }
    if (scope === 'lesson' && !effectiveLessonId) {
      setErrorMsg('Please select a recording or switch to Full Unit.')
      return
    }
    if (scope === 'unit' && !selectedUnitId) {
      setErrorMsg('Please select an ATP unit.')
      return
    }

    setErrorMsg('')
    submitMutation.mutate(
      scope === 'lesson'
        ? { lesson_id: effectiveLessonId, reason: cleanReason }
        : { unit_id: selectedUnitId, reason: cleanReason }
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231714]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#EFEBE9] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#231714] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-white/10 flex items-center justify-center text-[#C59B6D] shrink-0">
              <HeartHandshake className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-base font-bold leading-tight">
                Request Free Access
              </h3>
              <p className="text-[11px] text-[#D7CCC8]">
                Fee waiver &amp; scholarship review queue
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitMutation.isPending}
            className="rounded-full p-1 text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {submittedRequest ? (
            <div className="text-center space-y-4 py-1">
              <div className="mx-auto h-12 w-12 rounded-full bg-[#FAF7F5] border-2 border-[#3E2723] flex items-center justify-center text-[#3E2723]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h4 className="font-serif text-lg font-bold text-[#3E2723]">
                  Request Received
                </h4>
                <p className="text-xs text-[#6D4C41] mt-1 leading-relaxed">
                  Your request for{' '}
                  <strong className="text-[#3E2723]">
                    {submittedRequest.lesson_title
                      ? `${submittedRequest.unit_code} Week ${submittedRequest.week_number || 1} — ${submittedRequest.lesson_title}`
                      : `${submittedRequest.unit_code} ${submittedRequest.unit_title}`}
                  </strong>{' '}
                  is now <span className="font-semibold">pending</span> review. You can track its
                  status on your Dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full bg-[#3E2723] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Target Scope Switcher */}
              <div className="grid grid-cols-2 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setScope('lesson')
                    setErrorMsg('')
                  }}
                  className={`rounded-full py-1.5 transition-colors cursor-pointer ${
                    scope === 'lesson'
                      ? 'bg-[#3E2723] text-white'
                      : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  Single Recording
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('unit')
                    setErrorMsg('')
                  }}
                  className={`rounded-full py-1.5 transition-colors cursor-pointer ${
                    scope === 'unit'
                      ? 'bg-[#3E2723] text-white'
                      : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  Full ATP Unit
                </button>
              </div>

              {units.length > 0 && (
                <div>
                  <label
                    htmlFor="free-req-unit"
                    className="block text-xs font-semibold text-[#5D4037] mb-1"
                  >
                    ATP Unit
                  </label>
                  <select
                    id="free-req-unit"
                    value={selectedUnitId}
                    onChange={(e) => {
                      setSelectedUnitId(e.target.value)
                      setSelectedLessonId('')
                      if (errorMsg) setErrorMsg('')
                    }}
                    className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scope === 'lesson' && (
                <div>
                  <label
                    htmlFor="free-req-lesson"
                    className="block text-xs font-semibold text-[#5D4037] mb-1"
                  >
                    Recording
                  </label>
                  <select
                    id="free-req-lesson"
                    disabled={availableLessons.length === 0}
                    value={effectiveLessonId}
                    onChange={(e) => {
                      setSelectedLessonId(e.target.value)
                      if (errorMsg) setErrorMsg('')
                    }}
                    className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none disabled:bg-[#FAF7F5]"
                  >
                    {availableLessons.length === 0 ? (
                      <option value="">No recordings published in this unit yet</option>
                    ) : (
                      availableLessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          Week {l.week_number || 1} — {l.title} (KES {Number(l.price_kes ?? 100)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="free-req-reason"
                  className="block text-xs font-semibold text-[#5D4037] mb-1"
                >
                  Reason for Request
                </label>
                <textarea
                  id="free-req-reason"
                  rows={4}
                  required
                  minLength={5}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value)
                    if (errorMsg) setErrorMsg('')
                  }}
                  placeholder="Share why you are requesting free access (e.g. HELB delay, live-class attendee, scholarship support)…"
                  className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none resize-none leading-relaxed"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitMutation.isPending ||
                  (scope === 'lesson' && !effectiveLessonId)
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer"
              >
                {submitMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>
                  {submitMutation.isPending ? 'Submitting…' : 'Submit Request'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
