import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  UserCheck,
  UserMinus,
  CheckCircle2,
  Loader2,
  Pencil,
  Save,
  X,
  Search,
  PlayCircle,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Trash2,
  Mail,
  Link2,
  AlertCircle,
  Smartphone,
  Video,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  Inbox,
  Check,
  XCircle,
  Hash,
  Award,
  Image as ImageIcon,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { getUnitIcon } from '../components/AcademyGraphics'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'
import { extractYouTubeId, getYouTubeEmbedUrl } from '../lib/youtube'
import { formatDuration } from '../lib/format'

export default function AdminPortalPage() {
  const [activeTab, setActiveTab] = useState('upload')

  const {
    data: units = [],
    isLoading: unitsLoading,
    error: unitsError,
  } = useQuery({
    queryKey: ['admin-units'],
    queryFn: async () => {
      const res = await api.get('/api/admin/units')
      return res.data.units || []
    },
  })

  const { data: pendingRequests = [] } = useQuery({
    queryKey: ['admin-access-requests', 'pending'],
    queryFn: async () => {
      const res = await api.get('/api/admin/access-requests', {
        params: { status: 'pending' },
      })
      return res.data.requests || []
    },
  })

  const totalLessons = units.reduce((sum, u) => sum + (u.lesson_count || 0), 0)
  const totalEnrolled = units.reduce((sum, u) => sum + (u.enrolled_count || 0), 0)
  const pendingCount = pendingRequests.length

  return (
    <AppShell>
      <div className="w-full px-5 sm:px-8 lg:px-10 py-7 space-y-6">
        {/* Clean Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#EFEBE9]">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#8D6E63]">
              Adv. Peter O. Siwolo
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#3E2723] mt-0.5">
              Admin Portal
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 text-xs text-[#8D6E63] mr-2">
              <span>
                <strong className="font-mono text-[#3E2723]">{totalLessons}</strong> lectures
              </span>
              <span>
                <strong className="font-mono text-[#3E2723]">{totalEnrolled}</strong> enrollments
              </span>
            </div>

            <div className="inline-flex flex-wrap rounded-full border border-[#EFEBE9] bg-white p-1">
              {[
                { id: 'upload', label: 'Publish Lecture', icon: Link2 },
                { id: 'units', label: 'Manage Units', icon: BookOpen },
                { id: 'access', label: 'Student Access', icon: UserCheck },
                { id: 'requests', label: 'Access Requests', icon: Inbox, badge: pendingCount },
                { id: 'hall-of-fame', label: 'Hall of Fame', icon: Award },
              ].map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-[#3E2723] text-white'
                        : 'text-[#5D4037] hover:text-[#3E2723]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                          activeTab === tab.id
                            ? 'bg-white text-[#3E2723]'
                            : 'bg-[#3E2723] text-white'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {unitsError && (
          <div className="rounded-2xl bg-white border border-red-300 px-4 py-3 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>
              {unitsError.response?.data?.error ||
                unitsError.message ||
                'Failed to load admin units.'}
            </span>
          </div>
        )}

        {activeTab === 'upload' && (
          <UploadRecordingTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'units' && (
          <ManageUnitsTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'access' && (
          <StudentAccessTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'requests' && <AccessRequestsTab />}
        {activeTab === 'hall-of-fame' && <HallOfFameAdminTab />}
      </div>
    </AppShell>
  )
}

const WEEK_OPTIONS = Array.from({ length: 16 }, (_, i) => i + 1)

/* -------------------------------------------------------------------------- */
/* TAB 1: PUBLISH YOUTUBE UNLISTED CLASS RECORDING + RECENT LECTURES          */
/* -------------------------------------------------------------------------- */
function UploadRecordingTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [youtubeInput, setYoutubeInput] = useState('')
  const [unitId, setUnitId] = useState('')
  const [weekNumber, setWeekNumber] = useState('1')
  const [priceKes, setPriceKes] = useState('100')
  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('45')
  const [notesPdfUrl, setNotesPdfUrl] = useState('')
  const [description, setDescription] = useState('')
  const [publishedLesson, setPublishedLesson] = useState(null)
  const [lessonFilterUnitId, setLessonFilterUnitId] = useState('all')
  const [collapsedWeeks, setCollapsedWeeks] = useState({})

  const youtubeVideoId = useMemo(() => extractYouTubeId(youtubeInput), [youtubeInput])
  const youtubeEmbedUrl = useMemo(() => getYouTubeEmbedUrl(youtubeInput), [youtubeInput])
  const hasYouTubeInput = youtubeInput.trim().length > 0
  const isYouTubeValid = Boolean(youtubeVideoId && youtubeEmbedUrl)

  const effectiveUnitId = unitId || units[0]?.id || ''

  const {
    data: recentLessons = [],
    isLoading: lessonsLoading,
    error: lessonsError,
  } = useQuery({
    queryKey: ['admin-lessons'],
    queryFn: async () => {
      const res = await api.get('/api/admin/lessons')
      return res.data.lessons || []
    },
  })

  const filteredLessons = useMemo(() => {
    if (lessonFilterUnitId === 'all') return recentLessons
    return recentLessons.filter((l) => l.unit_id === lessonFilterUnitId)
  }, [recentLessons, lessonFilterUnitId])

  const lessonsByWeek = useMemo(() => {
    const groups = new Map()
    for (const lesson of filteredLessons) {
      const wk = Number(lesson.week_number) || 1
      if (!groups.has(wk)) groups.set(wk, [])
      groups.get(wk).push(lesson)
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0])
  }, [filteredLessons])

  const toggleWeekGroup = (wk) => {
    setCollapsedWeeks((prev) => ({ ...prev, [wk]: !prev[wk] }))
  }

  const createLessonMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/admin/lessons', payload)
      return res.data
    },
    onSuccess: async (data) => {
      const newLesson = data.lesson
      setPublishedLesson({
        ...newLesson,
        unit_code: data.unit_code,
        unit_title: data.unit_title,
      })

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-lessons'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
        queryClient.invalidateQueries({ queryKey: ['units'] }),
        queryClient.invalidateQueries({ queryKey: ['public-units'] }),
        queryClient.invalidateQueries({ queryKey: ['unit-lessons'] }),
      ])

      toast({
        title: `Published to ${data.unit_code}`,
        description: `"${newLesson.title}" (YouTube Unlisted) is now live in Neon.`,
        variant: 'success',
      })

      setYoutubeInput('')
      setTitle('')
      setTopic('')
      setDescription('')
      setNotesPdfUrl('')
    },
    onError: (err) => {
      toast({
        title: 'Publish failed',
        description:
          err.response?.data?.error || err.message || 'Could not publish YouTube lecture.',
        variant: 'error',
      })
    },
  })

  const deleteLessonMutation = useMutation({
    mutationFn: async (lessonId) => {
      const res = await api.delete(`/api/admin/lessons/${lessonId}`)
      return res.data
    },
    onSuccess: (data, deletedId) => {
      if (publishedLesson?.id === deletedId) {
        setPublishedLesson(null)
      }
      queryClient.invalidateQueries({ queryKey: ['admin-lessons'] })
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      queryClient.invalidateQueries({ queryKey: ['public-units'] })
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
      toast({
        title: 'Lecture deleted',
        description: data.message,
        variant: 'info',
      })
    },
    onError: (err) => {
      toast({
        title: 'Delete failed',
        description: err.response?.data?.error || err.message || 'Could not delete lecture.',
        variant: 'error',
      })
    },
  })

  const handlePublish = (e) => {
    e.preventDefault()

    if (!effectiveUnitId || !title.trim()) {
      toast({
        title: 'Missing lecture details',
        description: 'Select an ATP unit and enter a lecture title.',
        variant: 'error',
      })
      return
    }
    if (!isYouTubeValid) {
      toast({
        title: 'Invalid YouTube link or ID',
        description:
          'Paste a valid YouTube Unlisted URL (watch, youtu.be, shorts, embed) or 11-character video ID.',
        variant: 'error',
      })
      return
    }

    const rawUrl = youtubeInput.trim()
    const canonicalUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://youtu.be/${youtubeVideoId}`

    createLessonMutation.mutate({
      unit_id: effectiveUnitId,
      title: title.trim(),
      topic: topic.trim(),
      description: description.trim(),
      week_number: Math.max(1, Number(weekNumber) || 1),
      price_kes: Math.max(0, Number(priceKes === '' ? 100 : priceKes)),
      video_provider: 'youtube',
      video_url: canonicalUrl,
      embed_url: youtubeEmbedUrl,
      notes_pdf_url: notesPdfUrl.trim(),
      duration_minutes: Math.max(1, Number(durationMinutes) || 45),
    })
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Publish YouTube Unlisted Lecture Form */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-8 rounded-3xl bg-white border border-[#EFEBE9] p-6 sm:p-7 space-y-5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                Upload Class Recording
              </h2>
              <p className="text-xs text-[#8D6E63] mt-0.5">
                Paste a YouTube Unlisted link or 11-character video ID to publish directly into the
                selected ATP unit syllabus.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-[#FAF7F5] px-3 py-1 text-[11px] font-semibold text-[#3E2723]">
              <Link2 className="h-3.5 w-3.5 text-[#C59B6D]" />
              <span>YouTube Unlisted</span>
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="youtube-url-input"
                className="block text-xs font-semibold text-[#5D4037] mb-1"
              >
                YouTube Unlisted URL or Video ID
              </label>
              <div className="relative">
                <Link2 className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="youtube-url-input"
                  type="text"
                  required
                  disabled={createLessonMutation.isPending}
                  value={youtubeInput}
                  onChange={(e) => setYoutubeInput(e.target.value)}
                  placeholder="https://youtu.be/dQw4w9WgXcQ or https://youtube.com/watch?v=... or 11-char ID"
                  className={`w-full rounded-xl border bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:outline-none ${
                    hasYouTubeInput
                      ? isYouTubeValid
                        ? 'border-[#3E2723] bg-[#FAF7F5]/40'
                        : 'border-red-400 focus:border-red-500'
                      : 'border-[#D7CCC8] focus:border-[#3E2723]'
                  }`}
                />
              </div>

              {!hasYouTubeInput ? (
                <p className="mt-1.5 text-[11px] text-[#8D6E63]">
                  Supports <code className="font-mono text-[#5D4037]">youtube.com/watch?v=</code>,{' '}
                  <code className="font-mono text-[#5D4037]">youtu.be/</code>,{' '}
                  <code className="font-mono text-[#5D4037]">shorts/</code>,{' '}
                  <code className="font-mono text-[#5D4037]">embed/</code>, or raw 11-character IDs.
                </p>
              ) : isYouTubeValid ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#3E2723]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#3E2723]/10 px-2.5 py-0.5 font-semibold text-[#3E2723]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Valid YouTube Video</span>
                  </span>
                  <span className="font-mono text-[#5D4037]">ID: {youtubeVideoId}</span>
                  <span className="text-[#8D6E63]">&bull;</span>
                  <span className="text-[#8D6E63]">
                    Privacy-enhanced embed (youtube-nocookie.com)
                  </span>
                </div>
              ) : (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-red-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Enter a valid YouTube URL or 11-character YouTube video ID.</span>
                </p>
              )}
            </div>

            {/* Live 16:9 Responsive Iframe Preview */}
            {isYouTubeValid && (
              <div className="rounded-2xl overflow-hidden border border-[#D7CCC8] bg-[#140D0B] shadow-2xs">
                <div className="px-3.5 py-2 bg-[#231714] border-b border-white/10 flex items-center justify-between text-[11px] text-[#D7CCC8]">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Video className="h-3.5 w-3.5 text-[#C59B6D]" />
                    <span>Live Embed Preview</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#A1887F]">16:9 &bull; Unlisted</span>
                </div>
                <div className="aspect-video w-full bg-black">
                  <iframe
                    key={youtubeEmbedUrl}
                    src={youtubeEmbedUrl}
                    title={title.trim() || 'YouTube Unlisted Lecture Preview'}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-5">
              <label htmlFor="upload-unit" className="block text-xs font-semibold text-[#5D4037] mb-1">
                KSL ATP Unit (ATP 100–108)
              </label>
              <select
                id="upload-unit"
                disabled={unitsLoading || createLessonMutation.isPending}
                value={effectiveUnitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="upload-week" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Week Number
              </label>
              <select
                id="upload-week"
                disabled={createLessonMutation.isPending}
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              >
                {WEEK_OPTIONS.map((wk) => (
                  <option key={wk} value={String(wk)}>
                    Week {wk}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="upload-price" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Price (KES)
              </label>
              <input
                id="upload-price"
                type="number"
                min="0"
                step="10"
                disabled={createLessonMutation.isPending}
                value={priceKes}
                onChange={(e) => setPriceKes(e.target.value)}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2.5 font-mono text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="upload-duration" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Duration (min)
              </label>
              <input
                id="upload-duration"
                type="number"
                min="1"
                max="360"
                disabled={createLessonMutation.isPending}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2.5 font-mono text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-title" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Lecture Title
              </label>
              <input
                id="upload-title"
                type="text"
                required
                minLength={2}
                disabled={createLessonMutation.isPending}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Interlocutory Injunctions & Order 40"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="upload-topic" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Topic / Sub-topic
              </label>
              <input
                id="upload-topic"
                type="text"
                disabled={createLessonMutation.isPending}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Giella v Cassman Brown & Mareva Injunctions"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upload-desc" className="block text-xs font-semibold text-[#5D4037] mb-1">
              Lecture Summary (Optional)
            </label>
            <input
              id="upload-desc"
              type="text"
              disabled={createLessonMutation.isPending}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key topics, statutes, and Bar exam drafting pointers covered in this recording"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {publishedLesson ? (
              <Link
                to={`/units/${publishedLesson.unit_id}?lesson=${publishedLesson.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-[#3E2723] bg-[#FAF7F5] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#3E2723] hover:bg-[#EFEBE9] transition-colors"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Preview in Student Player</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span className="text-[11px] text-[#8D6E63]">
                Saves directly to Neon PostgreSQL and appends to the selected ATP unit syllabus.
              </span>
            )}

            <button
              type="submit"
              disabled={createLessonMutation.isPending || !isYouTubeValid || !effectiveUnitId}
              className="inline-flex items-center gap-2 rounded-full bg-[#3E2723] px-6 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer ml-auto"
            >
              {createLessonMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              <span>
                {createLessonMutation.isPending ? 'Publishing…' : 'Publish YouTube Lecture'}
              </span>
            </button>
          </div>
        </form>

        {/* Right Column: Live Publish Confirmation / Studio Preview + Manual M-PESA Fallback */}
        <div className="lg:col-span-4 space-y-5">
          {publishedLesson ? (
            <div className="rounded-3xl bg-[#231714] text-white p-6 space-y-4 shadow-md border border-[#3E2723]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#C59B6D] uppercase tracking-wider">
                  <CheckCircle2 className="h-4 w-4 text-[#C59B6D]" />
                  <span>Published!</span>
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-[#FAF7F5]">
                  {publishedLesson.unit_code}
                </span>
              </div>

              <div>
                <h3 className="font-serif text-lg font-bold leading-snug">
                  {publishedLesson.title}
                </h3>
                <p className="text-xs text-[#D7CCC8] mt-1">
                  Embedded via YouTube Unlisted (youtube-nocookie.com) with Student Watermark
                  overlay.
                </p>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1 text-[11px] text-[#D7CCC8]">
                <div className="flex items-center justify-between">
                  <span className="text-[#A1887F]">Unit</span>
                  <span className="font-semibold text-white">
                    {publishedLesson.unit_code} &bull; {publishedLesson.unit_title}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1887F]">Week &amp; Price</span>
                  <span className="font-mono text-white">
                    Week {publishedLesson.week_number || 1} &bull; KES{' '}
                    {Number(publishedLesson.price_kes ?? 100).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1887F]">Source</span>
                  <span className="font-mono text-white">YouTube Unlisted</span>
                </div>
              </div>

              <Link
                to={`/units/${publishedLesson.unit_id}?lesson=${publishedLesson.id}`}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white px-4 py-3 text-xs font-bold text-[#231714] hover:bg-[#FAF7F5] transition-colors"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Preview in Student Player</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="rounded-3xl overflow-hidden bg-white border border-[#EFEBE9] shadow-2xs">
              <img
                src="/images/lecture-poster.jpg"
                alt="Studio preview"
                className="w-full aspect-video object-cover"
              />
              <div className="p-5 space-y-2">
                <p className="font-serif text-base font-bold text-[#3E2723]">
                  Protected Syllabus Delivery
                </p>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  Published <strong className="text-[#3E2723]">YouTube Unlisted</strong> lectures
                  are stored in Neon PostgreSQL and delivered exclusively to enrolled students with
                  the floating Student Watermark overlay.
                </p>
              </div>
            </div>
          )}

          {/* Compact Enroll Student (Manual M-PESA Fallback) Card */}
          <ManualMpesaFallbackCard
            units={units}
            unitsLoading={unitsLoading}
            lessons={recentLessons}
          />
        </div>
      </div>

      {/* Published Lectures List Grouped by Week */}
      <section className="rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
        <div className="px-6 py-4 border-b border-[#EFEBE9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#3E2723]">
              Published Lectures by Week
            </h3>
            <p className="text-xs text-[#8D6E63]">
              Organized by Week with per-recording KES pricing. Preview or remove recordings below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={lessonFilterUnitId}
              onChange={(e) => setLessonFilterUnitId(e.target.value)}
              className="rounded-full border border-[#D7CCC8] bg-[#FAF7F5] px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] focus:border-[#3E2723] focus:outline-none"
            >
              <option value="all">All ATP Units</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.title}
                </option>
              ))}
            </select>
            <span className="rounded-full bg-[#FAF7F5] border border-[#EFEBE9] px-3 py-1 font-mono text-xs font-semibold text-[#5D4037] shrink-0">
              {filteredLessons.length} total
            </span>
          </div>
        </div>

        {lessonsError ? (
          <div className="p-6 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>
              {lessonsError.response?.data?.error ||
                lessonsError.message ||
                'Failed to load published lectures.'}
            </span>
          </div>
        ) : lessonsLoading ? (
          <div className="p-8 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#3E2723] mx-auto" />
          </div>
        ) : lessonsByWeek.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8D6E63]">
            No lectures published yet. Paste a YouTube Unlisted link above to add your first class.
          </div>
        ) : (
          <div className="divide-y divide-[#EFEBE9]">
            {lessonsByWeek.map(([wk, weekLessons]) => {
              const isCollapsed = Boolean(collapsedWeeks[wk])
              return (
                <div key={wk}>
                  <button
                    type="button"
                    onClick={() => toggleWeekGroup(wk)}
                    className="w-full px-6 py-3 bg-[#FAF7F5] hover:bg-[#EFEBE9]/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-[#8D6E63]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#3E2723]" />
                      )}
                      <CalendarDays className="h-3.5 w-3.5 text-[#C59B6D]" />
                      <span className="font-serif text-sm font-bold text-[#3E2723]">
                        Week {wk}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#8D6E63]">
                      {weekLessons.length}{' '}
                      {weekLessons.length === 1 ? 'recording' : 'recordings'}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-[#EFEBE9]">
                      {weekLessons.map((lesson) => (
                        <div
                          key={lesson.id}
                          className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF7F5]/60 transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                                {lesson.unit_code}
                              </span>
                              <span className="rounded-md bg-[#FAF7F5] border border-[#D7CCC8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#3E2723]">
                                KES {Number(lesson.price_kes ?? 100).toLocaleString()}
                              </span>
                              <p className="text-sm font-semibold text-[#3E2723] truncate">
                                {lesson.title}
                              </p>
                              {lesson.video_provider === 'youtube' && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#3E2723]/10 px-2 py-0.5 text-[10px] font-semibold text-[#3E2723]">
                                  <Link2 className="h-2.5 w-2.5 text-[#3E2723]" />
                                  <span>YouTube Unlisted</span>
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8D6E63]">
                              <span>{lesson.unit_title}</span>
                              {lesson.topic && (
                                <>
                                  <span>&bull;</span>
                                  <span className="font-medium text-[#5D4037]">
                                    {lesson.topic}
                                  </span>
                                </>
                              )}
                              {lesson.duration_seconds > 0 && (
                                <>
                                  <span>&bull;</span>
                                  <span className="font-mono">
                                    {formatDuration(lesson.duration_seconds)}
                                  </span>
                                </>
                              )}
                              {lesson.notes_pdf_url && (
                                <>
                                  <span>&bull;</span>
                                  <span className="font-mono truncate max-w-[220px]">
                                    {lesson.notes_pdf_url}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Link
                              to={`/units/${lesson.unit_id}?lesson=${lesson.id}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Preview</span>
                            </Link>
                            <button
                              type="button"
                              disabled={deleteLessonMutation.isPending}
                              onClick={() => deleteLessonMutation.mutate(lesson.id)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#3E2723] hover:text-white hover:border-[#3E2723] transition-colors cursor-pointer disabled:opacity-50"
                              title="Delete lecture from syllabus"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* COMPACT CARD: ENROLL STUDENT (MANUAL M-PESA FALLBACK)                      */
/* -------------------------------------------------------------------------- */
function ManualMpesaFallbackCard({ units, unitsLoading, lessons = [] }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [studentEmail, setStudentEmail] = useState('')
  const [grantScope, setGrantScope] = useState('lesson') // 'lesson' | 'unit'
  const [unitId, setUnitId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [includesRecordings, setIncludesRecordings] = useState(true)
  const [mpesaReference, setMpesaReference] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const effectiveUnitId = unitId || units[0]?.id || ''

  const unitLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.unit_id === effectiveUnitId)
        .sort(
          (a, b) =>
            (Number(a.week_number) || 1) - (Number(b.week_number) || 1) ||
            (a.sort_order || 0) - (b.sort_order || 0)
        ),
    [lessons, effectiveUnitId]
  )

  const effectiveLessonId = unitLessons.some((l) => l.id === lessonId)
    ? lessonId
    : unitLessons[0]?.id || ''

  const enrollMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/admin/enrollments/grant', payload)
      return res.data
    },
    onSuccess: (data) => {
      const msg = data.message || 'Student enrolled successfully.'
      setConfirmation(msg)
      setErrorMsg('')
      setStudentEmail('')
      setMpesaReference('')
      queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] })
      queryClient.invalidateQueries({ queryKey: ['admin-students'] })
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
      queryClient.invalidateQueries({ queryKey: ['lesson-play'] })
      toast({
        title: 'Manual enrollment confirmed',
        description: msg,
        variant: 'success',
      })
    },
    onError: (err) => {
      const isDupRef =
        err.response?.status === 409 &&
        err.response?.data?.code === 'DUPLICATE_MPESA_REFERENCE'
      const msg = isDupRef
        ? 'Duplicate M-PESA reference: this confirmation code was already used and cannot be reused.'
        : err.response?.data?.error ||
          err.message ||
          'Check student email and selection.'
      setErrorMsg(msg)
      toast({
        title: isDupRef ? 'Duplicate M-PESA Reference' : 'Enrollment failed',
        description: msg,
        variant: 'error',
      })
    },
  })

  const handleManualEnroll = (e) => {
    e.preventDefault()
    const cleanEmail = studentEmail.trim()
    if (!cleanEmail) return
    if (grantScope === 'lesson' && !effectiveLessonId) {
      setErrorMsg('No recordings published in this unit yet. Switch to Full Unit or publish a recording first.')
      return
    }
    if (grantScope === 'unit' && !effectiveUnitId) return

    setConfirmation('')
    setErrorMsg('')
    const cleanRef = mpesaReference.trim()
    enrollMutation.mutate(
      grantScope === 'lesson'
        ? {
            email: cleanEmail,
            lesson_id: effectiveLessonId,
            duration_days: 180,
            ...(cleanRef ? { mpesa_reference: cleanRef } : {}),
          }
        : {
            email: cleanEmail,
            unit_id: effectiveUnitId,
            duration_days: 180,
            includes_recordings: includesRecordings,
            ...(cleanRef ? { mpesa_reference: cleanRef } : {}),
          }
    )
  }

  return (
    <form
      onSubmit={handleManualEnroll}
      className="rounded-3xl bg-white border border-[#EFEBE9] p-5 space-y-3.5 shadow-2xs"
    >
      <div className="flex items-start gap-2.5">
        <div className="h-8 w-8 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] text-[#3E2723] flex items-center justify-center shrink-0">
          <Smartphone className="h-4 w-4 text-[#C59B6D]" />
        </div>
        <div className="min-w-0">
          <h3 className="font-serif text-base font-bold text-[#3E2723] leading-tight">
            Enroll Student
          </h3>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#8D6E63] mt-0.5">
            Manual M-PESA Fallback
          </p>
        </div>
      </div>

      {/* Scope Toggle: Single Recording (KES 100) vs Full Unit */}
      <div className="grid grid-cols-2 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-0.5 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => {
            setGrantScope('lesson')
            setErrorMsg('')
          }}
          className={`rounded-full py-1.5 transition-colors cursor-pointer ${
            grantScope === 'lesson'
              ? 'bg-[#3E2723] text-white'
              : 'text-[#5D4037] hover:text-[#3E2723]'
          }`}
        >
          Recording (KES 100)
        </button>
        <button
          type="button"
          onClick={() => {
            setGrantScope('unit')
            setErrorMsg('')
          }}
          className={`rounded-full py-1.5 transition-colors cursor-pointer ${
            grantScope === 'unit'
              ? 'bg-[#3E2723] text-white'
              : 'text-[#5D4037] hover:text-[#3E2723]'
          }`}
        >
          Full Unit
        </button>
      </div>

      <div>
        <label
          htmlFor="fallback-student-email"
          className="block text-[11px] font-semibold text-[#5D4037] mb-1"
        >
          Student Email
        </label>
        <div className="relative">
          <Mail className="h-3.5 w-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="fallback-student-email"
            type="email"
            required
            disabled={enrollMutation.isPending}
            value={studentEmail}
            onChange={(e) => {
              setStudentEmail(e.target.value)
              if (confirmation) setConfirmation('')
              if (errorMsg) setErrorMsg('')
            }}
            placeholder="student@kslstudent.ac.ke"
            className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-9 pr-3 py-2 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="fallback-unit"
          className="block text-[11px] font-semibold text-[#5D4037] mb-1"
        >
          ATP Unit (ATP 100–108)
        </label>
        <select
          id="fallback-unit"
          disabled={unitsLoading || enrollMutation.isPending}
          value={effectiveUnitId}
          onChange={(e) => {
            setUnitId(e.target.value)
            setLessonId('')
          }}
          className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code} — {u.title}
            </option>
          ))}
        </select>
      </div>

      {grantScope === 'lesson' ? (
        <div>
          <label
            htmlFor="fallback-lesson"
            className="block text-[11px] font-semibold text-[#5D4037] mb-1"
          >
            Specific Recording
          </label>
          <select
            id="fallback-lesson"
            disabled={enrollMutation.isPending || unitLessons.length === 0}
            value={effectiveLessonId}
            onChange={(e) => setLessonId(e.target.value)}
            className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none disabled:bg-[#FAF7F5]"
          >
            {unitLessons.length === 0 ? (
              <option value="">No recordings in this unit yet</option>
            ) : (
              unitLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  Week {l.week_number || 1} — {l.title} (KES {Number(l.price_kes ?? 100)})
                </option>
              ))
            )}
          </select>
        </div>
      ) : (
        <label className="flex items-center gap-2 rounded-xl border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-2 text-[11px] text-[#5D4037] cursor-pointer">
          <input
            type="checkbox"
            checked={includesRecordings}
            onChange={(e) => setIncludesRecordings(e.target.checked)}
            className="rounded border-[#D7CCC8] accent-[#3E2723]"
          />
          <span className="font-medium">Include all unit recordings</span>
        </label>
      )}

      <div>
        <label
          htmlFor="fallback-mpesa-ref"
          className="block text-[11px] font-semibold text-[#5D4037] mb-1"
        >
          M-PESA Reference (Optional)
        </label>
        <div className="relative">
          <Hash className="h-3.5 w-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="fallback-mpesa-ref"
            type="text"
            disabled={enrollMutation.isPending}
            value={mpesaReference}
            onChange={(e) => {
              setMpesaReference(e.target.value)
              if (errorMsg) setErrorMsg('')
            }}
            placeholder="e.g. SJ48ABC123 (prevents reuse)"
            className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-9 pr-3 py-2 font-mono text-xs uppercase text-[#2B1B17] placeholder:normal-case placeholder:font-sans placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={
          enrollMutation.isPending ||
          !effectiveUnitId ||
          (grantScope === 'lesson' && !effectiveLessonId)
        }
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer transition-colors"
      >
        {enrollMutation.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <UserCheck className="h-3.5 w-3.5" />
        )}
        <span>
          {enrollMutation.isPending
            ? 'Enrolling…'
            : grantScope === 'lesson'
            ? 'Unlock Recording'
            : 'Enroll Full Unit'}
        </span>
      </button>

      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-white px-3 py-2 flex items-start gap-2 text-[11px] text-red-800">
          <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
          <span className="leading-snug">{errorMsg}</span>
        </div>
      )}

      {confirmation && (
        <div className="rounded-xl bg-[#FAF7F5] border border-[#D7CCC8] px-3 py-2 flex items-start gap-2 text-[11px] text-[#3E2723]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#3E2723] shrink-0 mt-0.5" />
          <span className="leading-snug font-medium">{confirmation}</span>
        </div>
      )}
    </form>
  )
}

/* -------------------------------------------------------------------------- */
/* TAB 2: MANAGE UNITS (PRICE, DESCRIPTION & PUBLISHED STATUS)                */
/* -------------------------------------------------------------------------- */
function ManageUnitsTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [editingId, setEditingId] = useState(null)
  const [draftPrice, setDraftPrice] = useState('3500')
  const [draftDescription, setDraftDescription] = useState('')

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const res = await api.patch(`/api/admin/units/${id}`, payload)
      return res.data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      queryClient.invalidateQueries({ queryKey: ['public-units'] })
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
      setEditingId(null)
      toast({
        title: `${data.unit.code} updated`,
        description: data.unit.is_active
          ? 'Published on Student Dashboard'
          : 'Hidden from Student Dashboard',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Update failed',
        description: err.response?.data?.error || err.message || 'Could not update unit.',
        variant: 'error',
      })
    },
  })

  if (unitsLoading) {
    return (
      <div className="rounded-2xl bg-white border border-[#EFEBE9] p-10 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#3E2723] mx-auto" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#6D4C41]">
          Edit unit descriptions or toggle Published visibility for ATP 100–108. Recordings are
          priced individually at <strong className="text-[#3E2723]">KES 100 / recording</strong>.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {units.map((unit) => {
          const Icon = getUnitIcon(unit.code)
          const isEditing = editingId === unit.id

          return (
            <div
              key={unit.id}
              className={`rounded-2xl bg-white border p-5 flex flex-col justify-between gap-4 shadow-2xs transition-colors ${
                unit.is_active ? 'border-[#EFEBE9]' : 'border-dashed border-[#D7CCC8] bg-[#FAF7F5]/60'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] flex items-center justify-center text-[#3E2723] shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-semibold text-[#8D6E63]">
                        {unit.code}
                      </span>
                      <h3 className="font-serif text-base font-bold text-[#3E2723] truncate">
                        {unit.title}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateMutation.mutate({
                        id: unit.id,
                        payload: { is_active: !unit.is_active },
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold cursor-pointer shrink-0 transition-colors ${
                      unit.is_active
                        ? 'bg-[#3E2723] text-white'
                        : 'bg-white border border-[#D7CCC8] text-[#8D6E63]'
                    }`}
                    title={unit.is_active ? 'Click to hide from students' : 'Click to publish to students'}
                  >
                    {unit.is_active ? (
                      <Eye className="h-3 w-3" />
                    ) : (
                      <EyeOff className="h-3 w-3" />
                    )}
                    <span>{unit.is_active ? 'Published' : 'Hidden'}</span>
                  </button>
                </div>

                {isEditing ? (
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">
                        Description (shown on Student Dashboard)
                      </label>
                      <textarea
                        rows={3}
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none resize-none leading-relaxed"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-[#6D4C41] line-clamp-2 leading-relaxed">
                      {unit.description}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-[#8D6E63]">
                      <span>{unit.lesson_count} lectures</span>
                      <span>{unit.enrolled_count} enrolled</span>
                    </div>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-[#EFEBE9] flex items-center justify-between gap-2">
                {isEditing ? (
                  <div className="w-full flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D7CCC8] bg-white px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#FAF7F5] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          id: unit.id,
                          payload: {
                            description: draftDescription.trim(),
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-[#3E2723] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2B1B17] cursor-pointer disabled:opacity-60"
                    >
                      <Save className="h-3 w-3" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                ) : (
                  <div className="w-full flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(unit.id)
                        setDraftDescription(unit.description || '')
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D7CCC8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit Unit</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* TAB 3: STUDENT ACCESS (GRANT & REVOKE BY EMAIL)                            */
/* -------------------------------------------------------------------------- */
function StudentAccessTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [emailInput, setEmailInput] = useState('')
  const [grantScope, setGrantScope] = useState('lesson') // 'lesson' | 'unit'
  const [selectedUnitId, setSelectedUnitId] = useState('')
  const [selectedLessonId, setSelectedLessonId] = useState('')
  const [unitSource, setUnitSource] = useState('unit') // 'unit' | 'live_class'
  const [includesRecordings, setIncludesRecordings] = useState(true)
  const [mpesaReference, setMpesaReference] = useState('')
  const [grantError, setGrantError] = useState('')
  const [search, setSearch] = useState('')

  const { data: students = [] } = useQuery({
    queryKey: ['admin-students'],
    queryFn: async () => {
      const res = await api.get('/api/admin/students')
      return res.data.students || []
    },
  })

  const { data: allLessons = [] } = useQuery({
    queryKey: ['admin-lessons'],
    queryFn: async () => {
      const res = await api.get('/api/admin/lessons')
      return res.data.lessons || []
    },
  })

  const {
    data: enrollments = [],
    isLoading,
    error: enrollmentsError,
  } = useQuery({
    queryKey: ['admin-enrollments'],
    queryFn: async () => {
      const res = await api.get('/api/admin/enrollments')
      return res.data.enrollments || []
    },
  })

  const effectiveUnitId = selectedUnitId || units[0]?.id || ''

  const unitLessons = useMemo(
    () =>
      allLessons
        .filter((l) => l.unit_id === effectiveUnitId)
        .sort(
          (a, b) =>
            (Number(a.week_number) || 1) - (Number(b.week_number) || 1) ||
            (a.sort_order || 0) - (b.sort_order || 0)
        ),
    [allLessons, effectiveUnitId]
  )

  const effectiveLessonId = unitLessons.some((l) => l.id === selectedLessonId)
    ? selectedLessonId
    : unitLessons[0]?.id || ''

  const invalidateAllAccess = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['admin-students'] })
    queryClient.invalidateQueries({ queryKey: ['admin-units'] })
    queryClient.invalidateQueries({ queryKey: ['units'] })
    queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
    queryClient.invalidateQueries({ queryKey: ['lesson-play'] })
  }

  const grantMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/admin/enrollments/grant', payload)
      return res.data
    },
    onSuccess: (data) => {
      setGrantError('')
      setMpesaReference('')
      invalidateAllAccess()
      toast({
        title: data.scope === 'lesson' ? 'Recording access granted' : 'Unit access granted',
        description: data.message,
        variant: 'success',
      })
    },
    onError: (err) => {
      const isDupRef =
        err.response?.status === 409 &&
        err.response?.data?.code === 'DUPLICATE_MPESA_REFERENCE'
      const msg = isDupRef
        ? 'Duplicate M-PESA reference: this code has already been claimed and cannot be reused.'
        : err.response?.data?.error || err.message || 'Check student email and selection.'
      setGrantError(msg)
      toast({
        title: isDupRef ? 'Duplicate M-PESA Reference' : 'Could not grant access',
        description: msg,
        variant: 'error',
      })
    },
  })

  const revokeMutation = useMutation({
    mutationFn: async (payload) => {
      if (payload.enrollmentId) {
        const res = await api.delete(`/api/admin/enrollments/${payload.enrollmentId}`)
        return res.data
      }
      const res = await api.post('/api/admin/enrollments/revoke', payload)
      return res.data
    },
    onSuccess: (data) => {
      invalidateAllAccess()
      toast({
        title: 'Access revoked',
        description: data.message,
        variant: 'info',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not revoke access',
        description: err.response?.data?.error || err.message || 'No matching active enrollment.',
        variant: 'error',
      })
    },
  })

  const matchingActiveEnrollment = useMemo(() => {
    const cleanEmail = emailInput.trim().toLowerCase()
    if (!cleanEmail) return null
    if (grantScope === 'lesson') {
      if (!effectiveLessonId) return null
      return enrollments.find(
        (e) =>
          e.scope === 'lesson' &&
          e.user_email.toLowerCase() === cleanEmail &&
          e.lesson_id === effectiveLessonId
      )
    }
    if (!effectiveUnitId) return null
    return enrollments.find(
      (e) =>
        (e.scope || 'unit') === 'unit' &&
        e.user_email.toLowerCase() === cleanEmail &&
        e.unit_id === effectiveUnitId
    )
  }, [enrollments, emailInput, grantScope, effectiveUnitId, effectiveLessonId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return enrollments
    return enrollments.filter(
      (e) =>
        e.user_full_name.toLowerCase().includes(q) ||
        e.user_email.toLowerCase().includes(q) ||
        e.unit_code.toLowerCase().includes(q) ||
        e.unit_title.toLowerCase().includes(q) ||
        (e.lesson_title || '').toLowerCase().includes(q)
    )
  }, [enrollments, search])

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Manual Grant / Revoke by Student Email */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!emailInput.trim()) return
          setGrantError('')
          const cleanRef = mpesaReference.trim()
          if (grantScope === 'lesson') {
            if (!effectiveLessonId) return
            grantMutation.mutate({
              email: emailInput.trim(),
              lesson_id: effectiveLessonId,
              duration_days: 180,
              ...(cleanRef ? { mpesa_reference: cleanRef } : {}),
            })
          } else {
            if (!effectiveUnitId) return
            grantMutation.mutate({
              email: emailInput.trim(),
              unit_id: effectiveUnitId,
              source: unitSource,
              includes_recordings: includesRecordings,
              duration_days: 180,
              ...(cleanRef ? { mpesa_reference: cleanRef } : {}),
            })
          }
        }}
        className="lg:col-span-5 rounded-3xl bg-white border border-[#EFEBE9] p-6 space-y-5 shadow-2xs"
      >
        <div>
          <h2 className="font-serif text-xl font-bold text-[#3E2723]">
            Grant or Revoke Access
          </h2>
          <p className="text-xs text-[#8D6E63] mt-0.5">
            Manually unlock a single KES 100 recording or a full ATP unit after M-PESA confirmation.
          </p>
        </div>

        {/* Access Scope Toggle */}
        <div className="grid grid-cols-2 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setGrantScope('lesson')}
            className={`rounded-full py-1.5 transition-colors cursor-pointer ${
              grantScope === 'lesson'
                ? 'bg-[#3E2723] text-white'
                : 'text-[#5D4037] hover:text-[#3E2723]'
            }`}
          >
            Single Recording (KES 100)
          </button>
          <button
            type="button"
            onClick={() => setGrantScope('unit')}
            className={`rounded-full py-1.5 transition-colors cursor-pointer ${
              grantScope === 'unit'
                ? 'bg-[#3E2723] text-white'
                : 'text-[#5D4037] hover:text-[#3E2723]'
            }`}
          >
            Full Unit Bundle
          </button>
        </div>

        {/* Registered Student Quick-Select Chips */}
        {students.length > 0 && (
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5D4037]">
              Registered Students
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {students.map((s) => {
                const active = emailInput.trim().toLowerCase() === s.email.toLowerCase()
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setEmailInput(s.email)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3E2723] text-white'
                        : 'bg-[#FAF7F5] border border-[#EFEBE9] text-[#5D4037] hover:border-[#D7CCC8]'
                    }`}
                  >
                    {s.full_name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Student Email Input */}
        <div>
          <label
            htmlFor="grant-student-email"
            className="block text-xs font-semibold text-[#5D4037] mb-1"
          >
            Student Email
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="grant-student-email"
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="student@kslstudent.ac.ke"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>
        </div>

        {/* ATP Unit Dropdown */}
        <div>
          <label htmlFor="grant-unit" className="block text-xs font-semibold text-[#5D4037] mb-1">
            ATP Unit
          </label>
          <select
            id="grant-unit"
            disabled={unitsLoading}
            value={effectiveUnitId}
            onChange={(e) => {
              setSelectedUnitId(e.target.value)
              setSelectedLessonId('')
            }}
            className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.title}
              </option>
            ))}
          </select>
        </div>

        {/* Specific Recording Selector or Unit Options */}
        {grantScope === 'lesson' ? (
          <div>
            <label
              htmlFor="grant-lesson"
              className="block text-xs font-semibold text-[#5D4037] mb-1"
            >
              Class Recording
            </label>
            <select
              id="grant-lesson"
              disabled={unitLessons.length === 0}
              value={effectiveLessonId}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none disabled:bg-[#FAF7F5]"
            >
              {unitLessons.length === 0 ? (
                <option value="">No recordings published in this unit yet</option>
              ) : (
                unitLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    Week {l.week_number || 1} — {l.title} (KES {Number(l.price_kes ?? 100)})
                  </option>
                ))
              )}
            </select>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-[#EFEBE9] bg-[#FAF7F5] p-3.5">
            <div>
              <label
                htmlFor="grant-unit-source"
                className="block text-[11px] font-semibold text-[#5D4037] mb-1"
              >
                Enrollment Type
              </label>
              <select
                id="grant-unit-source"
                value={unitSource}
                onChange={(e) => {
                  const val = e.target.value
                  setUnitSource(val)
                  if (val === 'unit') setIncludesRecordings(true)
                }}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3 py-2 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              >
                <option value="unit">Full Unit Bundle</option>
                <option value="live_class">Live Class Enrollment</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#5D4037] cursor-pointer">
              <input
                type="checkbox"
                checked={includesRecordings}
                onChange={(e) => setIncludesRecordings(e.target.checked)}
                className="rounded border-[#D7CCC8] accent-[#3E2723]"
              />
              <span className="font-medium">
                Include all recordings (<code className="font-mono text-[10px]">includes_recordings</code>)
              </span>
            </label>
          </div>
        )}

        {/* Optional M-PESA Reference */}
        <div>
          <label
            htmlFor="grant-mpesa-ref"
            className="block text-xs font-semibold text-[#5D4037] mb-1"
          >
            M-PESA Reference (Optional)
          </label>
          <div className="relative">
            <Hash className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="grant-mpesa-ref"
              type="text"
              value={mpesaReference}
              onChange={(e) => {
                setMpesaReference(e.target.value)
                if (grantError) setGrantError('')
              }}
              placeholder="e.g. SJ48ABC123 — blocks duplicate reuse"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-3.5 py-2.5 font-mono text-sm uppercase text-[#2B1B17] placeholder:normal-case placeholder:font-sans placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>
        </div>

        {grantError && (
          <div className="rounded-xl border border-red-300 bg-white px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{grantError}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="submit"
            disabled={
              grantMutation.isPending ||
              revokeMutation.isPending ||
              !effectiveUnitId ||
              (grantScope === 'lesson' && !effectiveLessonId)
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer"
          >
            {grantMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserCheck className="h-3.5 w-3.5" />
            )}
            <span>Grant Access</span>
          </button>

          <button
            type="button"
            disabled={
              !matchingActiveEnrollment ||
              revokeMutation.isPending ||
              grantMutation.isPending
            }
            onClick={() =>
              revokeMutation.mutate(
                grantScope === 'lesson'
                  ? { email: emailInput.trim(), lesson_id: effectiveLessonId }
                  : { email: emailInput.trim(), unit_id: effectiveUnitId }
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D7CCC8] bg-white px-4 py-3 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {revokeMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserMinus className="h-3.5 w-3.5" />
            )}
            <span>Revoke Access</span>
          </button>
        </div>
      </form>

      {/* Searchable Active Enrollments with One-Click Revoke */}
      <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
        <div className="p-5 border-b border-[#EFEBE9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-bold text-[#3E2723]">
            Active Enrollments{' '}
            <span className="font-mono text-xs font-normal text-[#8D6E63]">
              ({filtered.length})
            </span>
          </h2>

          <div className="relative w-full sm:w-56">
            <Search className="h-3.5 w-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, unit, recording…"
              className="w-full rounded-full border border-[#EFEBE9] bg-[#FAF7F5] pl-8.5 pr-3 py-1.5 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {enrollmentsError ? (
          <div className="p-6 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>
              {enrollmentsError.response?.data?.error ||
                enrollmentsError.message ||
                'Failed to load enrollments.'}
            </span>
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#3E2723] mx-auto" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8D6E63]">
            No matching enrollments found.
          </div>
        ) : (
          <div className="divide-y divide-[#EFEBE9] max-h-[30rem] overflow-y-auto">
            {filtered.map((item) => (
              <div
                key={`${item.scope || 'unit'}-${item.id}`}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF7F5]/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#3E2723] truncate">
                      {item.user_full_name}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        item.access_source === 'manual_admin'
                          ? 'bg-[#FAF7F5] border border-[#D7CCC8] text-[#5D4037]'
                          : 'bg-[#3E2723] text-white'
                      }`}
                    >
                      {item.access_source === 'manual_admin' ? 'Admin Grant' : 'M-PESA'}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#3E2723]">
                      {item.unit_code}
                    </span>
                    {item.scope === 'lesson' ? (
                      <span className="rounded-md bg-[#FAF7F5] border border-[#D7CCC8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5D4037]">
                        Week {item.week_number || 1} &bull; KES {Number(item.price_kes ?? 100)}
                      </span>
                    ) : (
                      <span className="rounded-md bg-[#3E2723]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3E2723]">
                        {item.source === 'live_class'
                          ? item.includes_recordings
                            ? 'Live Class + Recordings'
                            : 'Live Class Only'
                          : item.source === 'free_access'
                          ? 'Free Access'
                          : 'Full Unit'}
                      </span>
                    )}
                  </div>
                  {item.scope === 'lesson' && item.lesson_title && (
                    <p className="text-xs font-medium text-[#5D4037] truncate mt-0.5">
                      {item.lesson_title}
                    </p>
                  )}
                  <p className="text-[11px] text-[#8D6E63] truncate mt-0.5">
                    {item.user_email} &bull;{' '}
                    {item.expires_at
                      ? `Expires ${new Date(item.expires_at).toLocaleDateString('en-KE', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}`
                      : 'No expiry'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate({ enrollmentId: item.id })}
                  className="inline-flex items-center gap-1 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#3E2723] hover:text-white hover:border-[#3E2723] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  title={`Revoke ${item.unit_code} access for ${item.user_full_name}`}
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* TAB 4: ACCESS REQUESTS (OWEN QUEUE — FREE ACCESS REVIEW)                   */
/* -------------------------------------------------------------------------- */
function AccessRequestsTab() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('pending') // 'pending' | 'approved' | 'rejected' | 'all'
  const [durationById, setDurationById] = useState({})
  const [includeRecsById, setIncludeRecsById] = useState({})

  const {
    data: requests = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['admin-access-requests', statusFilter],
    queryFn: async () => {
      const res = await api.get('/api/admin/access-requests', {
        params: { status: statusFilter },
      })
      return res.data.requests || []
    },
  })

  const invalidateQueues = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-access-requests'] })
    queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['admin-units'] })
    queryClient.invalidateQueries({ queryKey: ['units'] })
    queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
    queryClient.invalidateQueries({ queryKey: ['lesson-play'] })
    queryClient.invalidateQueries({ queryKey: ['my-access-requests'] })
  }

  const approveMutation = useMutation({
    mutationFn: async ({ id, duration_days, includes_recordings }) => {
      const res = await api.post(`/api/admin/access-requests/${id}/approve`, {
        duration_days,
        includes_recordings,
      })
      return res.data
    },
    onSuccess: (data) => {
      invalidateQueues()
      toast({
        title: 'Request approved',
        description: data.message || 'Enrollment granted.',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Approval failed',
        description: err.response?.data?.error || err.message || 'Could not approve request.',
        variant: 'error',
      })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: async (id) => {
      const res = await api.post(`/api/admin/access-requests/${id}/reject`)
      return res.data
    },
    onSuccess: (data) => {
      invalidateQueues()
      toast({
        title: 'Request rejected',
        description: data.message || 'Request marked as rejected.',
        variant: 'info',
      })
    },
    onError: (err) => {
      toast({
        title: 'Rejection failed',
        description: err.response?.data?.error || err.message || 'Could not reject request.',
        variant: 'error',
      })
    },
  })

  const busy = approveMutation.isPending || rejectMutation.isPending

  return (
    <section className="rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
      <div className="px-6 py-4 border-b border-[#EFEBE9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#3E2723]">
            Access Requests (Owen Queue)
          </h2>
          <p className="text-xs text-[#8D6E63] mt-0.5">
            Review student free-access requests. Approving atomically grants the requested unit or recording enrollment.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-1 self-start">
          {[
            { id: 'pending', label: 'Pending' },
            { id: 'approved', label: 'Approved' },
            { id: 'rejected', label: 'Rejected' },
            { id: 'all', label: 'All' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === opt.id
                  ? 'bg-[#3E2723] text-white'
                  : 'text-[#5D4037] hover:text-[#3E2723]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="p-6 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span>
            {error.response?.data?.error || error.message || 'Failed to load access requests.'}
          </span>
        </div>
      ) : isLoading ? (
        <div className="p-10 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#3E2723] mx-auto" />
        </div>
      ) : requests.length === 0 ? (
        <div className="p-10 text-center space-y-1.5">
          <Inbox className="h-7 w-7 text-[#D7CCC8] mx-auto" />
          <p className="font-serif text-base font-bold text-[#3E2723]">
            No {statusFilter === 'all' ? '' : statusFilter} access requests
          </p>
          <p className="text-xs text-[#8D6E63]">
            Student fee-waiver and scholarship requests will appear here for review.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFEBE9]">
          {requests.map((req) => {
            const isRecording = Boolean(req.lesson_id)
            const durationDays = durationById[req.id] ?? 180
            const includesRecs = includeRecsById[req.id] ?? true

            return (
              <div
                key={req.id}
                className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF7F5]/60 transition-colors"
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#3E2723]">{req.user_full_name}</p>
                    <span className="font-mono text-[11px] text-[#8D6E63]">
                      {req.user_email}
                    </span>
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
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {req.unit_code && (
                      <span className="rounded-md bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {req.unit_code}
                      </span>
                    )}
                    {isRecording ? (
                      <span className="font-semibold text-[#3E2723]">
                        Week {req.week_number || 1} &bull; {req.lesson_title}
                        <span className="ml-1.5 font-mono text-[11px] text-[#8D6E63]">
                          (KES {Number(req.price_kes ?? 100).toLocaleString()})
                        </span>
                      </span>
                    ) : (
                      <span className="font-semibold text-[#3E2723]">
                        Full Unit: {req.unit_title}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#5D4037] bg-[#FAF7F5] border border-[#EFEBE9] rounded-xl px-3.5 py-2.5 leading-relaxed">
                    {req.reason}
                  </p>

                  <p className="text-[11px] text-[#8D6E63]">
                    Submitted{' '}
                    {new Date(req.created_at).toLocaleDateString('en-KE', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {req.reviewed_at && (
                      <>
                        {' '}
                        &bull; Reviewed{' '}
                        {new Date(req.reviewed_at).toLocaleDateString('en-KE', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {req.reviewed_by_name ? ` by ${req.reviewed_by_name}` : ''}
                      </>
                    )}
                  </p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <label className="inline-flex items-center gap-1.5 text-[#5D4037]">
                        <span>Days:</span>
                        <input
                          type="number"
                          min="1"
                          max="730"
                          value={durationDays}
                          onChange={(e) =>
                            setDurationById((prev) => ({
                              ...prev,
                              [req.id]: Math.max(1, Number(e.target.value) || 180),
                            }))
                          }
                          className="w-18 rounded-lg border border-[#D7CCC8] bg-white px-2 py-1 font-mono text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
                        />
                      </label>

                      {!isRecording && (
                        <label className="inline-flex items-center gap-1.5 text-[#5D4037] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includesRecs}
                            onChange={(e) =>
                              setIncludeRecsById((prev) => ({
                                ...prev,
                                [req.id]: e.target.checked,
                              }))
                            }
                            className="rounded border-[#D7CCC8] accent-[#3E2723]"
                          />
                          <span>Includes recordings</span>
                        </label>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          approveMutation.mutate({
                            id: req.id,
                            duration_days: Number(durationDays) || 180,
                            includes_recordings: includesRecs,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-50 cursor-pointer"
                      >
                        {approveMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>Approve</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => rejectMutation.mutate(req.id)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-white px-4 py-2 text-xs font-semibold text-[#5D4037] hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* TAB 5: HALL OF FAME (PREVIOUS COHORT PORTRAITS — SINGLE & BULK IMPORT)     */
/* -------------------------------------------------------------------------- */
function HallOfFameAdminTab() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [bulkMode, setBulkMode] = useState(false)
  const [bulkUrls, setBulkUrls] = useState('')
  const [name, setName] = useState('')
  const [imageUrl, setImageUrl] = useState('')

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-hall-of-fame'],
    queryFn: async () => {
      const res = await api.get('/api/admin/hall-of-fame')
      return res.data
    },
  })

  const entries = (data?.entries || []).filter((e) => e.entry_type === 'alumni')
  const migrationRequired = Boolean(data?.migration_required)

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/admin/hall-of-fame', payload)
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-of-fame'] })
      queryClient.invalidateQueries({ queryKey: ['public-hall-of-fame'] })
      toast({
        title: 'Published to Hall of Fame',
        description: 'Live on /hall-of-fame immediately.',
        variant: 'success',
      })
      setName('')
      setImageUrl('')
    },
    onError: (err) => {
      toast({
        title: 'Could not publish portrait',
        description: err.response?.data?.error || err.message,
        variant: 'error',
      })
    },
  })

  const bulkCreateMutation = useMutation({
    mutationFn: async (urls) => {
      let count = 0
      for (let i = 0; i < urls.length; i += 1) {
        const line = urls[i]
        const [rawUrl, rawName] = line.split('|').map((s) => s.trim())
        if (!rawUrl) continue
        await api.post('/api/admin/hall-of-fame', {
          entry_type: 'alumni',
          cohort_label: '2025 Bar Cohort',
          name: rawName || `Cohort Member ${String(i + 1).padStart(2, '0')}`,
          image_url: rawUrl,
          sort_order: i + 1,
        })
        count += 1
      }
      return count
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-of-fame'] })
      queryClient.invalidateQueries({ queryKey: ['public-hall-of-fame'] })
      setBulkUrls('')
      toast({
        title: `Published ${count} cohort portraits`,
        description: 'All portraits are now live on /hall-of-fame.',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Bulk upload failed',
        description: err.response?.data?.error || err.message,
        variant: 'error',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await api.delete(`/api/admin/hall-of-fame/${id}`)
      return res.data
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-of-fame'] })
      queryClient.invalidateQueries({ queryKey: ['public-hall-of-fame'] })
      toast({ title: 'Removed', description: res.message, variant: 'info' })
    },
    onError: (err) => {
      toast({
        title: 'Delete failed',
        description: err.response?.data?.error || err.message,
        variant: 'error',
      })
    },
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    if (bulkMode) {
      const urls = bulkUrls
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
      if (urls.length === 0) return
      bulkCreateMutation.mutate(urls)
      return
    }

    createMutation.mutate({
      entry_type: 'alumni',
      cohort_label: '2025 Bar Cohort',
      name: name.trim(),
      image_url: imageUrl.trim(),
    })
  }

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 rounded-3xl bg-white border border-[#EFEBE9] p-6 space-y-4 shadow-2xs"
      >
        <div>
          <h2 className="font-serif text-xl font-bold text-[#3E2723]">
            Add Cohort Portraits
          </h2>
          <p className="text-xs text-[#8D6E63] mt-0.5">
            Add previous cohort portraits (single or 30+ in bulk) to{' '}
            <Link to="/hall-of-fame" className="underline font-semibold text-[#3E2723]">
              /hall-of-fame
            </Link>
            .
          </p>
        </div>

        {migrationRequired && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            Run <code className="font-mono">api/migrations/004_hall_of_fame.sql</code> in Neon SQL
            Editor to save portraits to PostgreSQL.
          </div>
        )}

        <div className="grid grid-cols-2 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setBulkMode(false)}
            className={`rounded-full py-1.5 transition-colors cursor-pointer ${
              !bulkMode
                ? 'bg-[#3E2723] text-white'
                : 'text-[#5D4037] hover:text-[#3E2723]'
            }`}
          >
            Single Portrait
          </button>
          <button
            type="button"
            onClick={() => setBulkMode(true)}
            className={`rounded-full py-1.5 transition-colors cursor-pointer ${
              bulkMode
                ? 'bg-[#3E2723] text-white'
                : 'text-[#5D4037] hover:text-[#3E2723]'
            }`}
          >
            Bulk Add 30+ URLs
          </button>
        </div>

        {bulkMode ? (
          <div>
            <label className="block text-xs font-semibold text-[#5D4037] mb-1">
              Photo URLs (one per line, optional <code className="font-mono">| Student Name</code>)
            </label>
            <textarea
              rows={8}
              required
              value={bulkUrls}
              onChange={(e) => setBulkUrls(e.target.value)}
              placeholder={`https://.../photo1.jpg | Faith Mwangi\nhttps://.../photo2.jpg | Brian Otieno\n/images/cohort/photo3.jpg | Amina Mohamed`}
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 font-mono text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none resize-none leading-relaxed"
            />
            <p className="mt-1 text-[11px] text-[#8D6E63]">
              Tip: You can also drop image files directly into{' '}
              <code className="font-mono text-[#5D4037]">web/src/assets/cohort/</code> and they
              auto-appear in the moving carousel.
            </p>
          </div>
        ) : (
          <>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Student Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Faith Wanjiku Mwangi"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Photo URL
              </label>
              <div className="relative">
                <ImageIcon className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... or /images/cohort/photo.jpg"
                  className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-3.5 py-2 text-xs text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
                />
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={createMutation.isPending || bulkCreateMutation.isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer"
        >
          {createMutation.isPending || bulkCreateMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Award className="h-3.5 w-3.5" />
          )}
          <span>{bulkMode ? 'Publish Bulk Portraits' : 'Publish Portrait'}</span>
        </button>
      </form>

      <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
        <div className="p-5 border-b border-[#EFEBE9] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#3E2723]">
              Published Cohort Portraits ({entries.length})
            </h2>
            <p className="text-xs text-[#8D6E63]">
              Portraits added here or dropped into{' '}
              <code className="font-mono">web/src/assets/cohort/</code> appear in the moving
              carousel.
            </p>
          </div>
          <Link
            to="/hall-of-fame"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-[#FAF7F5] px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFEBE9]"
          >
            <span>Open Page</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        {error ? (
          <div className="p-6 text-xs text-red-800">{error.message}</div>
        ) : isLoading ? (
          <div className="p-8 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#3E2723] mx-auto" />
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8D6E63]">
            No custom portraits published yet. Use Bulk Add 30+ URLs on the left or drop your images
            into <code className="font-mono text-[#5D4037]">web/src/assets/cohort/</code>.
          </div>
        ) : (
          <div className="divide-y divide-[#EFEBE9] max-h-[34rem] overflow-y-auto">
            {entries.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF7F5]/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.image_url && (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="h-10 w-10 rounded-xl object-cover object-top border border-[#EFEBE9] shrink-0"
                    />
                  )}
                  <p className="text-sm font-semibold text-[#3E2723] truncate">
                    {item.name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(item.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#3E2723] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
