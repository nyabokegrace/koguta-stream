import { useEffect, useState } from 'react'
import {
  X,
  FileDown,
  ExternalLink,
  FileText,
  BookMarked,
  CheckSquare,
  Scale,
  Eye,
} from 'lucide-react'
import {
  buildRevisionNotesPdfBlob,
  downloadRevisionNotesPdf,
  getRevisionNotesFilename,
} from '../lib/api'

export default function NotesPreviewModal({ unit, lesson, onClose, onDownload }) {
  const [viewMode, setViewMode] = useState('sheet') // 'sheet' | 'pdf'
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null)

  const rawUrl = (lesson?.notes_pdf_url || '').trim()
  const isExternalUrl = /^https?:\/\//i.test(rawUrl)
  const filename = getRevisionNotesFilename(unit, lesson)

  useEffect(() => {
    if (!lesson || viewMode !== 'pdf' || isExternalUrl) return
    const blob = buildRevisionNotesPdfBlob(unit, lesson)
    const url = URL.createObjectURL(blob)
    setPdfBlobUrl(url)
    return () => {
      URL.revokeObjectURL(url)
      setPdfBlobUrl(null)
    }
  }, [unit, lesson, viewMode, isExternalUrl])

  if (!lesson) return null

  const handleDownload = () => {
    downloadRevisionNotesPdf(unit, lesson)
    if (onDownload) onDownload()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231714]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notes-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-3xl bg-white border border-[#EFEBE9] shadow-2xl overflow-hidden flex flex-col">
        {/* Top Modal Header */}
        <div className="bg-[#3E2723] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileText className="h-4.5 w-4.5 text-[#FAF7F5]" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#C59B6D]">
                {unit?.code || 'KSL ATP'} &bull; PDF Revision Notes
              </p>
              <h3
                id="notes-modal-title"
                className="font-serif text-base sm:text-lg font-bold truncate"
              >
                {lesson.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            aria-label="Close revision notes"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Switcher & Filename Bar */}
        <div className="px-6 py-2.5 bg-[#FAF7F5] border-b border-[#EFEBE9] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded-md bg-white border border-[#D7CCC8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#3E2723] truncate max-w-[240px] sm:max-w-xs">
              {isExternalUrl ? rawUrl : filename}
            </span>
          </div>

          {!isExternalUrl && (
            <div className="inline-flex rounded-full bg-white border border-[#EFEBE9] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('sheet')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'sheet'
                    ? 'bg-[#3E2723] text-white'
                    : 'text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                <FileText className="h-3 w-3" />
                <span>Reader View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'pdf'
                    ? 'bg-[#3E2723] text-white'
                    : 'text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>PDF Embed</span>
              </button>
            </div>
          )}
        </div>

        {/* Document Preview Area */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#FAF7F5]/60">
          {viewMode === 'pdf' && pdfBlobUrl && !isExternalUrl ? (
            <div className="w-full h-[420px] rounded-2xl overflow-hidden border border-[#D7CCC8] bg-white shadow-inner">
              <iframe
                src={pdfBlobUrl}
                title={`PDF Preview — ${lesson.title}`}
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#D7CCC8] p-6 sm:p-7 shadow-xs space-y-5">
              {/* Academic Letterhead */}
              <div className="pb-4 border-b border-[#EFEBE9] flex items-start justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-[#3E2723] text-white flex items-center justify-center shrink-0">
                    <Scale className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-serif text-sm font-bold text-[#3E2723]">
                      Koguta Academy
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#8D6E63]">
                      Kenya School of Law &bull; Advocates Training Programme
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[10px] font-semibold text-[#5D4037] bg-[#FAF7F5] border border-[#EFEBE9] rounded-full px-2.5 py-1 shrink-0">
                  {unit?.lecturer || 'Adv. Peter O. Siwolo'}
                </span>
              </div>

              {/* Section 1: Overview */}
              <div className="space-y-1.5">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8D6E63]">
                  1. Lecture Overview
                </h4>
                <p className="text-sm text-[#2B1B17] leading-relaxed">
                  {lesson.description ||
                    'Structured Bar examination revision notes aligned to the Kenya School of Law syllabus.'}
                </p>
              </div>

              {/* Section 2: Key Authorities */}
              <div className="space-y-1.5 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] p-4">
                <h4 className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#5D4037]">
                  <BookMarked className="h-3.5 w-3.5 text-[#C59B6D]" />
                  <span>2. Key Statutory &amp; Case Authorities</span>
                </h4>
                <p className="text-sm text-[#3E2723] leading-relaxed">
                  {lesson.key_authorities ||
                    'Refer to the current Laws of Kenya statutes, subsidiary legislation, and leading Superior Court decisions discussed in class.'}
                </p>
              </div>

              {/* Section 3: Checklist */}
              <div className="space-y-2">
                <h4 className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#8D6E63]">
                  <CheckSquare className="h-3.5 w-3.5 text-[#5D4037]" />
                  <span>3. Bar Exam Revision Checklist</span>
                </h4>
                <ul className="space-y-1.5 text-xs sm:text-sm text-[#5D4037]">
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C59B6D] shrink-0" />
                    <span>
                      Identify the governing Kenyan statutory sections and strict procedural timelines.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C59B6D] shrink-0" />
                    <span>
                      Apply the IRAC structure clearly to each problem question with cited authorities.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C59B6D] shrink-0" />
                    <span>
                      Practice drafting formal court pleadings / legal instruments in exam format.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-[#EFEBE9] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[#8D6E63]">
            Confidential revision material for enrolled KSL candidates.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#D7CCC8] bg-white px-4 py-2 text-xs font-semibold text-[#5D4037] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2B1B17] transition-colors cursor-pointer"
            >
              {isExternalUrl ? (
                <>
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Linked Notes</span>
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
