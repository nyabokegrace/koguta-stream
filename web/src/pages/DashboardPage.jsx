import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Play,
  Lock,
  BookOpenCheck,
  CalendarClock,
  Clock,
  FileText,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import MpesaCheckoutModal from '../components/MpesaCheckoutModal'
import { ProgressRing, UnitVisualBanner } from '../components/AcademyGraphics'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'
import { formatDuration } from '../lib/format'

function formatShortDate(isoDate) {
  if (!isoDate) return 'Admin'
  try {
    return new Date(isoDate).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return 'Active'
  }
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const searchInputRef = useRef(null)
  const verifiedRefRef = useRef(null)

  const [filter, setFilter] = useState('all') // 'all' | 'enrolled' | 'locked'
  const [search, setSearch] = useState('')
  const [checkoutUnit, setCheckoutUnit] = useState(null)
  const [verifyBanner, setVerifyBanner] = useState(null) // { state: 'verifying' | 'success' | 'error', message, unitId }

  // Verify Paystack redirect callback (?payment=verify&reference=KGT-...)
  useEffect(() => {
    const reference = (
      searchParams.get('reference') ||
      searchParams.get('trxref') ||
      ''
    ).trim()
    if (!reference || verifiedRefRef.current === reference) return
    verifiedRefRef.current = reference

    let cancelled = false
    setVerifyBanner({
      state: 'verifying',
      message: `Confirming Paystack payment (${reference})…`,
      unitId: null,
    })

    ;(async () => {
      try {
        const res = await api.post(
          `/api/payments/verify/${encodeURIComponent(reference)}`
        )
        if (cancelled) return

        const result = res.data || {}
        if (result.status === 'success') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['units'] }),
            queryClient.invalidateQueries({ queryKey: ['unit-lessons'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] }),
          ])
          const msg = result.message || 'Payment verified and unit unlocked!'
          setVerifyBanner({
            state: 'success',
            message: msg,
            unitId: result.unit_id || null,
          })
          toast({
            title: 'Payment confirmed',
            description: msg,
            variant: 'success',
          })
        } else {
          const msg =
            result.message || `Payment status: ${result.status || 'pending'}.`
          setVerifyBanner({ state: 'error', message: msg, unitId: null })
          toast({ title: 'Payment pending', description: msg, variant: 'info' })
        }
      } catch (err) {
        if (cancelled) return
        const msg =
          err.response?.data?.error ||
          err.message ||
          'Could not verify Paystack payment.'
        setVerifyBanner({ state: 'error', message: msg, unitId: null })
        toast({
          title: 'Payment verification failed',
          description: msg,
          variant: 'error',
        })
      } finally {
        if (!cancelled) {
          setSearchParams({}, { replace: true })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [searchParams, setSearchParams, queryClient, toast])

  // Keyboard "/" shortcut to jump to unit search
  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const { data, isLoading, error: unitsError, refetch: refetchUnits } = useQuery({
    queryKey: ['units', user?.id],
    queryFn: async () => {
      const res = await api.get('/api/units')
      return res.data
    },
  })

  const units = data?.units || []
  const continueWatching = data?.continue_watching || null
  const examSeries = data?.exam_series || { label: 'Nov 2026 Bar Exams' }

  const totalEnrolled = useMemo(
    () => units.filter((u) => u.is_enrolled).length,
    [units]
  )
  const totalLocked = units.length - totalEnrolled

  const { completedLessonsTotal, enrolledLessonsTotal, overallPct } = useMemo(() => {
    const enrolled = units.filter((u) => u.is_enrolled)
    const comp = enrolled.reduce((s, u) => s + (u.completed_lessons || 0), 0)
    const tot = enrolled.reduce((s, u) => s + (u.lesson_count || 0), 0)
    return {
      completedLessonsTotal: comp,
      enrolledLessonsTotal: tot,
      overallPct: tot ? Math.round((comp / tot) * 100) : 0,
    }
  }, [units])

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return units.filter((u) => {
      const matches =
        !q ||
        u.code.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        (u.tagline || '').toLowerCase().includes(q) ||
        (u.description || '').toLowerCase().includes(q)
      if (!matches) return false
      if (filter === 'enrolled') return u.is_enrolled
      if (filter === 'locked') return !u.is_enrolled
      return true
    })
  }, [units, search, filter])

  const enrolledUnits = useMemo(
    () => filteredUnits.filter((u) => u.is_enrolled),
    [filteredUnits]
  )
  const lockedUnits = useMemo(
    () => filteredUnits.filter((u) => !u.is_enrolled),
    [filteredUnits]
  )

  const firstName = (user?.full_name || 'Student')
    .replace(/^Adv\.\s*/i, '')
    .split(' ')[0]

  return (
    <AppShell>
      <div className="w-full px-5 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-7">
        {/* Paystack Verification Banner */}
        {verifyBanner && (
          <div
            className={`rounded-2xl border px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              verifyBanner.state === 'success'
                ? 'bg-white border-[#3E2723] text-[#3E2723]'
                : verifyBanner.state === 'error'
                ? 'bg-white border-red-300 text-red-800'
                : 'bg-white border-[#D7CCC8] text-[#3E2723]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {verifyBanner.state === 'verifying' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#3E2723] shrink-0" />
              ) : verifyBanner.state === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#3E2723] shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              )}
              <span className="font-medium">{verifyBanner.message}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {verifyBanner.state === 'success' && verifyBanner.unitId && (
                <Link
                  to={`/units/${verifyBanner.unitId}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2B1B17]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Open Unlocked Unit</span>
                </Link>
              )}
              {verifyBanner.state !== 'verifying' && (
                <button
                  type="button"
                  onClick={() => setVerifyBanner(null)}
                  className="rounded-full p-1 text-[#8D6E63] hover:text-[#3E2723] cursor-pointer"
                  aria-label="Dismiss notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* API Error Banner */}
        {unitsError && (
          <div className="rounded-2xl bg-white border border-red-300 px-4 py-3.5 flex items-center justify-between gap-3 text-xs text-red-800">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span>
                {unitsError.response?.data?.error ||
                  unitsError.message ||
                  'Failed to load ATP units from the server.'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => refetchUnits()}
              className="rounded-full border border-[#D7CCC8] bg-white px-3.5 py-1 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Crisp Header + Compact Summary Strip */}
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#3E2723] tracking-tight">
              Hi, {firstName}
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EFEBE9] px-3.5 py-1.5 text-xs font-medium text-[#5D4037]">
              <CalendarClock className="h-3.5 w-3.5 text-[#8D6E63]" />
              <span>{examSeries.label}</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl bg-white border border-[#EFEBE9] p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#8D6E63]">Enrolled</p>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723] mt-0.5">
                  {totalEnrolled}
                  <span className="font-mono text-xs font-medium text-[#8D6E63] ml-1">
                    /{units.length || 9}
                  </span>
                </p>
              </div>
              <div className="hidden sm:flex h-10 w-10 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] items-center justify-center text-[#3E2723]">
                <BookOpenCheck className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#EFEBE9] p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#8D6E63]">Completed</p>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723] mt-0.5">
                  {completedLessonsTotal}
                  <span className="font-mono text-xs font-medium text-[#8D6E63] ml-1">
                    /{enrolledLessonsTotal}
                  </span>
                </p>
              </div>
              <ProgressRing value={overallPct} size={44} strokeWidth={4} />
            </div>

            <div className="rounded-2xl bg-[#3E2723] text-white p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#D7CCC8]">Next Sitting</p>
                <p className="font-serif text-base sm:text-xl font-bold truncate mt-0.5">
                  {examSeries.label}
                </p>
              </div>
              <div className="hidden sm:flex h-10 w-10 rounded-xl bg-white/10 items-center justify-center text-[#FAF7F5] shrink-0">
                <CalendarClock className="h-5 w-5" />
              </div>
            </div>
          </div>
        </section>

        {/* Visual Continue Watching Card with Editorial Thumbnail */}
        {continueWatching && (
          <section className="rounded-3xl bg-[#231714] text-white overflow-hidden shadow-md border border-[#3E2723]/60 grid md:grid-cols-12">
            {/* Visual Video Preview Thumbnail */}
            <Link
              to={`/units/${continueWatching.unit_id}?lesson=${continueWatching.lesson_id}`}
              className="group relative md:col-span-5 min-h-44 overflow-hidden bg-[#140D0B]"
            >
              <img
                src="/images/lecture-poster.jpg"
                alt={continueWatching.lesson_title}
                className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#231714]/80 via-[#231714]/20 to-transparent flex items-center justify-center">
                <div className="h-14 w-14 rounded-full bg-white/95 text-[#3E2723] flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                  <Play className="h-6 w-6 fill-current ml-0.5" />
                </div>
              </div>
              <span className="absolute top-3.5 left-3.5 rounded-full bg-[#231714]/80 backdrop-blur px-2.5 py-1 font-mono text-[10px] font-semibold text-[#FAF7F5]">
                {continueWatching.unit_code}
              </span>
              {continueWatching.duration_seconds > 0 && (
                <span className="absolute bottom-3 right-3 rounded-md bg-[#231714]/80 backdrop-blur px-2 py-0.5 font-mono text-[10px] text-[#D7CCC8]">
                  {formatDuration(continueWatching.duration_seconds)}
                </span>
              )}
            </Link>

            {/* Right Info */}
            <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-espresso-pattern">
              <div className="space-y-2.5">
                <span className="font-mono text-[11px] uppercase tracking-widest text-[#C59B6D]">
                  Continue Watching &bull; {continueWatching.unit_title}
                </span>
                <h2 className="font-serif text-2xl sm:text-[1.65rem] font-semibold leading-snug text-white">
                  {continueWatching.lesson_title}
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {continueWatching.unit_lesson_count > 0 && (() => {
                  const cwPct = Math.round(
                    (continueWatching.unit_completed_lessons /
                      continueWatching.unit_lesson_count) *
                      100
                  )
                  return (
                    <div className="flex items-center gap-3.5 flex-1 max-w-xs">
                      <ProgressRing
                        value={cwPct}
                        size={42}
                        strokeWidth={3.5}
                        dark
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#D7CCC8]">
                            {continueWatching.unit_completed_lessons} of{' '}
                            {continueWatching.unit_lesson_count} lectures
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#C59B6D]">
                            {cwPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#C59B6D] transition-all duration-500"
                            style={{ width: `${cwPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })()}

                <Link
                  to={`/units/${continueWatching.unit_id}?lesson=${continueWatching.lesson_id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs sm:text-sm font-bold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Resume Lecture</span>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Filter Pills & Instant Search */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-[#EFEBE9] bg-white p-1 self-start">
            {[
              { id: 'all', label: 'All', count: units.length },
              { id: 'enrolled', label: 'Enrolled', count: totalEnrolled },
              { id: 'locked', label: 'Locked', count: totalLocked },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#3E2723] text-white'
                    : 'text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] ${
                    filter === tab.id ? 'text-[#D7CCC8]' : 'text-[#8D6E63]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search units…  (/)"
              className="w-full rounded-full border border-[#EFEBE9] bg-white pl-10 pr-8 py-2 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8D6E63] hover:text-[#3E2723] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* Units Grids */}
        {isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-60 rounded-2xl bg-white border border-[#EFEBE9] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Enrolled Units */}
            {(filter === 'all' || filter === 'enrolled') && enrolledUnits.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                  Enrolled Units
                </h2>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {enrolledUnits.map((unit) => {
                    const pct = unit.lesson_count
                      ? Math.round((unit.completed_lessons / unit.lesson_count) * 100)
                      : 0
                    return (
                      <article
                        key={unit.id}
                        className="group rounded-2xl bg-white border border-[#D7CCC8] overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
                      >
                        <UnitVisualBanner
                          code={unit.code}
                          enrolled
                          rightBadge={
                            <span className="rounded-full bg-white/15 backdrop-blur px-2.5 py-0.5 text-[10px] font-medium text-[#FAF7F5]">
                              {unit.expires_at
                                ? `Until ${formatShortDate(unit.expires_at)}`
                                : 'Full Access'}
                            </span>
                          }
                        />

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                              {unit.title}
                            </h3>
                            <p className="text-xs text-[#6D4C41] line-clamp-2 leading-relaxed">
                              {unit.description || unit.tagline}
                            </p>
                          </div>

                          <div className="space-y-3">
                            {/* Live Completion Progress Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium text-[#5D4037]">
                                  {unit.completed_lessons}/{unit.lesson_count} lectures completed
                                </span>
                                <span className="font-mono font-bold text-[#3E2723]">
                                  {pct}%
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#3E2723] transition-all duration-500 ease-out"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              {unit.total_duration_seconds > 0 && (
                                <div className="flex items-center justify-end text-[11px] text-[#8D6E63]">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {formatDuration(unit.total_duration_seconds)} total
                                  </span>
                                </div>
                              )}
                            </div>

                            <Link
                              to={`/units/${unit.id}`}
                              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>{pct > 0 ? 'Continue Class' : 'Start Class'}</span>
                            </Link>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Locked Units */}
            {(filter === 'all' || filter === 'locked') && lockedUnits.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                  Available Units
                </h2>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {lockedUnits.map((unit) => (
                    <article
                      key={unit.id}
                      className="group rounded-2xl bg-white border border-[#EFEBE9] hover:border-[#D7CCC8] overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                    >
                      <UnitVisualBanner
                        code={unit.code}
                        rightBadge={
                          <span className="rounded-full bg-white border border-[#EFEBE9] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#3E2723]">
                            KES {Number(unit.price_kes).toLocaleString()}
                          </span>
                        }
                      />

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                            {unit.title}
                          </h3>
                          <p className="text-xs text-[#6D4C41] line-clamp-2 leading-relaxed">
                            {unit.description || unit.tagline}
                          </p>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-[11px] text-[#8D6E63]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {unit.lesson_count}{' '}
                              {unit.lesson_count === 1 ? 'class' : 'classes'}
                              {unit.total_duration_seconds > 0
                                ? ` • ${formatDuration(unit.total_duration_seconds)}`
                                : ''}
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#5D4037]">
                              <FileText className="h-3 w-3" />
                              PDFs
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setCheckoutUnit(unit)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#3E2723] bg-white px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#3E2723] hover:text-white transition-colors cursor-pointer"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>Unlock via M-PESA</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Empty State */}
            {enrolledUnits.length === 0 && lockedUnits.length === 0 && (
              <div className="rounded-2xl bg-white border border-[#EFEBE9] p-6 flex items-center justify-between gap-4">
                <p className="font-serif text-base font-bold text-[#3E2723]">
                  No units match your filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setFilter('all')
                  }}
                  className="inline-flex items-center rounded-full bg-[#3E2723] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Reset Filter
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {checkoutUnit && (
        <MpesaCheckoutModal
          unit={checkoutUnit}
          onClose={() => setCheckoutUnit(null)}
        />
      )}
    </AppShell>
  )
}
