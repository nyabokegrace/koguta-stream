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
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  PlayCircle,
  HeartHandshake,
  Inbox,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import MpesaCheckoutModal from '../components/MpesaCheckoutModal'
import RequestFreeAccessModal from '../components/RequestFreeAccessModal'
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

function UnitWeeksList({ unit, onUnlockLesson }) {
  const lessons = unit.lessons || []

  const weeks = useMemo(() => {
    const map = new Map()
    for (const lesson of lessons) {
      const wk = Number(lesson.week_number) || 1
      if (!map.has(wk)) map.set(wk, [])
      map.get(wk).push(lesson)
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
  }, [lessons])

  // Expand Week 1 by default (and Week 2 if <= 2 weeks total); every week header is collapsible
  const [openWeeks, setOpenWeeks] = useState(() => {
    const initial = {}
    weeks.forEach(([wk], idx) => {
      if (idx === 0) initial[wk] = true
    })
    return initial
  })

  if (weeks.length === 0) {
    return (
      <p className="text-[11px] text-[#8D6E63] italic">
        No recordings published yet.
      </p>
    )
  }

  const toggleWeek = (wk) => {
    setOpenWeeks((prev) => ({ ...prev, [wk]: !prev[wk] }))
  }

  return (
    <div className="space-y-2">
      {weeks.map(([wk, weekLessons]) => {
        const isOpen = Boolean(openWeeks[wk])
        const unlockedInWeek = weekLessons.filter(
          (l) => l.is_unlocked || unit.is_enrolled
        ).length

        return (
          <div
            key={wk}
            className="rounded-xl border border-[#EFEBE9] bg-[#FAF7F5]/60 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleWeek(wk)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#EFEBE9]/60 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[#3E2723] shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[#8D6E63] shrink-0" />
                )}
                <CalendarDays className="h-3 w-3 text-[#C59B6D] shrink-0" />
                <span className="font-serif text-xs font-bold text-[#3E2723]">
                  Week {wk}
                </span>
              </span>
              <span className="font-mono text-[10px] text-[#8D6E63] shrink-0">
                {unlockedInWeek}/{weekLessons.length}
              </span>
            </button>

            {isOpen && (
              <div className="divide-y divide-[#EFEBE9] bg-white">
                {weekLessons.map((lesson) => {
                  const unlocked = Boolean(lesson.is_unlocked || unit.is_enrolled)
                  const priceKes = Number(lesson.price_kes ?? 100)

                  if (unlocked) {
                    return (
                      <Link
                        key={lesson.id}
                        to={`/units/${unit.id}?lesson=${lesson.id}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#FAF7F5] transition-colors"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {lesson.completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#3E2723] shrink-0 mt-0.5" />
                          ) : (
                            <PlayCircle className="h-3.5 w-3.5 text-[#C59B6D] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <span className="block text-xs font-medium text-[#3E2723] truncate">
                              {lesson.title}
                            </span>
                            {lesson.topic && (
                              <span className="block text-[10px] text-[#8D6E63] truncate">
                                {lesson.topic}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-[#8D6E63] shrink-0">
                          {formatDuration(lesson.duration_seconds)}
                        </span>
                      </Link>
                    )
                  }

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => onUnlockLesson(unit, lesson)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#FAF7F5] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <Lock className="h-3.5 w-3.5 text-[#8D6E63] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-xs font-medium text-[#5D4037] truncate">
                            {lesson.title}
                          </span>
                          {lesson.topic && (
                            <span className="block text-[10px] text-[#8D6E63] truncate">
                              {lesson.topic}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white shrink-0">
                        <Lock className="h-2.5 w-2.5" />
                        <span>KES {priceKes.toLocaleString()}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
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
  const [checkoutTarget, setCheckoutTarget] = useState(null) // { unit, lesson?: lesson }
  const [freeAccessTarget, setFreeAccessTarget] = useState(null) // { unit?: unit, lesson?: lesson } | null
  const [verifyBanner, setVerifyBanner] = useState(null) // { state: 'verifying' | 'success' | 'error', message, unitId, lessonId }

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
      lessonId: null,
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
            queryClient.invalidateQueries({ queryKey: ['lesson-play'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] }),
          ])
          const msg = result.message || 'Payment verified and unlocked!'
          setVerifyBanner({
            state: 'success',
            message: msg,
            unitId: result.unit_id || null,
            lessonId: result.lesson_id || null,
          })
          toast({
            title: 'Payment confirmed',
            description: msg,
            variant: 'success',
          })
        } else {
          const msg =
            result.message || `Payment status: ${result.status || 'pending'}.`
          setVerifyBanner({
            state: 'error',
            message: msg,
            unitId: null,
            lessonId: null,
          })
          toast({ title: 'Payment pending', description: msg, variant: 'info' })
        }
      } catch (err) {
        if (cancelled) return
        const msg =
          err.response?.data?.error ||
          err.message ||
          'Could not verify Paystack payment.'
        setVerifyBanner({
          state: 'error',
          message: msg,
          unitId: null,
          lessonId: null,
        })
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

  const { data: myAccessRequests = [] } = useQuery({
    queryKey: ['my-access-requests', user?.id],
    queryFn: async () => {
      const res = await api.get('/api/access-requests/mine')
      return res.data.requests || []
    },
  })

  const units = data?.units || []
  const continueWatching = data?.continue_watching || null
  const examSeries = data?.exam_series || { label: 'Nov 2026 Bar Exams' }

  const hasUnitAccess = (u) => Boolean(u.is_enrolled || (u.unlocked_lessons || 0) > 0)

  const totalUnlockedUnits = useMemo(
    () => units.filter(hasUnitAccess).length,
    [units]
  )
  const totalLocked = units.length - totalUnlockedUnits

  const { completedLessonsTotal, unlockedLessonsTotal, overallPct } = useMemo(() => {
    const comp = units.reduce((s, u) => s + (u.completed_lessons || 0), 0)
    const tot = units.reduce(
      (s, u) => s + (u.is_enrolled ? u.lesson_count || 0 : u.unlocked_lessons || 0),
      0
    )
    return {
      completedLessonsTotal: comp,
      unlockedLessonsTotal: tot,
      overallPct: tot ? Math.round((comp / tot) * 100) : 0,
    }
  }, [units])

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return units.filter((u) => {
      const matchesLesson = (u.lessons || []).some(
        (l) =>
          (l.title || '').toLowerCase().includes(q) ||
          (l.topic || '').toLowerCase().includes(q)
      )
      const matches =
        !q ||
        u.code.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        (u.tagline || '').toLowerCase().includes(q) ||
        (u.description || '').toLowerCase().includes(q) ||
        matchesLesson
      if (!matches) return false
      if (filter === 'enrolled') return hasUnitAccess(u)
      if (filter === 'locked') return !hasUnitAccess(u)
      return true
    })
  }, [units, search, filter])

  const unlockedUnits = useMemo(
    () => filteredUnits.filter(hasUnitAccess),
    [filteredUnits]
  )
  const lockedUnits = useMemo(
    () => filteredUnits.filter((u) => !hasUnitAccess(u)),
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
                  to={
                    verifyBanner.lessonId
                      ? `/units/${verifyBanner.unitId}?lesson=${verifyBanner.lessonId}`
                      : `/units/${verifyBanner.unitId}`
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2B1B17]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>
                    {verifyBanner.lessonId
                      ? 'Watch Unlocked Recording'
                      : 'Open Unlocked Unit'}
                  </span>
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#3E2723] tracking-tight">
              Hi, {firstName}
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFreeAccessTarget({})}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#D7CCC8] px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
              >
                <HeartHandshake className="h-3.5 w-3.5 text-[#C59B6D]" />
                <span>Request Free Access</span>
              </button>
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EFEBE9] px-3.5 py-1.5 text-xs font-medium text-[#5D4037]">
                <CalendarClock className="h-3.5 w-3.5 text-[#8D6E63]" />
                <span>{examSeries.label}</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl bg-white border border-[#EFEBE9] p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#8D6E63]">Active Units</p>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723] mt-0.5">
                  {totalUnlockedUnits}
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
                    /{unlockedLessonsTotal}
                  </span>
                </p>
              </div>
              <ProgressRing value={overallPct} size={44} strokeWidth={4} />
            </div>

            <div className="rounded-2xl bg-[#3E2723] text-white p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#D7CCC8]">Per Recording</p>
                <p className="font-serif text-base sm:text-xl font-bold truncate mt-0.5">
                  KES 100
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
              { id: 'enrolled', label: 'Unlocked', count: totalUnlockedUnits },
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
              placeholder="Search units or recordings…  (/)"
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
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-64 rounded-2xl bg-white border border-[#EFEBE9] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Enrolled / Partially Unlocked Units */}
            {(filter === 'all' || filter === 'enrolled') && unlockedUnits.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                  My Active Units
                </h2>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {unlockedUnits.map((unit) => {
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
                              {unit.is_enrolled
                                ? unit.source === 'live_class' && unit.includes_recordings
                                  ? 'Live Class + Recordings'
                                  : unit.source === 'free_access'
                                  ? 'Free Access'
                                  : unit.expires_at
                                  ? `Until ${formatShortDate(unit.expires_at)}`
                                  : 'Full Access'
                                : `${unit.unlocked_lessons}/${unit.lesson_count} unlocked`}
                            </span>
                          }
                        />

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                                {unit.title}
                              </h3>
                              <p className="text-xs text-[#6D4C41] line-clamp-2 leading-relaxed">
                                {unit.description || unit.tagline}
                              </p>
                            </div>

                            {/* Collapsible Week 1, Week 2... Recordings */}
                            <UnitWeeksList
                              unit={unit}
                              onUnlockLesson={(u, l) =>
                                setCheckoutTarget({ unit: u, lesson: l })
                              }
                            />
                          </div>

                          <div className="space-y-3 pt-1">
                            {/* Live Completion Progress Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium text-[#5D4037]">
                                  {unit.completed_lessons}/{unit.lesson_count} completed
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
                            </div>

                            <Link
                              to={`/units/${unit.id}`}
                              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>{pct > 0 ? 'Continue Class' : 'Open Unit'}</span>
                            </Link>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Available Units (Browse by Week & Unlock KES 100 Recordings) */}
            {(filter === 'all' || filter === 'locked') && lockedUnits.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                    Available Units
                  </h2>
                  <p className="text-xs text-[#8D6E63]">
                    Unlock any class recording for <strong className="text-[#3E2723]">KES 100</strong> via M-PESA.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {lockedUnits.map((unit) => (
                    <article
                      key={unit.id}
                      className="group rounded-2xl bg-white border border-[#EFEBE9] hover:border-[#D7CCC8] overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                    >
                      <UnitVisualBanner
                        code={unit.code}
                      />

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <h3 className="font-serif text-lg font-bold text-[#3E2723] leading-snug">
                              {unit.title}
                            </h3>
                            <p className="text-xs text-[#6D4C41] line-clamp-2 leading-relaxed">
                              {unit.description || unit.tagline}
                            </p>
                          </div>

                          {/* Collapsible Week 1, Week 2... Recordings with KES 100 lock badges */}
                          <UnitWeeksList
                            unit={unit}
                            onUnlockLesson={(u, l) =>
                              setCheckoutTarget({ unit: u, lesson: l })
                            }
                          />
                        </div>

                        <div className="space-y-3 pt-1">
                          <div className="flex items-center justify-between text-[11px] text-[#8D6E63]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {unit.lesson_count}{' '}
                              {unit.lesson_count === 1 ? 'recording' : 'recordings'}
                              {unit.total_duration_seconds > 0
                                ? ` • ${formatDuration(unit.total_duration_seconds)}`
                                : ''}
                            </span>
                          </div>

                          <Link
                            to={`/units/${unit.id}`}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                          >
                            <span>Browse Recordings</span>
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Empty State */}
            {unlockedUnits.length === 0 && lockedUnits.length === 0 && (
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

            {/* My Free Access Requests Status List */}
            <section className="rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
              <div className="px-5 py-4 border-b border-[#EFEBE9] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] flex items-center justify-center text-[#3E2723]">
                    <Inbox className="h-4 w-4 text-[#C59B6D]" />
                  </div>
                  <div>
                    <h2 className="font-serif text-base font-bold text-[#3E2723]">
                      My Free Access Requests
                    </h2>
                    <p className="text-[11px] text-[#8D6E63]">
                      Track pending, approved, or rejected fee-waiver requests.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFreeAccessTarget({})}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#3E2723] bg-white px-4 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#3E2723] hover:text-white transition-colors cursor-pointer"
                >
                  <HeartHandshake className="h-3.5 w-3.5" />
                  <span>New Request</span>
                </button>
              </div>

              {myAccessRequests.length === 0 ? (
                <div className="px-5 py-5 text-xs text-[#8D6E63]">
                  You haven&apos;t submitted any free-access requests yet.
                </div>
              ) : (
                <div className="divide-y divide-[#EFEBE9]">
                  {myAccessRequests.map((req) => (
                    <div
                      key={req.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {req.unit_code && (
                            <span className="rounded-md bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                              {req.unit_code}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-[#3E2723] truncate">
                            {req.lesson_title
                              ? `Week ${req.week_number || 1} — ${req.lesson_title}`
                              : req.unit_title || 'ATP Unit'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6D4C41] line-clamp-2">{req.reason}</p>
                        <p className="text-[10px] text-[#8D6E63]">
                          Submitted {formatShortDate(req.created_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            req.status === 'approved'
                              ? 'bg-[#3E2723] text-white'
                              : req.status === 'rejected'
                              ? 'bg-red-50 border border-red-200 text-red-700'
                              : 'bg-[#FAF7F5] border border-[#C59B6D] text-[#3E2723]'
                          }`}
                        >
                          {req.status}
                        </span>
                        {req.status === 'approved' && req.unit_id && (
                          <Link
                            to={
                              req.lesson_id
                                ? `/units/${req.unit_id}?lesson=${req.lesson_id}`
                                : `/units/${req.unit_id}`
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#3E2723] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2B1B17]"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                            <span>Watch</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {checkoutTarget && (
        <MpesaCheckoutModal
          unit={checkoutTarget.unit}
          lesson={checkoutTarget.lesson || null}
          onClose={() => setCheckoutTarget(null)}
          onRequestFreeAccess={(u, l) => {
            setCheckoutTarget(null)
            setFreeAccessTarget({ unit: u, lesson: l })
          }}
        />
      )}

      {freeAccessTarget && (
        <RequestFreeAccessModal
          units={units}
          initialUnit={freeAccessTarget.unit || null}
          initialLesson={freeAccessTarget.lesson || null}
          onClose={() => setFreeAccessTarget(null)}
        />
      )}
    </AppShell>
  )
}
