import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as tus from 'tus-js-client'
import {
  UploadCloud,
  BookOpen,
  UserCheck,
  FileVideo,
  CheckCircle2,
  Loader2,
  Pencil,
  Save,
  X,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'

export default function AdminPortalPage() {
  const [activeTab, setActiveTab] = useState('upload')

  const { data: unitsData, isLoading: unitsLoading } = useQuery({
    queryKey: ['admin-units'],
    queryFn: async () => {
      const res = await api.get('/api/admin/units')
      return res.data.units || []
    },
  })

  const units = unitsData || []

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EFEBE9]">
          <div>
            <h1 className="text-2xl font-bold text-[#3E2723]">Admin</h1>
            <p className="text-xs text-[#8D6E63] mt-0.5">
              Lectures, units &amp; student access
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#D7CCC8] bg-white p-0.5 self-start">
            {[
              { id: 'upload', label: 'Upload', icon: UploadCloud },
              { id: 'units', label: 'Units', icon: BookOpen },
              { id: 'grant', label: 'Grant Access', icon: UserCheck },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#4E342E] text-white'
                      : 'text-[#6D4C41] hover:text-[#3E2723]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </header>

        {activeTab === 'upload' && (
          <UploadLectureTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'units' && (
          <ManageUnitsTab units={units} unitsLoading={unitsLoading} />
        )}
        {activeTab === 'grant' && (
          <GrantAccessTab units={units} unitsLoading={unitsLoading} />
        )}
      </div>
    </AppShell>
  )
}

function UploadLectureTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const fileInputRef = useRef(null)
  const uploadInstanceRef = useRef(null)

  const [unitId, setUnitId] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [notesPdfUrl, setNotesPdfUrl] = useState('')
  const [sortOrder, setSortOrder] = useState('')
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [bytesStats, setBytesStats] = useState({ uploaded: 0, total: 0 })
  const [uploadState, setUploadState] = useState('idle')
  const [errorMsg, setErrorMsg] = useState('')

  const handleFileSelect = (selected) => {
    if (!selected) return
    if (!selected.type.startsWith('video/')) {
      toast({ title: 'Select a video file', variant: 'error' })
      return
    }
    setFile(selected)
    setUploadState('idle')
    setProgress(0)
    setErrorMsg('')
  }

  const cancelUpload = () => {
    if (uploadInstanceRef.current) {
      uploadInstanceRef.current.abort()
      uploadInstanceRef.current = null
    }
    setUploading(false)
    setUploadState('idle')
    setProgress(0)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!unitId || !file) return

    setErrorMsg('')
    setUploading(true)
    setUploadState('initializing')
    setProgress(0)

    try {
      const initRes = await api.post('/api/admin/videos/init', {
        unit_id: unitId,
        title: title.trim(),
        description: description.trim(),
        notes_pdf_url: notesPdfUrl.trim(),
        sort_order: sortOrder ? Number(sortOrder) : 0,
      })

      const { tus: tusCreds } = initRes.data
      setUploadState('uploading')

      const upload = new tus.Upload(file, {
        endpoint: tusCreds.endpoint || 'https://video.bunnycdn.com/tusupload',
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: {
          AuthorizationSignature: tusCreds.authorization_signature,
          AuthorizationExpire: String(tusCreds.expiration_time),
          VideoId: tusCreds.video_id,
          LibraryId: String(tusCreds.library_id),
        },
        metadata: {
          filetype: file.type || 'video/mp4',
          title: title.trim(),
        },
        onError: (err) => {
          setUploading(false)
          setUploadState('error')
          setErrorMsg(err.message || 'Upload failed.')
        },
        onProgress: (bytesUploaded, bytesTotal) => {
          const pct = bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0
          setProgress(pct)
          setBytesStats({ uploaded: bytesUploaded, total: bytesTotal })
        },
        onSuccess: () => {
          setUploading(false)
          setUploadState('done')
          setProgress(100)
          uploadInstanceRef.current = null
          queryClient.invalidateQueries({ queryKey: ['admin-units'] })
          toast({
            title: 'Lecture uploaded',
            description: 'Bunny Stream is processing the video.',
            variant: 'success',
          })
          setTitle('')
          setDescription('')
          setNotesPdfUrl('')
          setSortOrder('')
          setFile(null)
        },
      })

      uploadInstanceRef.current = upload
      upload.start()
    } catch (err) {
      setUploading(false)
      setUploadState('error')
      setErrorMsg(err.response?.data?.error || 'Could not initialize upload.')
    }
  }

  const formatMB = (b) => (b / (1024 * 1024)).toFixed(1)

  return (
    <div className="rounded-xl bg-white border border-[#D7CCC8] p-6 space-y-5">
      {errorMsg && (
        <div className="rounded-lg border border-[#4E342E] bg-[#EFEBE9] px-3.5 py-2.5 text-xs text-[#3E2723]">
          {errorMsg}
        </div>
      )}

      {uploadState === 'done' && (
        <div className="flex items-center gap-2 rounded-lg border border-[#4E342E] bg-[#EFEBE9] px-3.5 py-2.5 text-xs font-medium text-[#3E2723]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Upload complete. Video is encoding on Bunny Stream.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1">
              Unit *
            </label>
            <select
              required
              disabled={uploading || unitsLoading}
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-lg border border-[#D7CCC8] bg-white px-3 py-2 text-sm text-[#2B1B17] focus:border-[#4E342E] focus:outline-none"
            >
              <option value="">Select unit...</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1">
              Lecture Title *
            </label>
            <input
              type="text"
              required
              disabled={uploading}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Week 1: Plaints & Defences"
              className="w-full rounded-lg border border-[#D7CCC8] bg-white px-3 py-2 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#4E342E] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#4E342E] mb-1">
              PDF Notes URL (Optional)
            </label>
            <input
              type="url"
              disabled={uploading}
              value={notesPdfUrl}
              onChange={(e) => setNotesPdfUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-[#D7CCC8] bg-white px-3 py-2 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#4E342E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1">
              Order
            </label>
            <input
              type="number"
              min={1}
              disabled={uploading}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              placeholder="Auto"
              className="w-full rounded-lg border border-[#D7CCC8] bg-white px-3 py-2 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#4E342E] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4E342E] mb-1">
            Short Note (Optional)
          </label>
          <input
            type="text"
            disabled={uploading}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Key topics covered"
            className="w-full rounded-lg border border-[#D7CCC8] bg-white px-3 py-2 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#4E342E] focus:outline-none"
          />
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (!uploading) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            handleFileSelect(e.dataTransfer.files?.[0])
          }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors cursor-pointer ${
            dragging || file
              ? 'border-[#4E342E] bg-[#F8F6F5]'
              : 'border-[#D7CCC8] bg-white hover:border-[#6D4C41]'
          } ${uploading ? 'pointer-events-none opacity-80' : ''}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          {file ? (
            <div className="flex flex-col items-center gap-1.5">
              <FileVideo className="h-7 w-7 text-[#4E342E]" />
              <p className="text-sm font-semibold text-[#3E2723]">{file.name}</p>
              <p className="text-xs text-[#8D6E63]">{formatMB(file.size)} MB</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <UploadCloud className="h-7 w-7 text-[#6D4C41]" />
              <p className="text-sm font-medium text-[#3E2723]">
                Drop video file or click to browse
              </p>
              <p className="text-xs text-[#8D6E63]">MP4, MOV, MKV, WebM</p>
            </div>
          )}
        </div>

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[#3E2723]">
              <span>
                {uploadState === 'initializing'
                  ? 'Initializing...'
                  : `${formatMB(bytesStats.uploaded)} / ${formatMB(bytesStats.total)} MB`}
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#4E342E] transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5">
          {uploading && (
            <button
              type="button"
              onClick={cancelUpload}
              className="rounded-lg border border-[#D7CCC8] px-4 py-2 text-xs font-semibold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={uploading || !file || !unitId || !title.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4E342E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Uploading {progress}%</span>
              </>
            ) : (
              <>
                <UploadCloud className="h-3.5 w-3.5" />
                <span>Upload Video</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

function ManageUnitsTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [editingUnit, setEditingUnit] = useState(null)
  const [form, setForm] = useState({
    title: '',
    description: '',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
  })

  const startEdit = (unit) => {
    setEditingUnit(unit)
    setForm({
      title: unit.title,
      description: unit.description || '',
      price_kes: unit.price_kes,
      access_duration_days: unit.access_duration_days || 180,
      is_active: unit.is_active,
    })
  }

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/admin/units/${editingUnit.id}`, {
        title: form.title.trim(),
        description: form.description.trim(),
        price_kes: Number(form.price_kes),
        access_duration_days: Number(form.access_duration_days),
        is_active: form.is_active,
      })
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      queryClient.invalidateQueries({ queryKey: ['units'] })
      toast({ title: `${editingUnit.code} saved`, variant: 'success' })
      setEditingUnit(null)
    },
    onError: (err) => {
      toast({
        title: 'Save failed',
        description: err.response?.data?.error || 'Try again.',
        variant: 'error',
      })
    },
  })

  if (unitsLoading) {
    return <div className="h-32 rounded-xl bg-[#EFEBE9] animate-pulse" />
  }

  return (
    <div className="divide-y divide-[#EFEBE9] rounded-xl border border-[#D7CCC8] bg-white overflow-hidden">
      {units.map((unit) => {
        const isEditing = editingUnit?.id === unit.id
        return (
          <div key={unit.id} className="p-4 sm:p-5">
            {isEditing ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#4E342E] px-2 py-0.5 text-xs font-semibold text-white">
                    {unit.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingUnit(null)}
                    className="text-[#8D6E63] hover:text-[#3E2723]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
                    placeholder="Title"
                  />
                  <input
                    type="number"
                    min={0}
                    value={form.price_kes}
                    onChange={(e) =>
                      setForm({ ...form, price_kes: e.target.value })
                    }
                    className="rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
                    placeholder="Price (KES)"
                  />
                  <input
                    type="number"
                    min={1}
                    value={form.access_duration_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        access_duration_days: e.target.value,
                      })
                    }
                    className="rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
                    placeholder="Days"
                  />
                </div>

                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
                  placeholder="Description"
                />

                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-[#5D4037] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                      className="accent-[#4E342E]"
                    />
                    <span>Active</span>
                  </label>
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4E342E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E2723] cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#EFEBE9] px-2 py-0.5 text-xs font-bold text-[#4E342E]">
                      {unit.code}
                    </span>
                    <span className="text-sm font-semibold text-[#3E2723] truncate">
                      {unit.title}
                    </span>
                  </div>
                  <p className="text-xs text-[#8D6E63] mt-1">
                    KES {Number(unit.price_kes).toLocaleString()} &bull;{' '}
                    {unit.ready_lessons}/{unit.lesson_count} ready &bull;{' '}
                    {unit.enrolled_count} enrolled
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => startEdit(unit)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCC8] px-3 py-1.5 text-xs font-semibold text-[#4E342E] hover:bg-[#4E342E] hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function GrantAccessTab({ units, unitsLoading }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [email, setEmail] = useState('')
  const [unitId, setUnitId] = useState('')
  const [durationDays, setDurationDays] = useState('180')
  const [studentQuery, setStudentQuery] = useState('')

  const { data: studentsData } = useQuery({
    queryKey: ['admin-students', studentQuery],
    queryFn: async () => {
      const res = await api.get('/api/admin/students', {
        params: { q: studentQuery },
      })
      return res.data.students || []
    },
  })

  const { data: enrollmentsData } = useQuery({
    queryKey: ['admin-enrollments'],
    queryFn: async () => {
      const res = await api.get('/api/admin/enrollments')
      return res.data.enrollments || []
    },
  })

  const grantMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/api/admin/enrollments/grant', {
        email: email.trim(),
        unit_id: unitId,
        duration_days: Number(durationDays) || 180,
      })
      return res.data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-enrollments'] })
      queryClient.invalidateQueries({ queryKey: ['admin-units'] })
      toast({ title: 'Access granted', description: data.message, variant: 'success' })
      setEmail('')
      setUnitId('')
    },
    onError: (err) => {
      toast({
        title: 'Failed to grant access',
        description: err.response?.data?.error || 'Check student email.',
        variant: 'error',
      })
    },
  })

  const students = studentsData || []
  const enrollments = enrollmentsData || []

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (email.trim() && unitId) grantMutation.mutate()
        }}
        className="lg:col-span-5 rounded-xl border border-[#D7CCC8] bg-white p-5 space-y-4 self-start"
      >
        <h2 className="text-sm font-bold text-[#3E2723]">Unlock for Student</h2>

        <div>
          <label className="block text-xs font-semibold text-[#4E342E] mb-1">
            Student Email *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setStudentQuery(e.target.value)
            }}
            placeholder="student@example.com"
            className="w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
          />
          {students.length > 0 && (
            <div className="mt-1.5 rounded-lg border border-[#EFEBE9] max-h-32 overflow-y-auto divide-y divide-[#EFEBE9]">
              {students.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setEmail(s.email)}
                  className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#EFEBE9] flex justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium text-[#3E2723] truncate">
                    {s.full_name}
                  </span>
                  <span className="text-[#8D6E63] truncate">{s.email}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4E342E] mb-1">
            Unit *
          </label>
          <select
            required
            disabled={unitsLoading}
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
          >
            <option value="">Select unit...</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4E342E] mb-1">
            Duration (Days)
          </label>
          <input
            type="number"
            min={1}
            value={durationDays}
            onChange={(e) => setDurationDays(e.target.value)}
            className="w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm focus:border-[#4E342E] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={grantMutation.isPending || !email.trim() || !unitId}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4E342E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
        >
          {grantMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <UserCheck className="h-4 w-4" />
              <span>Grant Access</span>
            </>
          )}
        </button>
      </form>

      <div className="lg:col-span-7 rounded-xl border border-[#D7CCC8] bg-white overflow-hidden self-start">
        <div className="px-5 py-3.5 border-b border-[#EFEBE9]">
          <h3 className="text-sm font-bold text-[#3E2723]">Recent Enrollments</h3>
        </div>
        {enrollments.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#8D6E63]">
            No enrollments yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EFEBE9] text-[#8D6E63]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Student</th>
                  <th className="px-4 py-2.5 font-semibold">Unit</th>
                  <th className="px-4 py-2.5 font-semibold">Source</th>
                  <th className="px-4 py-2.5 font-semibold">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBE9]">
                {enrollments.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#3E2723]">
                        {item.user_full_name}
                      </p>
                      <p className="text-[11px] text-[#8D6E63]">
                        {item.user_email}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#4E342E]">
                      {item.unit_code}
                    </td>
                    <td className="px-4 py-3 text-[#6D4C41]">
                      {item.access_source === 'paystack' ? 'M-PESA' : 'Admin'}
                    </td>
                    <td className="px-4 py-3 text-[#6D4C41] whitespace-nowrap">
                      {new Date(item.expires_at).toLocaleDateString('en-KE', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
