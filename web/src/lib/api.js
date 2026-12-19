import {
  createInitialDemoState,
  DEFAULT_ADMIN_ID,
  DEFAULT_STUDENT_ID,
  EXAM_SERIES_INFO,
  INITIAL_UNITS,
} from '../data/mockData'

const STORAGE_KEY = 'koguta_stream_demo_state_v1'
const DEFAULT_SAMPLE_VIDEO =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'

// Keep in-memory blob URLs for locally uploaded videos during the current session
const sessionVideoUrls = new Map()

function readState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const fresh = createInitialDemoState()
      writeState(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.units) || !Array.isArray(parsed.lessons)) {
      const fresh = createInitialDemoState()
      writeState(fresh)
      return fresh
    }
    // Backfill concise taglines for any pre-existing localStorage state
    parsed.units = parsed.units.map((u) => {
      if (u.tagline) return u
      const seed = INITIAL_UNITS.find((s) => s.id === u.id || s.code === u.code)
      return seed ? { ...u, tagline: seed.tagline } : u
    })
    return parsed
  } catch {
    return createInitialDemoState()
  }
}

function writeState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

function delay(ms = 140) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function makeError(status, message, code) {
  const err = new Error(message)
  err.response = {
    status,
    data: { error: message, ...(code ? { code } : {}) },
  }
  return err
}

function getCurrentUser(state) {
  if (!state.currentUserId) return null
  return state.users.find((u) => u.id === state.currentUserId) || null
}

function isActiveEnrollment(enrollment) {
  return Boolean(enrollment && new Date(enrollment.expires_at).getTime() > Date.now())
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function generateMpesaReceipt() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = 'SK'
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export function registerSessionVideoBlob(lessonId, file) {
  if (!file) return null
  try {
    const existing = sessionVideoUrls.get(lessonId)
    if (existing) {
      URL.revokeObjectURL(existing)
    }
    const objectUrl = URL.createObjectURL(file)
    sessionVideoUrls.set(lessonId, objectUrl)
    return objectUrl
  } catch {
    return null
  }
}

export function hasSessionVideoBlob(lessonId) {
  return sessionVideoUrls.has(lessonId)
}

export function switchDemoRole(role) {
  const state = readState()
  if (role === 'admin') {
    state.currentUserId = DEFAULT_ADMIN_ID
  } else {
    state.currentUserId = DEFAULT_STUDENT_ID
  }
  writeState(state)
  return getCurrentUser(state)
}

export function resetDemoState() {
  sessionVideoUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url)
    } catch {
      // ignore
    }
  })
  sessionVideoUrls.clear()
  const fresh = createInitialDemoState()
  writeState(fresh)
  return fresh
}

// Generates a real, valid, lightweight single-page PDF file for instant revision notes download
function escapePdfText(str) {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrapLines(text, maxChars = 76) {
  const words = String(text || '').split(/\s+/)
  const lines = []
  let current = ''
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current)
      current = word
    } else {
      current = (current + ' ' + word).trim()
    }
  }
  if (current) lines.push(current)
  return lines
}

export function getRevisionNotesFilename(unit, lesson) {
  const rawUrl = (lesson?.notes_pdf_url || '').trim()
  if (rawUrl && rawUrl.toLowerCase().endsWith('.pdf') && !/^https?:\/\//i.test(rawUrl)) {
    return rawUrl
  }
  return `${(unit?.code || 'KSL').replace(/\s+/g, '')}-${(lesson?.title || 'Notes')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')}.pdf`
}

export function buildRevisionNotesPdfBlob(unit, lesson) {
  const unitLabel = unit ? `${unit.code}: ${unit.title}` : 'KSL ATP Revision Notes'
  const lectureTitle = lesson?.title || 'Class Revision Summary'
  const lecturer = unit?.lecturer || 'Adv. Siwolo Koguta'

  const lines = [
    'KOGUTA ACADEMY - KENYA SCHOOL OF LAW (ATP)',
    '======================================================================',
    `Unit: ${unitLabel}`,
    `Lecturer: ${lecturer}`,
    `Lecture: ${lectureTitle}`,
    '----------------------------------------------------------------------',
    '',
    '1. LECTURE OVERVIEW',
    ...wrapLines(
      lesson?.description ||
        'Structured Bar examination revision notes aligned to the Kenya School of Law syllabus.'
    ),
    '',
    '2. KEY STATUTORY & CASE AUTHORITIES',
    ...wrapLines(
      lesson?.key_authorities ||
        'Refer to the current Laws of Kenya statutes, subsidiary legislation, and leading Superior Court decisions discussed in class.'
    ),
    '',
    '3. BAR EXAM REVISION CHECKLIST',
    '- Identify the applicable statutory provisions and procedural timelines.',
    '- Apply the IRAC structure clearly to each problem question.',
    '- Practice drafting formal court pleadings / legal instruments cleanly.',
    '- Review past KSL Bar examination marking schemes for this topic.',
    '',
    '----------------------------------------------------------------------',
    'Koguta Academy | Confidential Student Revision Material',
  ]

  const contentCommands = [
    'BT',
    '/F1 11 Tf',
    '54 750 Td',
    '16 TL',
    ...lines.map((line, idx) =>
      idx === 0
        ? `(${escapePdfText(line)}) Tj`
        : `T* (${escapePdfText(line)}) Tj`
    ),
    'ET',
  ].join('\n')

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${contentCommands.length} >> stream\n${contentCommands}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj + '\n'
  }
  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`

  return new Blob([pdf], { type: 'application/pdf' })
}

export function downloadRevisionNotesPdf(unit, lesson) {
  const rawUrl = (lesson?.notes_pdf_url || '').trim()
  // If an external https URL was explicitly entered, open it in a new tab
  if (/^https?:\/\//i.test(rawUrl)) {
    window.open(rawUrl, '_blank', 'noopener,noreferrer')
    return
  }

  const blob = buildRevisionNotesPdfBlob(unit, lesson)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = getRevisionNotesFilename(unit, lesson)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function enrichUnitForUser(state, unit, user) {
  const unitLessons = state.lessons
    .filter((l) => l.unit_id === unit.id && l.status === 'ready')
    .sort((a, b) => a.sort_order - b.sort_order)

  const enrollment = user
    ? state.enrollments.find(
        (e) => e.user_id === user.id && e.unit_id === unit.id && isActiveEnrollment(e)
      )
    : null

  const completedLessons = user
    ? unitLessons.filter((lesson) =>
        state.progress.some(
          (p) => p.user_id === user.id && p.lesson_id === lesson.id && p.completed
        )
      ).length
    : 0

  const totalDurationSeconds = unitLessons.reduce(
    (sum, l) => sum + (l.duration_seconds || 0),
    0
  )

  return {
    ...unit,
    lesson_count: unitLessons.length,
    total_duration_seconds: totalDurationSeconds,
    completed_lessons: completedLessons,
    is_enrolled: Boolean(enrollment || user?.role === 'admin'),
    expires_at: enrollment?.expires_at || null,
    access_source: enrollment?.access_source || (user?.role === 'admin' ? 'admin' : ''),
  }
}

const api = {
  async get(path, config = {}) {
    await delay(110)
    const state = readState()
    const [cleanPath, queryString] = path.split('?')
    const query = new URLSearchParams(queryString || '')
    if (config.params) {
      Object.entries(config.params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) query.set(k, String(v))
      })
    }

    // 1. Auth: current user
    if (cleanPath === '/api/auth/me') {
      const user = getCurrentUser(state)
      if (!user) throw makeError(401, 'Authentication required', 'UNAUTHORIZED')
      return { data: { user } }
    }

    // 2. Public units catalog
    if (cleanPath === '/api/public/units') {
      const units = state.units
        .filter((u) => u.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((u) => enrichUnitForUser(state, u, null))
      return { data: { units } }
    }

    // Require authentication for remaining routes
    const user = getCurrentUser(state)
    if (!user) throw makeError(401, 'Authentication required', 'UNAUTHORIZED')

    // 3. Student Dashboard units + continue watching + summary
    if (cleanPath === '/api/units') {
      const units = state.units
        .filter((u) => u.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((u) => enrichUnitForUser(state, u, user))

      // Resolve continue_watching (most recently watched lesson in an enrolled unit)
      const userProgress = state.progress
        .filter((p) => p.user_id === user.id)
        .sort(
          (a, b) =>
            new Date(b.last_watched_at).getTime() - new Date(a.last_watched_at).getTime()
        )

      let continueWatching = null
      for (const p of userProgress) {
        const lesson = state.lessons.find((l) => l.id === p.lesson_id && l.status === 'ready')
        if (!lesson) continue
        const unit = units.find((u) => u.id === lesson.unit_id && u.is_enrolled)
        if (!unit) continue
        continueWatching = {
          lesson_id: lesson.id,
          lesson_title: lesson.title,
          lesson_description: lesson.description,
          duration_seconds: lesson.duration_seconds,
          unit_id: unit.id,
          unit_code: unit.code,
          unit_title: unit.title,
          completed: p.completed,
          unit_completed_lessons: unit.completed_lessons,
          unit_lesson_count: unit.lesson_count,
          last_watched_at: p.last_watched_at,
        }
        break
      }

      // Fallback continue watching: first lesson of first enrolled unit
      if (!continueWatching) {
        const firstEnrolled = units.find((u) => u.is_enrolled)
        if (firstEnrolled) {
          const firstLesson = state.lessons
            .filter((l) => l.unit_id === firstEnrolled.id && l.status === 'ready')
            .sort((a, b) => a.sort_order - b.sort_order)[0]
          if (firstLesson) {
            continueWatching = {
              lesson_id: firstLesson.id,
              lesson_title: firstLesson.title,
              lesson_description: firstLesson.description,
              duration_seconds: firstLesson.duration_seconds,
              unit_id: firstEnrolled.id,
              unit_code: firstEnrolled.code,
              unit_title: firstEnrolled.title,
              completed: false,
              unit_completed_lessons: firstEnrolled.completed_lessons,
              unit_lesson_count: firstEnrolled.lesson_count,
              last_watched_at: new Date().toISOString(),
            }
          }
        }
      }

      return {
        data: {
          units,
          continue_watching: continueWatching,
          exam_series: EXAM_SERIES_INFO,
        },
      }
    }

    // 4. Unit lessons syllabus
    const unitLessonsMatch = cleanPath.match(/^\/api\/units\/([^/]+)\/lessons$/)
    if (unitLessonsMatch) {
      const unitId = unitLessonsMatch[1]
      const rawUnit = state.units.find((u) => u.id === unitId)
      if (!rawUnit) throw makeError(404, 'Unit not found')

      const unit = enrichUnitForUser(state, rawUnit, user)
      if (!unit.is_enrolled && user.role !== 'admin') {
        throw makeError(
          403,
          'You do not have active access to this unit. Please unlock it via M-PESA.',
          'ENROLLMENT_REQUIRED'
        )
      }

      const lessons = state.lessons
        .filter((l) => l.unit_id === unitId && (user.role === 'admin' || l.status === 'ready'))
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((l) => {
          const prog = state.progress.find(
            (p) => p.user_id === user.id && p.lesson_id === l.id
          )
          const sessionUrl = sessionVideoUrls.get(l.id)
          return {
            ...l,
            video_url: sessionUrl || l.video_url || DEFAULT_SAMPLE_VIDEO,
            is_local_blob: Boolean(sessionUrl),
            completed: Boolean(prog?.completed),
            last_watched_at: prog?.last_watched_at || null,
          }
        })

      return { data: { unit, lessons } }
    }

    // 5. Lesson play payload
    const playMatch = cleanPath.match(/^\/api\/lessons\/([^/]+)\/play$/)
    if (playMatch) {
      const lessonId = playMatch[1]
      const lesson = state.lessons.find((l) => l.id === lessonId)
      if (!lesson) throw makeError(404, 'Lesson not found')

      const hasEnrollment =
        user.role === 'admin' ||
        state.enrollments.some(
          (e) =>
            e.user_id === user.id && e.unit_id === lesson.unit_id && isActiveEnrollment(e)
        )
      if (!hasEnrollment) {
        throw makeError(403, 'Enrollment required', 'ENROLLMENT_REQUIRED')
      }

      // Update last_watched_at so "Continue Watching" stays live
      const existingProg = state.progress.find(
        (p) => p.user_id === user.id && p.lesson_id === lesson.id
      )
      const nowISO = new Date().toISOString()
      if (existingProg) {
        existingProg.last_watched_at = nowISO
      } else {
        state.progress.push({
          id: generateId('prog'),
          user_id: user.id,
          lesson_id: lesson.id,
          completed: false,
          last_watched_at: nowISO,
        })
      }
      writeState(state)

      const sessionUrl = sessionVideoUrls.get(lesson.id)
      const videoUrl = sessionUrl || lesson.video_url || DEFAULT_SAMPLE_VIDEO

      return {
        data: {
          lesson: {
            ...lesson,
            completed: Boolean(existingProg?.completed),
            last_watched_at: nowISO,
          },
          video_url: videoUrl,
          embed_url: lesson.embed_url || null,
          is_local_blob: Boolean(sessionUrl),
          used_fallback_after_refresh: Boolean(lesson.is_uploaded && lesson.had_local_file && !sessionUrl),
          watermark: {
            full_name: user.full_name,
            email: user.email,
          },
        },
      }
    }

    // 6. Admin endpoints
    if (cleanPath.startsWith('/api/admin/')) {
      if (user.role !== 'admin') {
        throw makeError(403, 'Administrator access required', 'FORBIDDEN')
      }

      if (cleanPath === '/api/admin/units') {
        const units = state.units
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((u) => {
            const allLessons = state.lessons.filter((l) => l.unit_id === u.id)
            const readyLessons = allLessons.filter((l) => l.status === 'ready')
            const activeEnrollments = state.enrollments.filter(
              (e) => e.unit_id === u.id && isActiveEnrollment(e)
            )
            return {
              ...u,
              lesson_count: allLessons.length,
              ready_lessons: readyLessons.length,
              enrolled_count: activeEnrollments.length,
            }
          })
        return { data: { units } }
      }

      if (cleanPath === '/api/admin/lessons') {
        const lessons = state.lessons
          .slice()
          .map((l) => {
            const unit = state.units.find((u) => u.id === l.unit_id)
            return {
              ...l,
              unit_code: unit?.code || 'ATP',
              unit_title: unit?.title || 'Unit',
              has_local_blob: sessionVideoUrls.has(l.id),
            }
          })
          .sort((a, b) => {
            const aTime = a.uploaded_at ? new Date(a.uploaded_at).getTime() : 0
            const bTime = b.uploaded_at ? new Date(b.uploaded_at).getTime() : 0
            if (bTime !== aTime) return bTime - aTime
            return (b.sort_order || 0) - (a.sort_order || 0)
          })
        return { data: { lessons } }
      }

      if (cleanPath === '/api/admin/students') {
        const q = (query.get('q') || '').trim().toLowerCase()
        const students = state.users
          .filter((u) => u.role === 'student')
          .filter(
            (u) =>
              !q ||
              u.full_name.toLowerCase().includes(q) ||
              u.email.toLowerCase().includes(q)
          )
        return { data: { students } }
      }

      if (cleanPath === '/api/admin/enrollments') {
        const enrollments = state.enrollments
          .slice()
          .sort(
            (a, b) =>
              new Date(b.updated_at || b.created_at).getTime() -
              new Date(a.updated_at || a.created_at).getTime()
          )
          .map((e) => {
            const student = state.users.find((u) => u.id === e.user_id)
            const unit = state.units.find((u) => u.id === e.unit_id)
            return {
              id: e.id,
              user_id: e.user_id,
              user_email: student?.email || 'unknown@kslstudent.ac.ke',
              user_full_name: student?.full_name || 'Student',
              unit_id: e.unit_id,
              unit_code: unit?.code || 'ATP',
              unit_title: unit?.title || 'Unit',
              expires_at: e.expires_at,
              access_source: e.access_source,
              mpesa_receipt: e.mpesa_receipt || null,
              created_at: e.created_at,
            }
          })
        return { data: { enrollments } }
      }
    }

    throw makeError(404, `Mock route not found: GET ${cleanPath}`)
  },

  async post(path, payload = {}) {
    await delay(160)
    const state = readState()

    // Auth: Login
    if (path === '/api/auth/login') {
      const email = String(payload.email || '').trim().toLowerCase()
      const password = String(payload.password || '')
      if (!email || !password) {
        throw makeError(400, 'Please enter your email and password.')
      }

      let found = state.users.find((u) => u.email.toLowerCase() === email)
      if (!found) {
        // In demo mode, allow signing in with any valid-looking email as a student
        const inferredName = email
          .split('@')[0]
          .split(/[._-]+/)
          .filter(Boolean)
          .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
          .join(' ')
        found = {
          id: generateId('user-student'),
          full_name: inferredName || 'KSL Student',
          email,
          role: email.includes('siwolo') || email.includes('admin') ? 'admin' : 'student',
          phone: '0712 000 000',
          created_at: new Date().toISOString(),
        }
        state.users.push(found)
      }

      state.currentUserId = found.id
      writeState(state)
      return { data: { message: 'Logged in successfully', user: found } }
    }

    // Auth: Register
    if (path === '/api/auth/register') {
      const fullName = String(payload.full_name || '').trim()
      const email = String(payload.email || '').trim().toLowerCase()
      if (!fullName || !email) {
        throw makeError(400, 'Please provide your full name and email address.')
      }
      const existing = state.users.find((u) => u.email.toLowerCase() === email)
      if (existing) {
        throw makeError(409, 'An account with this email already exists. Please log in instead.')
      }

      const newUser = {
        id: generateId('user-student'),
        full_name: fullName,
        email,
        role: 'student',
        phone: payload.phone || '0712 345 678',
        created_at: new Date().toISOString(),
      }
      state.users.push(newUser)
      state.currentUserId = newUser.id
      writeState(state)
      return { data: { message: 'Account created successfully', user: newUser } }
    }

    // Auth: Logout
    if (path === '/api/auth/logout') {
      state.currentUserId = null
      writeState(state)
      return { data: { message: 'Logged out successfully' } }
    }

    const user = getCurrentUser(state)
    if (!user) throw makeError(401, 'Authentication required', 'UNAUTHORIZED')

    // Lesson Progress Toggle
    const progressMatch = path.match(/^\/api\/lessons\/([^/]+)\/progress$/)
    if (progressMatch) {
      const lessonId = progressMatch[1]
      const completed = Boolean(payload.completed)
      const nowISO = new Date().toISOString()

      let prog = state.progress.find(
        (p) => p.user_id === user.id && p.lesson_id === lessonId
      )
      if (prog) {
        prog.completed = completed
        prog.last_watched_at = nowISO
      } else {
        prog = {
          id: generateId('prog'),
          user_id: user.id,
          lesson_id: lessonId,
          completed,
          last_watched_at: nowISO,
        }
        state.progress.push(prog)
      }
      writeState(state)
      return { data: { message: 'Progress updated', progress: prog } }
    }

    // Simulated M-PESA STK Push Checkout & Immediate Unit Unlock
    if (path === '/api/payments/mpesa-simulate' || path === '/api/payments/initialize') {
      const unitId = payload.unit_id
      const unit = state.units.find((u) => u.id === unitId)
      if (!unit) throw makeError(404, 'Unit not found')

      const durationDays = unit.access_duration_days || 180
      const now = new Date()
      const existing = state.enrollments.find(
        (e) => e.user_id === user.id && e.unit_id === unit.id
      )
      const baseDate =
        existing && new Date(existing.expires_at) > now
          ? new Date(existing.expires_at)
          : now
      const expiresAt = new Date(baseDate.getTime() + durationDays * 86400000).toISOString()
      const receipt = generateMpesaReceipt()

      if (existing) {
        existing.expires_at = expiresAt
        existing.access_source = 'paystack'
        existing.mpesa_receipt = receipt
        existing.updated_at = now.toISOString()
      } else {
        state.enrollments.push({
          id: generateId('enr'),
          user_id: user.id,
          unit_id: unit.id,
          expires_at: expiresAt,
          access_source: 'paystack',
          mpesa_receipt: receipt,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
      }

      writeState(state)
      return {
        data: {
          status: 'success',
          receipt,
          amount_kes: unit.price_kes,
          unit_code: unit.code,
          unit_title: unit.title,
          expires_at: expiresAt,
          message: `${unit.code} unlocked via M-PESA`,
        },
      }
    }

    // Admin routes
    if (path.startsWith('/api/admin/')) {
      if (user.role !== 'admin') {
        throw makeError(403, 'Administrator access required', 'FORBIDDEN')
      }

      // Upload & add new class lecture directly to unit syllabus
      if (path === '/api/admin/lessons' || path === '/api/admin/videos/init') {
        const unit = state.units.find((u) => u.id === payload.unit_id)
        if (!unit) throw makeError(404, 'Selected ATP unit not found')

        const unitLessons = state.lessons.filter((l) => l.unit_id === unit.id)
        const nextOrder =
          payload.sort_order && Number(payload.sort_order) > 0
            ? Number(payload.sort_order)
            : unitLessons.reduce((m, l) => Math.max(m, l.sort_order || 0), 0) + 1

        const lessonId = generateId('les')
        const durationSeconds =
          payload.duration_minutes && Number(payload.duration_minutes) > 0
            ? Math.round(Number(payload.duration_minutes) * 60)
            : 2700

        const newLesson = {
          id: lessonId,
          unit_id: unit.id,
          title: String(payload.title || 'New Class Recording').trim(),
          description: String(
            payload.description ||
              `Recorded KSL revision lecture for ${unit.code}: ${unit.title}.`
          ).trim(),
          video_url: payload.video_url || DEFAULT_SAMPLE_VIDEO,
          embed_url: payload.embed_url ? String(payload.embed_url).trim() : null,
          status: 'ready',
          notes_pdf_url: String(
            payload.notes_pdf_url ||
              `${unit.code.replace(/\s+/g, '')}-Lecture-${nextOrder}-Notes.pdf`
          ).trim(),
          duration_seconds: durationSeconds,
          sort_order: nextOrder,
          key_authorities:
            payload.key_authorities ||
            `Primary Kenyan statutes and case law covered in ${unit.code} (${unit.title}).`,
          is_uploaded: true,
          had_local_file: Boolean(payload.had_local_file),
          original_filename: payload.original_filename || null,
          file_size_bytes: payload.file_size_bytes || null,
          uploaded_at: new Date().toISOString(),
        }

        state.lessons.push(newLesson)
        writeState(state)
        return { data: { lesson: newLesson, unit_code: unit.code, unit_title: unit.title } }
      }

      // Create new ATP unit
      if (path === '/api/admin/units') {
        const code = String(payload.code || '').trim().toUpperCase()
        const title = String(payload.title || '').trim()
        if (!code || !title) throw makeError(400, 'Unit code and title are required')
        if (state.units.some((u) => u.code.toLowerCase() === code.toLowerCase())) {
          throw makeError(409, 'A unit with that code already exists')
        }
        const newUnit = {
          id: generateId('unit'),
          code,
          title,
          description: String(payload.description || '').trim(),
          price_kes: Number(payload.price_kes) || 3500,
          access_duration_days: Number(payload.access_duration_days) || 180,
          is_active: true,
          sort_order: state.units.length + 1,
          lecturer: 'Adv. Siwolo Koguta',
        }
        state.units.push(newUnit)
        writeState(state)
        return { data: { unit: newUnit } }
      }

      // Manual Admin Enrollment Grant
      if (path === '/api/admin/enrollments/grant') {
        const email = String(payload.email || '').trim().toLowerCase()
        if (!email || !email.includes('@')) {
          throw makeError(400, 'Please enter a valid student email address')
        }
        const unit = state.units.find((u) => u.id === payload.unit_id)
        if (!unit) throw makeError(404, 'Selected unit not found')

        let student = state.users.find((u) => u.email.toLowerCase() === email)
        if (!student) {
          const inferredName = email
            .split('@')[0]
            .split(/[._-]+/)
            .filter(Boolean)
            .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
            .join(' ')
          student = {
            id: generateId('user-student'),
            full_name: inferredName || 'KSL Student',
            email,
            role: 'student',
            phone: '0712 000 000',
            created_at: new Date().toISOString(),
          }
          state.users.push(student)
        }

        const days =
          Number(payload.duration_days) > 0
            ? Number(payload.duration_days)
            : unit.access_duration_days || 180

        const now = new Date()
        const existing = state.enrollments.find(
          (e) => e.user_id === student.id && e.unit_id === unit.id
        )
        const baseDate =
          existing && new Date(existing.expires_at) > now
            ? new Date(existing.expires_at)
            : now
        const expiresAt = new Date(baseDate.getTime() + days * 86400000).toISOString()

        if (existing) {
          existing.expires_at = expiresAt
          existing.access_source = 'manual_admin'
          existing.granted_by = user.id
          existing.updated_at = now.toISOString()
        } else {
          state.enrollments.push({
            id: generateId('enr'),
            user_id: student.id,
            unit_id: unit.id,
            expires_at: expiresAt,
            access_source: 'manual_admin',
            granted_by: user.id,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          })
        }

        writeState(state)
        return {
          data: {
            message: `Access granted to ${student.full_name} for ${unit.code} (${unit.title})`,
            student_name: student.full_name,
            unit_code: unit.code,
          },
        }
      }

      // Manual Admin Enrollment Revoke (by email + unit_id, or enrollment_id)
      if (path === '/api/admin/enrollments/revoke') {
        const enrollmentId = payload.enrollment_id
        let idx = -1
        if (enrollmentId) {
          idx = state.enrollments.findIndex((e) => e.id === enrollmentId)
        } else {
          const email = String(payload.email || '').trim().toLowerCase()
          const student = state.users.find((u) => u.email.toLowerCase() === email)
          if (student && payload.unit_id) {
            idx = state.enrollments.findIndex(
              (e) => e.user_id === student.id && e.unit_id === payload.unit_id
            )
          }
        }
        if (idx === -1) {
          throw makeError(404, 'No active enrollment found for this student and unit')
        }
        const [removed] = state.enrollments.splice(idx, 1)
        const student = state.users.find((u) => u.id === removed.user_id)
        const unit = state.units.find((u) => u.id === removed.unit_id)
        writeState(state)
        return {
          data: {
            message: `Revoked ${unit?.code || 'unit'} access for ${student?.full_name || 'student'}`,
            student_name: student?.full_name || 'Student',
            unit_code: unit?.code || 'ATP',
          },
        }
      }
    }

    throw makeError(404, `Mock route not found: POST ${path}`)
  },

  async patch(path, payload = {}) {
    await delay(140)
    const state = readState()
    const user = getCurrentUser(state)
    if (!user) throw makeError(401, 'Authentication required')

    const adminUnitMatch = path.match(/^\/api\/admin\/units\/([^/]+)$/)
    if (adminUnitMatch) {
      if (user.role !== 'admin') throw makeError(403, 'Administrator access required')
      const unitId = adminUnitMatch[1]
      const unit = state.units.find((u) => u.id === unitId)
      if (!unit) throw makeError(404, 'Unit not found')

      if (payload.title !== undefined) unit.title = String(payload.title).trim()
      if (payload.tagline !== undefined) unit.tagline = String(payload.tagline).trim()
      if (payload.description !== undefined) unit.description = String(payload.description).trim()
      if (payload.price_kes !== undefined) unit.price_kes = Math.max(0, Number(payload.price_kes))
      if (payload.access_duration_days !== undefined) {
        unit.access_duration_days = Math.max(1, Number(payload.access_duration_days))
      }
      if (payload.is_active !== undefined) unit.is_active = Boolean(payload.is_active)

      writeState(state)
      return { data: { message: 'Unit updated successfully', unit } }
    }

    throw makeError(404, `Mock route not found: PATCH ${path}`)
  },

  async put(path, payload = {}) {
    return this.patch(path, payload)
  },

  async delete(path) {
    await delay(120)
    const state = readState()
    const user = getCurrentUser(state)
    if (!user) throw makeError(401, 'Authentication required')
    if (user.role !== 'admin') throw makeError(403, 'Administrator access required')

    const deleteLessonMatch = path.match(/^\/api\/admin\/lessons\/([^/]+)$/)
    if (deleteLessonMatch) {
      const lessonId = deleteLessonMatch[1]
      const idx = state.lessons.findIndex((l) => l.id === lessonId)
      if (idx === -1) throw makeError(404, 'Lesson not found')
      const [removed] = state.lessons.splice(idx, 1)
      state.progress = state.progress.filter((p) => p.lesson_id !== lessonId)
      const blobUrl = sessionVideoUrls.get(lessonId)
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl)
        } catch {
          // ignore
        }
        sessionVideoUrls.delete(lessonId)
      }
      writeState(state)
      return { data: { message: `Deleted "${removed.title}"`, lesson: removed } }
    }

    const deleteEnrollmentMatch = path.match(/^\/api\/admin\/enrollments\/([^/]+)$/)
    if (deleteEnrollmentMatch) {
      const enrollmentId = deleteEnrollmentMatch[1]
      const idx = state.enrollments.findIndex((e) => e.id === enrollmentId)
      if (idx === -1) throw makeError(404, 'Enrollment not found')
      const [removed] = state.enrollments.splice(idx, 1)
      const student = state.users.find((u) => u.id === removed.user_id)
      const unit = state.units.find((u) => u.id === removed.unit_id)
      writeState(state)
      return {
        data: {
          message: `Revoked ${unit?.code || 'unit'} access for ${student?.full_name || 'student'}`,
          enrollment: removed,
        },
      }
    }

    throw makeError(404, `Mock route not found: DELETE ${path}`)
  },
}

export default api
