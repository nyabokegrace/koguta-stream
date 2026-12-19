import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  UploadCloud,
  BookOpen,
  UserCheck,
  UserMinus,
  FileVideo,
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
  Sparkles,
  Trash2,
  Mail,
  Gauge,
  Radio,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { getUnitIcon } from '../components/AcademyGraphics'
import { useToast } from '../context/ToastContext'
import api, { registerSessionVideoBlob } from '../lib/api'
import { DEFAULT_STUDENT_ID, formatDuration } from '../data/mockData'

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const val = bytes / 1024 ** i
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`
}

const UPLOAD_STEPS = [
  { key: 'init', label: 'Initializing Bunny Stream slot...', min: 0, max: 14 },
  { key: 'chunks', label: 'Uploading chunks...', min: 15, max: 84 },
  { key: 'hls', label: 'Encoding adaptive HLS...', min: 85, max: 99 },
  { key: 'done', label: 'Published!', min: 100, max: 100 },
]

function getUploadStepLabel(progress, uploadState) {
  if (uploadState === 'done' || progress >= 100) return 'Published!'
  if (progress < 15) return 'Initializing Bunny Stream slot...'
  if (progress < 85) return 'Uploading chunks...'
  return 'Encoding adaptive HLS...'
}

export default function AdminPortalPage() {
  const [activeTab, setActiveTab] = useState('upload')

  const { data: units = [], isLoading: unitsLoading } = useQuery({
    queryKey: ['admin-units'],
    queryFn: async () => {
      const res = await api.get('/api/admin/units')
      return res.data.units || []
    },
  })

  const totalLessons = units.reduce((sum, u) => sum + (u.lesson_count || 0), 0)
  const totalEnrolled = units.reduce((sum, u) => sum + (u.enrolled_count || 0), 0)

  return (
    <AppShell>
      <div className="w-full px-5 sm:px-8 lg:px-10 py-7 space-y-6">
        {/* Clean Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#EFEBE9]">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#8D6E63]">
              Adv. Siwolo Koguta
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

            <div className="inline-flex rounded-full border border-[#EFEBE9] bg-white p-1">
              {[
                { id: 'upload', label: 'Upload Recording', icon: UploadCloud },
                { id: 'units', label: 'Manage Units', icon: BookOpen },
                { id: 'access', label: 'Student Access', icon: UserCheck },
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
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {activeTab === 'upload' && (
          <UploadRecordingTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'units' && (
          <ManageUnitsTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'access' && (
          <StudentAccessTab units={units} unitsLoading={unitsLoading} />
        )}
      </div>
    </AppShell>
  )
}

/* -------------------------------------------------------------------------- */
/* TAB 1: UPLOAD CLASS RECORDING + RECENT UPLOADS                             */
/* -------------------------------------------------------------------------- */
function UploadRecordingTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const fileInputRef = useRef(null)
  const timerRef = useRef(null)

  const [unitId, setUnitId] = useState('')
  const [title, setTitle] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('45')
  const [notesPdfUrl, setNotesPdfUrl] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)

  const [uploadState, setUploadState] = useState('idle') // 'idle' | 'uploading' | 'done'
  const [progress, setProgress] = useState(0)
  const [speedMbps, setSpeedMbps] = useState(0)
  const [publishedLesson, setPublishedLesson] = useState(null)

  const { data: recentLessons = [], isLoading: lessonsLoading } = useQuery({
    queryKey: ['admin-lessons'],
    queryFn: async () => {
      const res = await api.get('/api/admin/lessons')
      return res.data.lessons || []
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
        setUploadState('idle')
        setProgress(0)
      }
      queryClient.invalidateQueries({ queryKey: ['admin-lessons'] })
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      queryClient.invalidateQueries({ queryKey: ['public-units'] })
      queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
      toast({
        title: 'Recording deleted',
        description: data.message,
        variant: 'info',
      })
    },
  })

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const effectiveUnitId = unitId || units[0]?.id || ''

  const handleFileSelect = (selected) => {
    if (!selected) return
    const nameLower = (selected.name || '').toLowerCase()
    const validExt = /\.(mp4|webm|mov|m4v|ogg)$/i.test(nameLower)
    if (selected.type && !selected.type.startsWith('video/') && !validExt) {
      toast({
        title: 'Unsupported file format',
        description: 'Please select an .mp4 or .webm video file.',
        variant: 'error',
      })
      return
    }
    setFile(selected)
    if (!title.trim()) {
      setTitle(selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '))
    }
    if (!notesPdfUrl.trim()) {
      const selectedUnit = units.find((u) => u.id === effectiveUnitId) || units[0]
      const slug = (selectedUnit?.code || 'ATP100').replace(/\s+/g, '')
      setNotesPdfUrl(`${slug}-Revision-Notes.pdf`)
    }
    // Attempt to read real video duration in browser
    try {
      const probeUrl = URL.createObjectURL(selected)
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) {
          setDurationMinutes(String(Math.max(1, Math.round(video.duration / 60))))
        }
        URL.revokeObjectURL(probeUrl)
      }
      video.onerror = () => URL.revokeObjectURL(probeUrl)
      video.src = probeUrl
    } catch {
      // ignore metadata probe errors
    }
    setUploadState('idle')
    setProgress(0)
    setSpeedMbps(0)
    setPublishedLesson(null)
  }

  const handleUseSample = () => {
    const selectedUnit = units.find((u) => u.id === effectiveUnitId) || units[0]
    const codeSlug = (selectedUnit?.code || 'ATP100').replace(/\s+/g, '')
    setFile({
      name: `${codeSlug}-Revision-Class-HD.mp4`,
      size: 184_500_000,
      isSample: true,
    })
    if (!title.trim()) setTitle('Bar Exam Problem Questions & Drafting Clinic')
    if (!notesPdfUrl.trim()) setNotesPdfUrl(`${codeSlug}-Drafting-Clinic-Notes.pdf`)
    setUploadState('idle')
    setProgress(0)
    setSpeedMbps(0)
    setPublishedLesson(null)
  }

  const cancelUpload = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setUploadState('idle')
    setProgress(0)
    setSpeedMbps(0)
  }

  const handleStartUpload = (e) => {
    e.preventDefault()
    if (!effectiveUnitId || !title.trim() || !file) {
      toast({
        title: 'Missing lecture details',
        description: 'Select an .mp4/.webm video file and enter a lecture title.',
        variant: 'error',
      })
      return
    }

    const fileToUpload = file
    const unitToPublish = effectiveUnitId
    const titleToPublish = title.trim()
    const notesToPublish = notesPdfUrl.trim()
    const descToPublish = description.trim()
    const minsToPublish = Number(durationMinutes) || 45

    setUploadState('uploading')
    setProgress(4)
    setSpeedMbps(0)
    setPublishedLesson(null)

    let current = 4
    timerRef.current = setInterval(async () => {
      if (current < 15) {
        current = Math.min(16, current + 6)
        setSpeedMbps(0)
      } else if (current < 85) {
        const step = 9 + Math.random() * 8
        current = Math.min(86, current + step)
        setSpeedMbps(Number((14.2 + Math.random() * 9.5).toFixed(1)))
      } else {
        current = Math.min(100, current + 7)
        setSpeedMbps(0)
      }
      setProgress(Math.round(current))

      if (current >= 100) {
        clearInterval(timerRef.current)
        timerRef.current = null
        try {
          const res = await api.post('/api/admin/lessons', {
            unit_id: unitToPublish,
            title: titleToPublish,
            description: descToPublish || undefined,
            notes_pdf_url: notesToPublish,
            duration_minutes: minsToPublish,
            had_local_file: Boolean(fileToUpload && !fileToUpload.isSample),
            original_filename: fileToUpload.name,
            file_size_bytes: fileToUpload.size,
          })

          const newLesson = res.data.lesson
          let blobUrl = null
          if (fileToUpload && !fileToUpload.isSample) {
            blobUrl = registerSessionVideoBlob(newLesson.id, fileToUpload)
          }

          setPublishedLesson({
            ...newLesson,
            unit_code: res.data.unit_code,
            unit_title: res.data.unit_title,
            has_local_blob: Boolean(blobUrl),
          })
          setUploadState('done')
          setProgress(100)

          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['admin-lessons'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-units'] }),
            queryClient.invalidateQueries({ queryKey: ['units'] }),
            queryClient.invalidateQueries({ queryKey: ['public-units'] }),
            queryClient.invalidateQueries({ queryKey: ['unit-lessons'] }),
          ])

          toast({
            title: `Published to ${res.data.unit_code}`,
            description: `"${newLesson.title}" is now live in the student syllabus.`,
            variant: 'success',
          })

          setTitle('')
          setDescription('')
          setNotesPdfUrl('')
          setFile(null)
          if (fileInputRef.current) fileInputRef.current.value = ''
        } catch {
          setUploadState('idle')
          setProgress(0)
          toast({ title: 'Upload failed', variant: 'error' })
        }
      }
    }, 220)
  }

  const uploadedBytes = file ? Math.round((file.size * Math.min(progress, 85)) / 85) : 0
  const currentStepLabel = getUploadStepLabel(progress, uploadState)

  // Show user-uploaded recordings first, plus latest catalog recordings (top 8 total)
  const displayedRecent = useMemo(() => {
    const uploaded = recentLessons.filter((l) => l.is_uploaded)
    const seeded = recentLessons.filter((l) => !l.is_uploaded).slice(0, Math.max(0, 6 - uploaded.length))
    return [...uploaded, ...seeded]
  }, [recentLessons])

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Upload Form */}
        <form
          onSubmit={handleStartUpload}
          className="lg:col-span-8 rounded-3xl bg-white border border-[#EFEBE9] p-6 sm:p-7 space-y-5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#3E2723]">
                Upload Class Recording
              </h2>
              <p className="text-xs text-[#8D6E63] mt-0.5">
                Select a real .mp4 or .webm file for instant local playback in the Student Player.
              </p>
            </div>
            <button
              type="button"
              disabled={uploadState === 'uploading'}
              onClick={handleUseSample}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-[#FAF7F5] px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFEBE9] cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C59B6D]" />
              <span>Use Sample Video</span>
            </button>
          </div>

          {/* Video Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              handleFileSelect(e.dataTransfer.files?.[0])
            }}
            onClick={() => uploadState !== 'uploading' && fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
              uploadState === 'uploading' ? 'cursor-default' : 'cursor-pointer'
            } ${
              dragging
                ? 'border-[#3E2723] bg-[#FAF7F5]'
                : file
                ? 'border-[#5D4037] bg-[#FAF7F5]/70'
                : 'border-[#D7CCC8] bg-[#FAF7F5]/40 hover:border-[#8D6E63]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp4,.webm,.mov,video/mp4,video/webm,video/*"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
              className="hidden"
            />

            {file ? (
              <div className="flex flex-col items-center gap-2">
                <div className="h-11 w-11 rounded-2xl bg-[#3E2723] text-white flex items-center justify-center">
                  <FileVideo className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-[#3E2723] break-all">{file.name}</p>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white border border-[#EFEBE9] px-3 py-0.5 font-mono text-[11px] font-semibold text-[#5D4037]">
                    {formatBytes(file.size)}
                  </span>
                  <span className="rounded-full bg-[#3E2723]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#3E2723]">
                    {file.isSample ? 'Sample Stream' : 'Real Local Video (blob:)'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="h-11 w-11 rounded-2xl bg-white border border-[#EFEBE9] text-[#5D4037] flex items-center justify-center shadow-2xs">
                  <UploadCloud className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-[#3E2723]">
                  Drop a class recording here or click to browse
                </p>
                <p className="font-mono text-[11px] text-[#8D6E63]">
                  MP4 &bull; WebM &bull; Chunked TUS Upload
                </p>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="upload-unit" className="block text-xs font-semibold text-[#5D4037] mb-1">
                KSL ATP Unit (ATP 100–108)
              </label>
              <select
                id="upload-unit"
                disabled={unitsLoading || uploadState === 'uploading'}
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

            <div>
              <label htmlFor="upload-duration" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Duration (min)
              </label>
              <input
                id="upload-duration"
                type="number"
                min="1"
                max="240"
                disabled={uploadState === 'uploading'}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 font-mono text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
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
                disabled={uploadState === 'uploading'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Interlocutory Injunctions & Order 40"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="upload-pdf" className="block text-xs font-semibold text-[#5D4037] mb-1">
                PDF Revision Notes (Link or Filename)
              </label>
              <div className="relative">
                <FileText className="h-4 w-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="upload-pdf"
                  type="text"
                  disabled={uploadState === 'uploading'}
                  value={notesPdfUrl}
                  onChange={(e) => setNotesPdfUrl(e.target.value)}
                  placeholder="ATP100-Injunctions-Notes.pdf or https://..."
                  className="w-full rounded-xl border border-[#D7CCC8] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="upload-desc" className="block text-xs font-semibold text-[#5D4037] mb-1">
              Lecture Summary (Optional)
            </label>
            <input
              id="upload-desc"
              type="text"
              disabled={uploadState === 'uploading'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key topics, statutes, and Bar exam drafting pointers covered in this class"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

          {/* Chunked TUS Upload Progress Bar + Status Steps */}
          {(uploadState === 'uploading' || uploadState === 'done') && (
            <div className="rounded-2xl bg-[#FAF7F5] border border-[#D7CCC8] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-[#3E2723]">
                  {uploadState === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#3E2723]" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-[#3E2723]" />
                  )}
                  <span>{currentStepLabel}</span>
                </span>
                <div className="flex items-center gap-3 font-mono text-[11px]">
                  {uploadState === 'uploading' && speedMbps > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#5D4037]">
                      <Gauge className="h-3.5 w-3.5 text-[#C59B6D]" />
                      {speedMbps} MB/s
                    </span>
                  )}
                  <span className="font-bold text-[#3E2723]">{progress}%</span>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-[#EFEBE9] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3E2723] transition-all duration-200 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* 4 Pipeline Steps */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {UPLOAD_STEPS.map((step) => {
                  const isCompleted = progress > step.max || (step.key === 'done' && uploadState === 'done')
                  const isCurrent =
                    uploadState === 'uploading' &&
                    progress >= step.min &&
                    progress <= step.max
                  return (
                    <div
                      key={step.key}
                      className={`rounded-xl px-2.5 py-1.5 text-[10px] font-medium border transition-colors ${
                        isCompleted
                          ? 'bg-[#3E2723] text-white border-[#3E2723]'
                          : isCurrent
                          ? 'bg-white text-[#3E2723] border-[#3E2723] font-semibold'
                          : 'bg-white/60 text-[#8D6E63] border-[#EFEBE9]'
                      }`}
                    >
                      {step.label}
                    </div>
                  )
                })}
              </div>

              {uploadState === 'uploading' && (
                <div className="flex items-center justify-between font-mono text-[10px] text-[#8D6E63]">
                  <span>
                    TUS Chunk Transfer: {formatBytes(uploadedBytes)} / {formatBytes(file?.size || 0)}
                  </span>
                  <button
                    type="button"
                    onClick={cancelUpload}
                    className="font-sans font-semibold text-[#5D4037] hover:text-[#3E2723] cursor-pointer"
                  >
                    Cancel Upload
                  </button>
                </div>
              )}
            </div>
          )}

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
                Appends directly to the selected ATP unit syllabus.
              </span>
            )}

            <button
              type="submit"
              disabled={uploadState === 'uploading'}
              className="inline-flex items-center gap-2 rounded-full bg-[#3E2723] px-6 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] disabled:opacity-60 cursor-pointer ml-auto"
            >
              <UploadCloud className="h-4 w-4" />
              <span>
                {uploadState === 'uploading'
                  ? `Uploading ${progress}%`
                  : 'Upload & Publish Lecture'}
              </span>
            </button>
          </div>
        </form>

        {/* Right Live Publish Confirmation / Studio Preview */}
        <div className="lg:col-span-4 space-y-4">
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
                  {publishedLesson.has_local_blob
                    ? 'Playing your local video directly from browser memory (blob:).'
                    : 'Attached to syllabus with adaptive HLS stream ready.'}
                </p>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1 text-[11px] text-[#D7CCC8]">
                <div className="flex items-center justify-between">
                  <span className="text-[#A1887F]">Unit</span>
                  <span className="font-semibold text-white">
                    {publishedLesson.unit_code} • {publishedLesson.unit_title}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1887F]">PDF Notes</span>
                  <span className="font-mono text-white truncate max-w-[160px]">
                    {publishedLesson.notes_pdf_url}
                  </span>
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
                  Cross-View Syllabus Sync
                </p>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  Upload any local <code className="font-mono text-[#3E2723]">.mp4</code> or{' '}
                  <code className="font-mono text-[#3E2723]">.webm</code> file to test live playback
                  with the moving Student Watermark inside the Course Player immediately.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Uploads List with Preview & Delete Actions */}
      <section className="rounded-3xl bg-white border border-[#EFEBE9] overflow-hidden shadow-2xs">
        <div className="px-6 py-4 border-b border-[#EFEBE9] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#3E2723]">
              Recent Uploads &amp; Published Lectures
            </h3>
            <p className="text-xs text-[#8D6E63]">
              Preview any lecture in the Student Player or remove recordings from a unit syllabus.
            </p>
          </div>
          <span className="rounded-full bg-[#FAF7F5] border border-[#EFEBE9] px-3 py-1 font-mono text-xs font-semibold text-[#5D4037]">
            {recentLessons.length} total
          </span>
        </div>

        {lessonsLoading ? (
          <div className="p-8 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#3E2723] mx-auto" />
          </div>
        ) : displayedRecent.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8D6E63]">
            No lectures uploaded yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EFEBE9]">
            {displayedRecent.map((lesson) => (
              <div
                key={lesson.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF7F5]/60 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#3E2723] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {lesson.unit_code}
                    </span>
                    <p className="text-sm font-semibold text-[#3E2723] truncate">
                      {lesson.title}
                    </p>
                    {lesson.has_local_blob ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C59B6D]/20 px-2 py-0.5 text-[10px] font-semibold text-[#3E2723]">
                        <Radio className="h-2.5 w-2.5 text-[#3E2723]" />
                        <span>Local Video</span>
                      </span>
                    ) : lesson.is_uploaded ? (
                      <span className="rounded-full bg-[#FAF7F5] border border-[#D7CCC8] px-2 py-0.5 text-[10px] font-semibold text-[#5D4037]">
                        Uploaded
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8D6E63]">
                    <span>{lesson.unit_title}</span>
                    <span>&bull;</span>
                    <span className="font-mono">{formatDuration(lesson.duration_seconds)}</span>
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
      </section>
    </div>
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
        description: `KES ${Number(data.unit.price_kes).toLocaleString()} • ${
          data.unit.is_active ? 'Published on Student Dashboard' : 'Hidden from Student Dashboard'
        }`,
        variant: 'success',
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
          Edit KES pricing, unit descriptions, or toggle Published visibility for ATP 100–108. Changes reflect immediately on the Student Dashboard.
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
                        Price (KES)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={draftPrice}
                        onChange={(e) => setDraftPrice(e.target.value)}
                        className="w-full rounded-xl border border-[#3E2723] bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#3E2723] focus:outline-none"
                      />
                    </div>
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
                            price_kes: Number(draftPrice),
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
                  <>
                    <span className="font-mono text-sm font-bold text-[#3E2723]">
                      KES {Number(unit.price_kes).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(unit.id)
                        setDraftPrice(String(unit.price_kes))
                        setDraftDescription(unit.description || '')
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D7CCC8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F5] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit Unit</span>
                    </button>
                  </>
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
  const [selectedUnitId, setSelectedUnitId] = useState('')
  const [search, setSearch] = useState('')

  const { data: students = [] } = useQuery({
    queryKey: ['admin-students'],
    queryFn: async () => {
      const res = await api.get('/api/admin/students')
      return res.data.students || []
    },
  })

  const { data: enrollments = [], isLoading } = useQuery({
    queryKey: ['admin-enrollments'],
    queryFn: async () => {
      const res = await api.get('/api/admin/enrollments')
      return res.data.enrollments || []
    },
  })

  // Initialize email input to default demo student (Wanjiku) once students load
  useEffect(() => {
    if (!emailInput && students.length > 0) {
      const demoStudent =
        students.find((s) => s.id === DEFAULT_STUDENT_ID) || students[0]
      if (demoStudent) setEmailInput(demoStudent.email)
    }
  }, [students, emailInput])

  const effectiveUnitId = selectedUnitId || units[0]?.id || ''

  const invalidateAllAccess = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['admin-students'] })
    queryClient.invalidateQueries({ queryKey: ['admin-units'] })
    queryClient.invalidateQueries({ queryKey: ['units'] })
    queryClient.invalidateQueries({ queryKey: ['unit-lessons'] })
  }

  const grantMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/admin/enrollments/grant', payload)
      return res.data
    },
    onSuccess: (data) => {
      invalidateAllAccess()
      toast({
        title: 'Unit access granted',
        description: data.message,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not grant access',
        description: err.response?.data?.error || 'Check student email and unit.',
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
        title: 'Unit access revoked',
        description: data.message,
        variant: 'info',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not revoke access',
        description: err.response?.data?.error || 'No matching active enrollment.',
        variant: 'error',
      })
    },
  })

  const matchingActiveEnrollment = useMemo(() => {
    const cleanEmail = emailInput.trim().toLowerCase()
    if (!cleanEmail || !effectiveUnitId) return null
    return enrollments.find(
      (e) =>
        e.user_email.toLowerCase() === cleanEmail &&
        e.unit_id === effectiveUnitId
    )
  }, [enrollments, emailInput, effectiveUnitId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return enrollments
    return enrollments.filter(
      (e) =>
        e.user_full_name.toLowerCase().includes(q) ||
        e.user_email.toLowerCase().includes(q) ||
        e.unit_code.toLowerCase().includes(q) ||
        e.unit_title.toLowerCase().includes(q)
    )
  }, [enrollments, search])

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Manual Grant / Revoke by Student Email */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!emailInput.trim() || !effectiveUnitId) return
          grantMutation.mutate({
            email: emailInput.trim(),
            unit_id: effectiveUnitId,
            duration_days: 180,
          })
        }}
        className="lg:col-span-5 rounded-3xl bg-white border border-[#EFEBE9] p-6 space-y-5 shadow-2xs"
      >
        <div>
          <h2 className="font-serif text-xl font-bold text-[#3E2723]">
            Grant or Revoke Access
          </h2>
          <p className="text-xs text-[#8D6E63] mt-0.5">
            Changes for Wanjiku Mwangi reflect immediately when you switch to Student View.
          </p>
        </div>

        {/* Quick-Select Student Chips */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#5D4037]">
            Quick-Select Student
          </span>
          <div className="flex flex-wrap gap-1.5">
            {students.map((s) => {
              const active = emailInput.trim().toLowerCase() === s.email.toLowerCase()
              const isDemo = s.id === DEFAULT_STUDENT_ID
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
                  {isDemo && (
                    <span
                      className={`ml-1.5 text-[10px] ${
                        active ? 'text-[#C59B6D]' : 'text-[#8D6E63]'
                      }`}
                    >
                      (Demo)
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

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
              placeholder="wanjiku.mwangi@kslstudent.ac.ke"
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
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="submit"
            disabled={grantMutation.isPending || revokeMutation.isPending}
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
              revokeMutation.mutate({
                email: emailInput.trim(),
                unit_id: effectiveUnitId,
              })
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
              placeholder="Search student or unit…"
              className="w-full rounded-full border border-[#EFEBE9] bg-[#FAF7F5] pl-8.5 pr-3 py-1.5 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {isLoading ? (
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
                key={item.id}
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
                  </div>
                  <p className="text-[11px] text-[#8D6E63] truncate mt-0.5">
                    {item.user_email} &bull; Expires{' '}
                    {new Date(item.expires_at).toLocaleDateString('en-KE', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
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
