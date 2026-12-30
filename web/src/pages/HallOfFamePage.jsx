import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Award,
  ArrowRight,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Users,
} from 'lucide-react'
import BrandLogo from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'
import api from '../lib/api'
import {
  DEFAULT_HALL_OF_FAME_ENTRIES,
  getLocalCohortEntries,
} from '../data/hallOfFameData'

function InitialsAvatar({ name }) {
  const initials = (name || 'KA')
    .replace(/^Adv\.\s*/i, '')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="h-full w-full bg-gradient-to-br from-[#3E2723] via-[#2B1B17] to-[#1D120F] bg-espresso-pattern flex items-center justify-center p-5">
      <div className="h-20 w-20 rounded-full border-2 border-[#C59B6D]/60 bg-white/5 backdrop-blur-xs flex items-center justify-center shadow-lg">
        <span className="font-serif text-2xl font-bold text-[#FAF7F5] tracking-wide">
          {initials}
        </span>
      </div>
    </div>
  )
}

function SafeImage({ src, alt, className, fallbackName }) {
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return <InitialsAvatar name={fallbackName || alt} />
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  )
}

function CohortPortraitCard({ person, onOpen }) {
  return (
    <article
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
      className="group w-56 sm:w-64 shrink-0 rounded-2xl sm:rounded-3xl bg-white border border-[#EFEBE9] hover:border-[#C59B6D] overflow-hidden shadow-2xs hover:shadow-lg transition-all flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[4/5] bg-[#231714] overflow-hidden">
        <SafeImage
          src={person.image_url}
          alt={person.name || 'Koguta Academy Cohort'}
          fallbackName={person.name}
          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
        />
      </div>

      <div className="px-4 py-3.5 text-center bg-white">
        <h3 className="font-serif text-sm sm:text-base font-bold text-[#3E2723] truncate">
          {person.name}
        </h3>
      </div>
    </article>
  )
}

export default function HallOfFamePage() {
  const { isAuthenticated, isAdmin } = useAuth()
  const [lightboxIndex, setLightboxIndex] = useState(null)

  const localCohortEntries = useMemo(() => getLocalCohortEntries(), [])

  const { data: liveEntries = [] } = useQuery({
    queryKey: ['public-hall-of-fame'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/public/hall-of-fame')
        return res.data.entries || []
      } catch {
        return []
      }
    },
    retry: false,
  })

  // Combine live DB portraits + auto-discovered local cohort images (from src/assets/cohort/),
  // falling back gracefully to starter portraits when empty.
  const alumni = useMemo(() => {
    const liveAlumni = liveEntries.filter((e) => e.entry_type === 'alumni')
    if (liveAlumni.length > 0 || localCohortEntries.length > 0) {
      return [...liveAlumni, ...localCohortEntries]
    }
    return DEFAULT_HALL_OF_FAME_ENTRIES.filter((e) => e.entry_type === 'alumni')
  }, [liveEntries, localCohortEntries])

  // Split into 2 opposing moving carousel rows when there are 8+ portraits (ideal for 30+ images),
  // or 1 seamless moving row when fewer.
  const carouselRows = useMemo(() => {
    if (alumni.length === 0) return []
    const indexed = alumni.map((person, index) => ({ person, index }))
    if (indexed.length < 8) {
      const repeated = indexed.length <= 4 ? [...indexed, ...indexed] : indexed
      return [
        {
          items: repeated,
          direction: 'left',
          duration: Math.max(24, repeated.length * 4.5),
        },
      ]
    }
    const mid = Math.ceil(indexed.length / 2)
    const firstRow = indexed.slice(0, mid)
    const secondRow = indexed.slice(mid)
    return [
      {
        items: firstRow,
        direction: 'left',
        duration: Math.max(28, firstRow.length * 4.2),
      },
      {
        items: secondRow,
        direction: 'right',
        duration: Math.max(30, secondRow.length * 4.5),
      },
    ]
  }, [alumni])

  // Keyboard support for Cohort Photo Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxIndex(null)
      if (e.key === 'ArrowRight' && alumni.length > 0) {
        setLightboxIndex((prev) => (prev + 1) % alumni.length)
      }
      if (e.key === 'ArrowLeft' && alumni.length > 0) {
        setLightboxIndex((prev) => (prev - 1 + alumni.length) % alumni.length)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxIndex, alumni.length])

  const activePhoto =
    lightboxIndex !== null && alumni[lightboxIndex] ? alumni[lightboxIndex] : null

  return (
    <div className="min-h-screen bg-[#FAF7F5] text-[#2B1B17]">
      {/* Sticky Header with Prominent Hall of Fame Nav */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EFEBE9]">
        <div className="w-full px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <Link to="/" className="shrink-0">
              <BrandLogo subtitle />
            </Link>
            <nav className="flex items-center gap-2 sm:gap-4">
              <Link
                to="/"
                className="hidden md:inline-flex rounded-full px-3.5 py-1.5 text-sm font-semibold text-[#5D4037] hover:bg-[#FAF7F5] hover:text-[#3E2723] transition-colors"
              >
                Curriculum
              </Link>
              <Link
                to="/hall-of-fame"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-white shadow-xs"
              >
                <Award className="h-4 w-4 text-[#C59B6D]" />
                <span>Hall of Fame</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated ? (
              <>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#D7CCC8] bg-white px-4 py-2 text-xs font-semibold text-[#5D4037] hover:text-[#3E2723] hover:bg-[#FAF7F5] transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Admin Portal</span>
                  </Link>
                )}
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                >
                  <span>Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#5D4037] hover:bg-[#EFEBE9] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-[#3E2723] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <section className="relative bg-[#231714] text-white bg-espresso-pattern overflow-hidden">
        <div className="w-full px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
          <div className="max-w-4xl space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-[#C59B6D] uppercase">
              <Award className="h-3.5 w-3.5" />
              <span>Koguta Academy &bull; Hall of Fame</span>
            </span>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-tight leading-[1.08] text-white">
              Celebrating the previous cohort who walked the Bar journey with us.
            </h1>

            <p className="text-sm sm:text-base text-[#D7CCC8] leading-relaxed max-w-2xl">
              Meet the candidates from our previous Kenya School of Law cohort under the tutelage of
              Adv. Peter O. Siwolo.
            </p>
          </div>
        </div>
      </section>

      <main className="py-12 sm:py-16 space-y-16">
        {/* MOVING PREVIOUS COHORT PORTRAITS CAROUSEL */}
        <section id="cohorts" className="space-y-6">
          <div className="w-full px-5 sm:px-8 lg:px-12">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#8D6E63]">
              <Users className="h-3.5 w-3.5 text-[#C59B6D]" />
              <span>Previous Cohort</span>
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723] mt-0.5">
              Cohort Portraits
            </h2>
          </div>

          {alumni.length === 0 ? (
            <div className="mx-5 sm:mx-8 lg:mx-12 rounded-2xl bg-white border border-[#EFEBE9] p-8 text-center text-xs text-[#8D6E63]">
              No cohort photos listed yet.
            </div>
          ) : (
            <div
              className={`relative space-y-5 overflow-hidden py-1 hof-marquee-container ${
                lightboxIndex !== null ? 'hof-marquee-paused' : ''
              }`}
            >
              {/* Soft Left & Right Edge Fades */}
              <div className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 bg-gradient-to-r from-[#FAF7F5] to-transparent z-10" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 bg-gradient-to-l from-[#FAF7F5] to-transparent z-10" />

              {carouselRows.map((row, rowIdx) => (
                <div key={rowIdx} className="overflow-hidden">
                  <div
                    className={
                      row.direction === 'right'
                        ? 'hof-marquee-track-right gap-4 sm:gap-5'
                        : 'hof-marquee-track-left gap-4 sm:gap-5'
                    }
                    style={{ '--hof-duration': `${row.duration}s` }}
                  >
                    {[0, 1].map((dupIdx) => (
                      <div
                        key={dupIdx}
                        className="flex items-stretch gap-4 sm:gap-5 pr-4 sm:pr-5"
                        aria-hidden={dupIdx === 1 ? 'true' : undefined}
                      >
                        {row.items.map(({ person, index }, itemIdx) => (
                          <CohortPortraitCard
                            key={`${dupIdx}-${person.id}-${itemIdx}`}
                            person={person}
                            onOpen={() => setLightboxIndex(index)}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom CTA */}
        <section className="w-full px-5 sm:px-8 lg:px-12">
          <div className="rounded-3xl bg-white border border-[#EFEBE9] p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-2xs">
            <div className="space-y-1.5 max-w-xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#C59B6D]">
                KSL Tutelage Program
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723]">
                Ready to join the next Koguta Academy cohort?
              </h2>
              <p className="text-xs sm:text-sm text-[#6D4C41] leading-relaxed">
                Browse weekly ATP 100–108 class recordings and unlock any recording for KES 100 via
                M-PESA.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-full bg-[#3E2723] px-6 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors"
              >
                <span>{isAuthenticated ? 'Open Dashboard' : 'Start Revising'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/"
                className="inline-flex items-center rounded-full border border-[#D7CCC8] bg-white px-5 py-3 text-xs sm:text-sm font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors"
              >
                View Curriculum
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#EFEBE9] bg-white">
        <div className="w-full px-5 sm:px-8 lg:px-12 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8D6E63]">
          <BrandLogo compact />
          <span>Koguta Academy &bull; KSL Tutelage Program</span>
        </div>
      </footer>

      {/* Interactive Cohort Photo Lightbox */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#140D0B]/90 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-3xl overflow-hidden bg-[#231714] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="absolute top-4 right-4 z-20 rounded-full bg-[#231714]/80 hover:bg-[#231714] text-white p-2 border border-white/15 cursor-pointer"
              aria-label="Close photo"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative aspect-[4/3] bg-black">
              <SafeImage
                src={activePhoto.image_url}
                alt={activePhoto.name}
                fallbackName={activePhoto.name}
                className="w-full h-full object-contain bg-[#140D0B]"
              />
              {alumni.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (prev) => (prev - 1 + alumni.length) % alumni.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-[#231714]/80 hover:bg-[#231714] text-white p-2.5 border border-white/15 cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) => (prev + 1) % alumni.length)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-[#231714]/80 hover:bg-[#231714] text-white p-2.5 border border-white/15 cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="px-6 py-4 text-white text-center">
              <h3 className="font-serif text-xl font-bold">{activePhoto.name}</h3>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
