import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  PlayCircle,
  Lock,
  Loader2,
  BookMarked,
  Video,
  ShieldCheck,
  AlertCircle,
  CalendarDays,
  HeartHandshake,
} from 'lucide-react'
import { ProgressRing } from '../components/AcademyGraphics'
import NotesPreviewModal from '../components/NotesPreviewModal'
import MpesaCheckoutModal from '../components/MpesaCheckoutModal'
import RequestFreeAccessModal from '../components/RequestFreeAccessModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'
import { getYouTubeEmbedUrl } from '../lib/youtube'
import { formatDuration } from '../lib/format'

const WATERMARK_CORNERS = [
  'top-5 left-5',
  'top-5 right-5',
  'bottom-14 right-5',
  'bottom-14 left-5',
]

export default function CoursePlayerPage() {
  const { unitId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isAdmin } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activeLessonId, setActiveLessonId] = useState(searchParams.get('lesson') || '')
  const [watermarkCornerIdx, setWatermarkCornerIdx] = useState(0)
  const [videoError, setVideoError] = useState(false)
  const [infoTab, setInfoTab] = useState('overview') // 'overview' | 'authorities'
  const [notesModalOpen, setNotesModalOpen] = useState(false)
  const [checkoutTarget, setCheckoutTarget] = useState(null) // { unit, lesson?: lesson }
  const [freeAccessTarget, setFreeAccessTarget] = useState(null) // { unit, lesson?: lesson }
  const [collapsedWeeks, setCollapsedWeeks] = useState({})

  // Shift watermark across corners periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setWatermarkCornerIdx((prev) => (prev + 1) % WATERMARK_CORNERS.length)
    }, 6500)
    return () => clearInterval(interval)
  }, [])

  const {
    data: unitData,
    isLoading: unitLoading,
    error: unitError,
  } = useQuery({
    queryKey: ['unit-lessons', unitId, user?.id],
    queryFn: async () => {
      const res = await api.get(`/api/units/${unitId}/lessons`)
      return res.data
    },
    retry: false,
  })

  const unit = unitData?.unit
  const lessons = unitData?.lessons || []

  const lessonsByWeek = useMemo(() => {
    const groups = new Map()
    lessons.forEach((lesson, idx) => {
      const wk = Number(lesson.week_number) || 1
      if (!groups.has(wk)) groups.set(wk, [])
      groups.get(wk).push({ ...lesson, _order: idx + 1 })
    })
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0])
  }, [lessons])

  useEffect(() => {
    if (!lessons.length) return
    const paramLesson = searchParams.get('lesson')
    if (paramLesson && lessons.some((l) => l.id === paramLesson)) {
      setActiveLessonId(paramLesson)
      return
    }
    if (!activeLessonId || !lessons.some((l) => l.id === activeLessonId)) {
      const nextUnlockedUnfinished = lessons.find(
        (l) => (l.is_unlocked || isAdmin) && !l.completed
      )
      const firstUnlocked = lessons.find((l) => l.is_unlocked || isAdmin)
      const fallback = nextUnlockedUnfinished || firstUnlocked || lessons[0]
      setActiveLessonId(fallback.id)
    }
  }, [lessons, activeLessonId, searchParams, isAdmin])

  useEffect(() => {
    setVideoError(false)
  }, [activeLessonId])

  const activeIndex = useMemo(
    () => lessons.findIndex((l) => l.id === activeLessonId),
    [lessons, activeLessonId]
  )
  const activeLesson = activeIndex >= 0 ? lessons[activeIndex] : null
  const activeLessonUnlocked = Boolean(
    activeLesson && (activeLesson.is_unlocked || unit?.is_enrolled || isAdmin)
  )
  const prevLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null
  const nextLesson =
    activeIndex >= 0 && activeIndex < lessons.length - 1
      ? lessons[activeIndex + 1]
      : null

  const {
    data: playData,
    isLoading: playLoading,
    error: playError,
    refetch: refetchPlay,
  } = useQuery({
    queryKey: ['lesson-play', activeLessonId, user?.id],
    queryFn: async () => {
      const res = await api.get(`/api/lessons/${activeLessonId}/play`)
      return res.data
    },
    enabled: Boolean(activeLessonId && unit),
    retry: false,
  })

  const isPlayEnrollmentLocked =
    playError?.response?.status === 403 &&
    playError?.response?.data?.code === 'ENROLLMENT_REQUIRED'
  const showLockedPrompt = Boolean(
    activeLesson && (isPlayEnrollmentLocked || (!activeLessonUnlocked && !playData))
  )

  useEffect(() => {
    if (playData?.lesson?.id) {
      queryClient.invalidateQueries({ queryKey: ['units'] })
    }
  }, [playData?.lesson?.id, queryClient])

  const progressMutation = useMutation({
    mutationFn: async ({ lessonId, completed }) => {
      const res = await api.post(`/api/lessons/${lessonId}/progress`, { completed })
      return res.data
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      toast({
        title: variables.completed ? 'Lecture marked as completed' : 'Marked as incomplete',
        description: unit ? `${unit.code} progress updated live.` : undefined,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not update progress',
        description: err.response?.data?.error || err.message,
        variant: 'error',
      })
    },
  })

  const selectLesson = (lesson) => {
    const id = typeof lesson === 'string' ? lesson : lesson.id
    setActiveLessonId(id)
    setSearchParams({ lesson: id }, { replace: true })
  }

  const toggleWeek = (wk) => {
    setCollapsedWeeks((prev) => ({ ...prev, [wk]: !prev[wk] }))
  }

  const completedCount = lessons.filter((l) => l.completed).length
  const unlockedCount = lessons.filter(
    (l) => l.is_unlocked || unit?.is_enrolled || isAdmin
  ).length
  const progressPct = lessons.length
    ? Math.round((completedCount / lessons.length) * 100)
    : 0

  if (unitLoading) {
    return (
      <div className="min-h-screen bg-[#FAF7F5] flex items-center justify-center">
        <Loader2 className="h-7 w-7 text-[#3E2723] animate-spin" />
      </div>
    )
  }

  if (unitError) {
    return (
      <div className="min-h-screen bg-[#FAF7F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-[#EFEBE9] shadow-sm p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FAF7F5] border border-[#EFEBE9] text-red-700 flex items-center justify-center">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="font-serif text-xl font-bold text-[#3E2723]">
            Unable to load unit
          </h1>
          <p className="text-xs sm:text-sm text-[#6D4C41]">
            {unitError.response?.data?.error || unitError.message || 'Please try again.'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    )
  }

  // Strictly gate playback URLs through GET /api/lessons/:lessonId/play (`playData`)
  const watermarkName = playData?.watermark?.full_name || user?.full_name || 'Student'
  const watermarkEmail = playData?.watermark?.email || user?.email || ''
  const playedLesson = playData?.lesson || null
  const videoProvider =
    playData?.video_provider ||
    playedLesson?.video_provider ||
    playedLesson?.videoProvider ||
    'youtube'
  const isYouTubeLesson = videoProvider === 'youtube'
  const youtubeEmbedUrl =
    playData && isYouTubeLesson
      ? getYouTubeEmbedUrl(
          playData.embed_url ||
            playedLesson?.embed_url ||
            playedLesson?.video_url ||
            playData.video_url
        )
      : null
  const videoSrc = playData && !isYouTubeLesson ? playData.video_url || playedLesson?.video_url : null

  return (
    <div className="min-h-screen bg-[#FAF7F5] text-[#2B1B17] flex flex-col">
      {/* Player Header */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-[#EFEBE9] px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:text-[#3E2723] transition-colors shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>

          <div className="min-w-0 flex items-center gap-2">
            <span className="rounded-md bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white shrink-0">
              {unit?.code}
            </span>
            <h1 className="font-serif text-sm sm:text-base font-bold text-[#3E2723] truncate">
              {unit?.title}
            </h1>
            {isAdmin && (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-[#FAF7F5] border border-[#D7CCC8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5D4037] shrink-0">
                <ShieldCheck className="h-3 w-3 text-[#C59B6D]" />
                <span>Admin Preview</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#8D6E63] mr-1">
            <span className="font-mono font-semibold text-[#3E2723]">
              {unlockedCount}/{lessons.length}
            </span>
            <span>unlocked</span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EFEBE9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer"
          >
            {sidebarOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Hide Syllabus</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Show Syllabus</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Theater + Syllabus */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left Theater Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Deep Espresso Theater (#231714) */}
          <div className="bg-[#231714] px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
            <div className="w-full space-y-2.5">
              {/* Subtle Playback Source Strip */}
              {activeLesson && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#D7CCC8]">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    {activeLessonUnlocked ? (
                      <Video className="h-3 w-3 text-[#C59B6D]" />
                    ) : (
                      <Lock className="h-3 w-3 text-[#C59B6D]" />
                    )}
                    <span className="text-[#FAF7F5]">
                      Week {activeLesson.week_number || 1} &bull;{' '}
                      {!activeLessonUnlocked
                        ? `Locked Recording (KES ${Number(activeLesson.price_kes ?? 100).toLocaleString()})`
                        : youtubeEmbedUrl
                        ? 'YouTube Unlisted Stream'
                        : 'Protected Lecture Stream'}
                    </span>
                  </span>
                  <span className="hidden sm:inline font-mono text-[10px] text-[#A1887F]">
                    DRM Watermark Active
                  </span>
                </div>
              )}

              <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#140D0B] shadow-2xl ring-1 ring-white/10">
                {!activeLesson ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#D7CCC8] p-6">
                    <PlayCircle className="h-10 w-10 mb-2 opacity-60" />
                    <p className="font-serif text-base font-semibold text-white">
                      No recordings published in this unit yet
                    </p>
                  </div>
                ) : playLoading ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-white" />
                  </div>
                ) : showLockedPrompt ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#231714] text-white space-y-4">
                    <img
                      src="/images/lecture-poster.jpg"
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-20"
                    />
                    <div className="relative z-10 max-w-md space-y-3">
                      <div className="mx-auto h-12 w-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#C59B6D]">
                        <Lock className="h-5 w-5" />
                      </div>
                      <div>
                        <span className="font-mono text-[11px] uppercase tracking-wider text-[#C59B6D]">
                          {unit?.code} &bull; Week {activeLesson.week_number || 1}
                        </span>
                        <h3 className="font-serif text-lg sm:text-xl font-bold text-white mt-0.5">
                          {activeLesson.title}
                        </h3>
                        {activeLesson.topic && (
                          <p className="text-xs text-[#D7CCC8] mt-0.5">{activeLesson.topic}</p>
                        )}
                      </div>
                      <p className="text-xs text-[#D7CCC8] leading-relaxed">
                        Unlock this recording for{' '}
                        <strong className="text-white">
                          KES{' '}
                          {Number(
                            playError?.response?.data?.price_kes ??
                              activeLesson.price_kes ??
                              100
                          ).toLocaleString()}
                        </strong>{' '}
                        via M-PESA, submit an M-PESA code, or request free access.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCheckoutTarget({ unit, lesson: activeLesson })
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#231714] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            Unlock Recording — KES{' '}
                            {Number(
                              playError?.response?.data?.price_kes ??
                                activeLesson.price_kes ??
                                100
                            ).toLocaleString()}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFreeAccessTarget({ unit, lesson: activeLesson })
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B6D]/50 bg-[#231714]/70 px-4 py-2 text-xs font-semibold text-[#FAF7F5] hover:bg-white/15 transition-colors cursor-pointer"
                        >
                          <HeartHandshake className="h-3.5 w-3.5 text-[#C59B6D]" />
                          <span>Request Free Access</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : playError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#231714] text-white space-y-3">
                    {playError.response?.status === 403 ? (
                      <Lock className="h-9 w-9 text-[#C59B6D]" />
                    ) : (
                      <AlertCircle className="h-9 w-9 text-[#C59B6D]" />
                    )}
                    <p className="font-serif text-base font-bold">
                      {playError.response?.status === 403
                        ? 'Unlock this recording to watch'
                        : 'Playback unavailable'}
                    </p>
                    <p className="text-xs text-[#D7CCC8] max-w-md">
                      {playError.response?.data?.error ||
                        playError.message ||
                        'Could not verify playback access.'}
                    </p>
                    {playError.response?.status === 403 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCheckoutTarget({ unit, lesson: activeLesson })
                        }
                        className="rounded-full bg-white px-5 py-2 text-xs font-bold text-[#231714] hover:bg-[#FAF7F5] cursor-pointer"
                      >
                        Unlock for KES {Number(activeLesson.price_kes ?? 100).toLocaleString()}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => refetchPlay()}
                        className="rounded-full bg-white/15 hover:bg-white/25 px-4 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Retry Playback
                      </button>
                    )}
                  </div>
                ) : youtubeEmbedUrl ? (
                  <iframe
                    key={youtubeEmbedUrl}
                    src={youtubeEmbedUrl}
                    title={activeLesson.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : !videoSrc || videoError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#231714] text-white">
                    <img
                      src="/images/lecture-poster.jpg"
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-30"
                    />
                    <div className="relative z-10 space-y-2">
                      <PlayCircle className="h-11 w-11 mx-auto text-[#FAF7F5]" />
                      <p className="font-serif text-lg font-bold">{activeLesson.title}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoError(false)
                          refetchPlay()
                        }}
                        className="rounded-full bg-white/15 hover:bg-white/25 px-4 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Retry Video
                      </button>
                    </div>
                  </div>
                ) : (
                  <video
                    key={videoSrc}
                    src={videoSrc}
                    poster="/images/lecture-poster.jpg"
                    controls
                    playsInline
                    preload="metadata"
                    controlsList="nodownload"
                    onError={() => setVideoError(true)}
                    className="w-full h-full object-contain bg-black"
                  />
                )}

                {/* Subtle Moving Student Watermark (Full Name • Email) */}
                {activeLesson && playData && !showLockedPrompt && (
                  <div
                    className={`pointer-events-none select-none absolute z-20 transition-all duration-1000 ease-in-out ${WATERMARK_CORNERS[watermarkCornerIdx]}`}
                    aria-hidden="true"
                  >
                    <div className="rounded-lg bg-[#231714]/55 backdrop-blur-xs border border-white/10 px-3 py-1.5 text-white/65">
                      <p className="font-mono text-[10px] sm:text-[11px] font-medium tracking-tight leading-none whitespace-nowrap">
                        {watermarkName} &bull; {watermarkEmail}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Crisp Below-Player Controls & Tabbed Details */}
          {activeLesson && (
            <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
              {/* Title + Action Pills */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#8D6E63]">
                    <span className="rounded-md bg-[#FAF7F5] border border-[#D7CCC8] px-2 py-0.5 text-[10px] font-semibold text-[#3E2723]">
                      Week {activeLesson.week_number || 1}
                    </span>
                    <span>
                      Lecture {String(activeIndex + 1).padStart(2, '0')} of{' '}
                      {String(lessons.length).padStart(2, '0')}
                    </span>
                    <span>&bull;</span>
                    <span>{formatDuration(activeLesson.duration_seconds)}</span>
                    {!activeLessonUnlocked && (
                      <>
                        <span>&bull;</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#3E2723] px-2 py-0.5 text-[10px] font-semibold text-white">
                          <Lock className="h-2.5 w-2.5" />
                          KES {Number(activeLesson.price_kes ?? 100).toLocaleString()}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#3E2723] leading-snug">
                    {activeLesson.title}
                  </h2>
                  {activeLesson.topic && (
                    <p className="text-xs font-medium text-[#5D4037]">
                      Topic: {activeLesson.topic}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeLessonUnlocked ? (
                    <button
                      type="button"
                      disabled={progressMutation.isPending}
                      onClick={() =>
                        progressMutation.mutate({
                          lessonId: activeLesson.id,
                          completed: !activeLesson.completed,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        activeLesson.completed
                          ? 'bg-[#3E2723] text-white'
                          : 'border border-[#3E2723] bg-white text-[#3E2723] hover:bg-[#FAF7F5]'
                      }`}
                    >
                      {activeLesson.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Circle className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {activeLesson.completed ? 'Completed' : 'Mark as Completed'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCheckoutTarget({ unit, lesson: activeLesson })}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors cursor-pointer"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        Unlock via M-PESA (KES{' '}
                        {Number(activeLesson.price_kes ?? 100).toLocaleString()})
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Tabbed Card (Overview | Authorities) */}
              <div className="rounded-2xl bg-white border border-[#EFEBE9] overflow-hidden">
                <div className="px-5 pt-3 border-b border-[#EFEBE9] flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => setInfoTab('overview')}
                    className={`inline-flex items-center gap-1.5 pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                      infoTab === 'overview'
                        ? 'border-[#3E2723] text-[#3E2723]'
                        : 'border-transparent text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Overview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInfoTab('authorities')}
                    className={`inline-flex items-center gap-1.5 pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                      infoTab === 'authorities'
                        ? 'border-[#3E2723] text-[#3E2723]'
                        : 'border-transparent text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                  >
                    <BookMarked className="h-3.5 w-3.5" />
                    <span>Authorities</span>
                  </button>
                </div>

                <div className="p-5 text-sm text-[#5D4037] leading-relaxed">
                  {infoTab === 'overview'
                    ? activeLesson.description ||
                      'Structured Kenya School of Law Bar Examination class recording.'
                    : activeLesson.key_authorities ||
                      'Key Kenyan statutory sections & Superior Court cases cited in this lecture.'}
                </div>
              </div>

              {/* Previous / Next Lecture Bar */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={!prevLesson}
                  onClick={() => prevLesson && selectLesson(prevLesson)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous Lecture</span>
                </button>

                <button
                  type="button"
                  disabled={!nextLesson}
                  onClick={() => nextLesson && selectLesson(nextLesson)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next Lecture</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Syllabus Sidebar — Grouped by Collapsible Week Headers */}
        {sidebarOpen && (
          <aside className="w-full lg:w-90 shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-[#EFEBE9] flex flex-col lg:max-h-[calc(100vh-3.5rem)] lg:sticky lg:top-14">
            <div className="p-5 border-b border-[#EFEBE9] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-base font-bold text-[#3E2723]">
                    Unit Syllabus
                  </h2>
                  <p className="font-mono text-[11px] text-[#8D6E63] mt-0.5">
                    {unlockedCount}/{lessons.length} unlocked &bull; {completedCount} completed
                  </p>
                </div>
                <ProgressRing value={progressPct} size={42} strokeWidth={3.5} />
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3E2723] transition-all duration-500 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#EFEBE9]">
              {lessonsByWeek.map(([wk, weekLessons]) => {
                const isCollapsed = Boolean(collapsedWeeks[wk])
                const weekUnlockedCount = weekLessons.filter(
                  (l) => l.is_unlocked || unit?.is_enrolled || isAdmin
                ).length

                return (
                  <div key={wk}>
                    <button
                      type="button"
                      onClick={() => toggleWeek(wk)}
                      className="w-full px-4 py-2.5 bg-[#FAF7F5] hover:bg-[#EFEBE9]/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 text-[#8D6E63] shrink-0" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-[#3E2723] shrink-0" />
                        )}
                        <CalendarDays className="h-3.5 w-3.5 text-[#C59B6D] shrink-0" />
                        <span className="font-serif text-xs font-bold text-[#3E2723]">
                          Week {wk}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#8D6E63]">
                        {weekUnlockedCount}/{weekLessons.length} unlocked
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-[#EFEBE9]">
                        {weekLessons.map((lesson) => {
                          const isActive = lesson.id === activeLessonId
                          const unlocked = Boolean(
                            lesson.is_unlocked || unit?.is_enrolled || isAdmin
                          )
                          const priceKes = Number(lesson.price_kes ?? 100)

                          return (
                            <div
                              key={lesson.id}
                              onClick={() => {
                                selectLesson(lesson)
                                if (!unlocked) {
                                  setCheckoutTarget({ unit, lesson })
                                }
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  selectLesson(lesson)
                                  if (!unlocked) {
                                    setCheckoutTarget({ unit, lesson })
                                  }
                                }
                              }}
                              className={`w-full text-left px-4 py-3 flex items-start gap-2.5 transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-[#FAF7F5] border-l-4 border-l-[#3E2723]'
                                  : 'hover:bg-[#FAF7F5]/60 border-l-4 border-l-transparent'
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                {!unlocked ? (
                                  <Lock className="h-4 w-4 text-[#8D6E63]" />
                                ) : lesson.completed ? (
                                  <CheckCircle2 className="h-4 w-4 text-[#3E2723]" />
                                ) : isActive ? (
                                  <PlayCircle className="h-4 w-4 text-[#C59B6D]" />
                                ) : (
                                  <Circle className="h-4 w-4 text-[#D7CCC8]" />
                                )}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] font-semibold text-[#8D6E63]">
                                    {String(lesson._order).padStart(2, '0')} &bull;{' '}
                                    {formatDuration(lesson.duration_seconds)}
                                  </span>
                                  {!unlocked && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        selectLesson(lesson)
                                        setCheckoutTarget({ unit, lesson })
                                      }}
                                      className="inline-flex items-center gap-1 rounded-full bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white hover:bg-[#2B1B17] cursor-pointer shrink-0"
                                    >
                                      <Lock className="h-2.5 w-2.5" />
                                      <span>KES {priceKes.toLocaleString()}</span>
                                    </button>
                                  )}
                                </div>
                                <p
                                  className={`text-xs mt-0.5 leading-snug ${
                                    isActive
                                      ? 'font-bold text-[#3E2723]'
                                      : unlocked
                                      ? 'font-medium text-[#5D4037]'
                                      : 'font-medium text-[#8D6E63]'
                                  }`}
                                >
                                  {lesson.title}
                                </p>
                                {lesson.topic && (
                                  <p className="text-[10px] text-[#8D6E63] truncate mt-0.5">
                                    {lesson.topic}
                                  </p>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </aside>
        )}
      </div>

      {/* PDF Revision Notes Preview & Download Modal */}
      {notesModalOpen && activeLesson && activeLessonUnlocked && (
        <NotesPreviewModal
          unit={unit}
          lesson={activeLesson}
          onClose={() => setNotesModalOpen(false)}
          onDownload={() =>
            toast({
              title: 'Revision notes ready',
              description: activeLesson.notes_pdf_url || `${unit?.code} PDF notes downloaded.`,
              variant: 'success',
            })
          }
        />
      )}

      {/* Paystack M-PESA Checkout Modal (Single Recording KES 100 or Full Unit) */}
      {checkoutTarget && (
        <MpesaCheckoutModal
          unit={checkoutTarget.unit}
          lesson={checkoutTarget.lesson || null}
          onClose={() => setCheckoutTarget(null)}
          onUnlocked={() => {
            queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
            queryClient.invalidateQueries({ queryKey: ['lesson-play'] })
          }}
          onRequestFreeAccess={(u, l) => {
            setCheckoutTarget(null)
            setFreeAccessTarget({ unit: u, lesson: l })
          }}
        />
      )}

      {/* Request Free Access Modal */}
      {freeAccessTarget && (
        <RequestFreeAccessModal
          units={unit ? [{ ...unit, lessons }] : []}
          initialUnit={freeAccessTarget.unit || unit}
          initialLesson={freeAccessTarget.lesson || null}
          onClose={() => setFreeAccessTarget(null)}
        />
      )}
    </div>
  )
}
