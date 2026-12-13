import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  FileDown,
  PanelRightClose,
  PanelRightOpen,
  PlayCircle,
  Lock,
  Loader2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'

export default function CoursePlayerPage() {
  const { unitId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activeLessonId, setActiveLessonId] = useState(searchParams.get('lesson') || '')

  const {
    data: unitData,
    isLoading: unitLoading,
    error: unitError,
  } = useQuery({
    queryKey: ['unit-lessons', unitId],
    queryFn: async () => {
      const res = await api.get(`/api/units/${unitId}/lessons`)
      return res.data
    },
    retry: false,
  })

  const unit = unitData?.unit
  const lessons = unitData?.lessons || []

  useEffect(() => {
    if (!lessons.length) return
    const paramLesson = searchParams.get('lesson')
    if (paramLesson && lessons.some((l) => l.id === paramLesson)) {
      setActiveLessonId(paramLesson)
      return
    }
    if (!activeLessonId || !lessons.some((l) => l.id === activeLessonId)) {
      const nextUnfinished = lessons.find((l) => !l.completed) || lessons[0]
      setActiveLessonId(nextUnfinished.id)
    }
  }, [lessons, activeLessonId, searchParams])

  const activeIndex = useMemo(
    () => lessons.findIndex((l) => l.id === activeLessonId),
    [lessons, activeLessonId]
  )
  const activeLesson = activeIndex >= 0 ? lessons[activeIndex] : null
  const prevLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null
  const nextLesson =
    activeIndex >= 0 && activeIndex < lessons.length - 1
      ? lessons[activeIndex + 1]
      : null

  const {
    data: playData,
    isLoading: playLoading,
    error: playError,
  } = useQuery({
    queryKey: ['lesson-play', activeLessonId],
    queryFn: async () => {
      const res = await api.get(`/api/lessons/${activeLessonId}/play`)
      return res.data
    },
    enabled: Boolean(activeLessonId),
    staleTime: 2 * 60 * 60 * 1000,
    retry: false,
  })

  const progressMutation = useMutation({
    mutationFn: async ({ lessonId, completed }) => {
      const res = await api.post(`/api/lessons/${lessonId}/progress`, { completed })
      return res.data
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['unit-lessons', unitId] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      toast({
        title: variables.completed ? 'Marked completed' : 'Marked incomplete',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Failed to save progress',
        description: err.response?.data?.error || 'Try again.',
        variant: 'error',
      })
    },
  })

  const selectLesson = (lessonId) => {
    setActiveLessonId(lessonId)
    setSearchParams({ lesson: lessonId }, { replace: true })
  }

  const completedCount = lessons.filter((l) => l.completed).length
  const progressPct = lessons.length
    ? Math.round((completedCount / lessons.length) * 100)
    : 0

  if (unitError?.response?.status === 403) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-xl border border-[#D7CCC8] p-7 text-center space-y-4">
          <Lock className="h-8 w-8 text-[#4E342E] mx-auto" />
          <h1 className="text-lg font-bold text-[#3E2723]">Unit Locked</h1>
          <p className="text-xs text-[#6D4C41]">
            Unlock this unit on your dashboard to watch lectures.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4E342E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E2723]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#4E342E] text-white px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold text-white shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back</span>
          </Link>

          {unit && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold shrink-0">
                {unit.code}
              </span>
              <h1 className="text-sm font-semibold truncate">{unit.title}</h1>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
        >
          {sidebarOpen ? (
            <>
              <PanelRightClose className="h-4 w-4" />
              <span className="hidden sm:inline">Playlist</span>
            </>
          ) : (
            <>
              <PanelRightOpen className="h-4 w-4" />
              <span className="hidden sm:inline">Playlist</span>
            </>
          )}
        </button>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Player Column */}
        <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-5xl mx-auto w-full">
          {unitLoading ? (
            <div className="aspect-video w-full rounded-xl bg-[#EFEBE9] animate-pulse" />
          ) : lessons.length === 0 ? (
            <div className="rounded-xl border border-[#D7CCC8] p-10 text-center space-y-2">
              <h2 className="text-base font-bold text-[#3E2723]">No Lectures Yet</h2>
              <p className="text-xs text-[#8D6E63]">
                Lectures for {unit?.code} will appear here once ready.
              </p>
            </div>
          ) : (
            <>
              {/* 16:9 Bunny Stream Iframe + Floating Watermark */}
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#1D1210] select-none">
                {playLoading ? (
                  <div className="absolute inset-0 flex items-center justify-center text-white">
                    <Loader2 className="h-7 w-7 animate-spin" />
                  </div>
                ) : playError ? (
                  <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-[#D7CCC8]">
                    {playError.response?.data?.error || 'Could not load video.'}
                  </div>
                ) : playData?.embed_url ? (
                  <iframe
                    key={playData.embed_url}
                    src={playData.embed_url}
                    title={activeLesson?.title || 'Lecture'}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full border-0"
                    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                ) : null}

                {user && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute z-20 animate-watermark-float rounded bg-black/25 px-2.5 py-1"
                  >
                    <p className="text-[11px] font-semibold text-white/40 whitespace-nowrap">
                      {playData?.watermark?.full_name || user.full_name}
                    </p>
                    <p className="text-[10px] text-white/35 whitespace-nowrap">
                      {playData?.watermark?.email || user.email}
                    </p>
                  </div>
                )}
              </div>

              {/* Controls */}
              {activeLesson && (
                <div className="rounded-xl border border-[#D7CCC8] bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold text-[#8D6E63]">
                        Lesson {activeIndex + 1} of {lessons.length}
                      </p>
                      <h2 className="text-lg font-bold text-[#3E2723]">
                        {activeLesson.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {activeLesson.notes_pdf_url && (
                        <a
                          href={activeLesson.notes_pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCC8] bg-white px-3.5 py-2 text-xs font-semibold text-[#4E342E] hover:bg-[#EFEBE9]"
                        >
                          <FileDown className="h-4 w-4" />
                          <span>PDF Notes</span>
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={progressMutation.isPending}
                        onClick={() =>
                          progressMutation.mutate({
                            lessonId: activeLesson.id,
                            completed: !activeLesson.completed,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          activeLesson.completed
                            ? 'bg-[#EFEBE9] text-[#3E2723] border border-[#4E342E]'
                            : 'bg-[#4E342E] text-white hover:bg-[#3E2723]'
                        }`}
                      >
                        {progressMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : activeLesson.completed ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                        <span>
                          {activeLesson.completed ? 'Completed' : 'Mark Completed'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {activeLesson.description && (
                    <p className="text-xs text-[#6D4C41] leading-relaxed">
                      {activeLesson.description}
                    </p>
                  )}

                  <div className="pt-3 border-t border-[#EFEBE9] flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!prevLesson}
                      onClick={() => prevLesson && selectLesson(prevLesson.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCC8] px-3.5 py-1.5 text-xs font-semibold text-[#4E342E] hover:bg-[#EFEBE9] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>

                    <button
                      type="button"
                      disabled={!nextLesson}
                      onClick={() => nextLesson && selectLesson(nextLesson.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#4E342E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3E2723] disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Collapsible Playlist */}
        {sidebarOpen && (
          <aside className="w-full lg:w-80 shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-[#EFEBE9] flex flex-col lg:h-[calc(100vh-3.5rem)] lg:sticky lg:top-14">
            <div className="p-4 border-b border-[#EFEBE9] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#3E2723]">Playlist</span>
                <span className="font-semibold text-[#6D4C41]">
                  {completedCount}/{lessons.length} ({progressPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6D4C41]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#EFEBE9]">
              {lessons.map((lesson, idx) => {
                const isActive = lesson.id === activeLessonId
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => selectLesson(lesson.id)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EFEBE9] border-l-3 border-l-[#4E342E]'
                        : 'hover:bg-[#F8F6F5]'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {lesson.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-[#4E342E]" />
                      ) : isActive ? (
                        <PlayCircle className="h-4 w-4 text-[#3E2723]" />
                      ) : (
                        <Circle className="h-4 w-4 text-[#D7CCC8]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs leading-snug ${
                          isActive
                            ? 'font-bold text-[#3E2723]'
                            : 'font-medium text-[#5D4037]'
                        }`}
                      >
                        {idx + 1}. {lesson.title}
                      </p>
                      {lesson.notes_pdf_url && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-[#8D6E63]">
                          <FileDown className="h-3 w-3" /> PDF
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
