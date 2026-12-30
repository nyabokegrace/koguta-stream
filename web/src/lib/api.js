// Live HTTP API client for the Koguta Stream Go + Gin + Neon PostgreSQL backend.
// All requests use `credentials: 'include'` so the browser sends and receives
// the HttpOnly JWT session cookie (`koguta_session`) for single-session auth.

const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/+$/, '')

let sessionConflictHandler = null

/**
 * Registers a callback invoked when the backend rejects a request with
 * 401 SESSION_CONFLICT (user signed in on another device).
 */
export function setSessionConflictHandler(fn) {
  sessionConflictHandler = typeof fn === 'function' ? fn : null
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const base = `${API_BASE_URL}${normalizedPath}`

  if (!params || Object.keys(params).length === 0) {
    return base
  }

  const [pathname, existingQuery] = base.split('?')
  const search = new URLSearchParams(existingQuery || '')
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  })

  const qs = search.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

async function request(method, path, { body, params, headers } = {}) {
  const url = buildUrl(path, params)

  const fetchOptions = {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
  }

  if (body !== undefined) {
    fetchOptions.body = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(url, fetchOptions)
  } catch {
    const netErr = new Error('Unable to reach the Koguta Academy server. Please check your connection.')
    netErr.response = {
      status: 0,
      data: { error: netErr.message, code: 'NETWORK_ERROR' },
    }
    throw netErr
  }

  const contentType = res.headers.get('content-type') || ''
  let data = null
  if (res.status !== 204) {
    if (contentType.includes('application/json')) {
      try {
        data = await res.json()
      } catch {
        data = null
      }
    } else {
      const text = await res.text()
      data = text ? { message: text } : null
    }
  }

  if (!res.ok) {
    const message =
      data?.error ||
      data?.message ||
      (res.status === 401
        ? 'Your session has expired. Please sign in again.'
        : res.status === 403
        ? 'You do not have permission to access this resource.'
        : res.status === 409
        ? 'This action conflicts with existing data.'
        : `Request failed (${res.status})`)

    const err = new Error(message)
    err.status = res.status
    err.code = data?.code || null
    err.response = {
      status: res.status,
      data: data || { error: message },
    }

    if (res.status === 401 && data?.code === 'SESSION_CONFLICT' && sessionConflictHandler) {
      sessionConflictHandler(message)
    }

    throw err
  }

  return { data: data ?? {}, status: res.status }
}

const api = {
  get: (path, config = {}) => request('GET', path, { params: config.params, headers: config.headers }),
  post: (path, payload, config = {}) =>
    request('POST', path, { body: payload, params: config.params, headers: config.headers }),
  put: (path, payload, config = {}) =>
    request('PUT', path, { body: payload, params: config.params, headers: config.headers }),
  patch: (path, payload, config = {}) =>
    request('PATCH', path, { body: payload, params: config.params, headers: config.headers }),
  delete: (path, config = {}) =>
    request('DELETE', path, { params: config.params, headers: config.headers }),
}

// --- Payment Helpers (Paystack STK Push, Hosted Checkout, M-PESA Claims & Verify) ---

export function normalizeKenyanMpesaPhone(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\s\-().]/g, '')
  if (!cleaned) return null

  let local = cleaned
  if (cleaned.startsWith('+254')) {
    local = cleaned.slice(4)
  } else if (cleaned.startsWith('254')) {
    local = cleaned.slice(3)
  } else if (cleaned.startsWith('0')) {
    local = cleaned.slice(1)
  }

  if (!/^[17]\d{8}$/.test(local)) {
    return null
  }
  return `+254${local}`
}

export async function initiateMpesaStkPush({ phone, unitId, lessonId }) {
  const payload = {
    phone,
    ...(lessonId ? { lesson_id: lessonId } : { unit_id: unitId }),
  }
  const res = await api.post('/api/payments/stk-push', payload)
  return res.data
}

export async function verifyPaymentReference(reference) {
  const res = await api.get(`/api/payments/verify/${encodeURIComponent(reference)}`)
  return res.data
}

export async function claimMpesaReference({ mpesaReference, unitId, lessonId }) {
  const payload = {
    mpesa_reference: mpesaReference,
    ...(lessonId ? { lesson_id: lessonId } : { unit_id: unitId }),
  }
  const res = await api.post('/api/payments/mpesa-claim', payload)
  return res.data
}

export async function initializePaystackCheckout({ unitId, lessonId }) {
  const payload = lessonId ? { lesson_id: lessonId } : { unit_id: unitId }
  const res = await api.post('/api/payments/initialize', payload)
  return res.data
}

export default api

// --- Revision Notes PDF Helpers (used by NotesPreviewModal) ---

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
  const lecturer = unit?.lecturer || 'Adv. Peter O. Siwolo'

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
      idx === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`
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
