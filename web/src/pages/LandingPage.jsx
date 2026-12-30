import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpen,
  FileText,
  PlayCircle,
  Smartphone,
  ShieldCheck,
  Clock,
  Award,
  Users,
} from 'lucide-react'
import BrandLogo from '../components/BrandLogo'
import { UnitVisualBanner } from '../components/AcademyGraphics'
import { useAuth } from '../context/AuthContext'
import api from '../lib/api'
import { formatDuration } from '../lib/format'

const STEPS = [
  { num: '01', icon: BookOpen, title: 'Pick a Recording', caption: 'Browse ATP 100–108 by week' },
  { num: '02', icon: Smartphone, title: 'Pay KES 100', caption: 'Instant M-PESA unlock' },
  { num: '03', icon: PlayCircle, title: 'Stream & Revise', caption: 'HD class recordings on demand' },
]

export default function LandingPage() {
  const { isAuthenticated, isAdmin } = useAuth()

  const { data: units = [] } = useQuery({
    queryKey: ['public-units'],
    queryFn: async () => {
      const res = await api.get('/api/public/units')
      return res.data.units || []
    },
  })

  const totalLessons = units.reduce((sum, u) => sum + (u.lesson_count || 0), 0)

  return (
    <div className="min-h-screen bg-[#FAF7F5] text-[#2B1B17]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#EFEBE9]">
        <div className="w-full px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <Link to="/" className="shrink-0">
              <BrandLogo subtitle />
            </Link>
            <nav className="flex items-center">
              <Link
                to="/hall-of-fame"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B6D] bg-[#FAF7F5] px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-[#3E2723] hover:bg-[#3E2723] hover:text-white hover:border-[#3E2723] transition-colors shadow-2xs"
              >
                <Award className="h-4 w-4 text-[#C59B6D] shrink-0" />
                <span>Hall of Fame</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                >
                  <span>Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full px-4 py-2 text-sm font-medium text-[#5D4037] hover:bg-[#EFEBE9] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-[#3E2723] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Visual Hero */}
      <section className="relative bg-white border-b border-[#EFEBE9] bg-academy-pattern">
        <div className="w-full px-5 sm:px-8 lg:px-12 py-12 sm:py-16 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#FAF7F5] border border-[#D7CCC8] px-3.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-[#5D4037] uppercase">
                Kenya School of Law &bull; ATP 100–108
              </span>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold text-[#3E2723] tracking-tight leading-[1.06]">
                Pass the KSL Bar with clarity.
              </h1>

              <p className="text-base sm:text-lg text-[#5D4037] leading-relaxed max-w-md">
                Recorded lectures by Adv. Peter O. Siwolo. Unlock any recording for KES 100 via
                M-PESA.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 rounded-full bg-[#3E2723] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#2B1B17] shadow-sm transition-all hover:shadow-md"
                >
                  <span>{isAuthenticated ? 'Open Dashboard' : 'Get Started'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {isAuthenticated ? (
                  isAdmin && (
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-2 rounded-full border border-[#D7CCC8] bg-white px-5 py-3.5 text-sm font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors"
                    >
                      <ShieldCheck className="h-4 w-4 text-[#8D6E63]" />
                      <span>Admin Portal</span>
                    </Link>
                  )
                ) : (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-full border border-[#D7CCC8] bg-white px-5 py-3.5 text-sm font-semibold text-[#3E2723] hover:bg-[#FAF7F5] transition-colors"
                  >
                    <span>Sign In</span>
                  </Link>
                )}
              </div>

              {/* Compact Metric Chips */}
              <div className="flex flex-wrap items-center gap-6 pt-3">
                <div>
                  <p className="font-serif text-2xl font-bold text-[#3E2723]">
                    {units.length || 9}
                  </p>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8D6E63]">
                    ATP Units
                  </p>
                </div>
                <div className="h-8 w-px bg-[#EFEBE9]" />
                <div>
                  <p className="font-serif text-2xl font-bold text-[#3E2723]">
                    {totalLessons || 36}+
                  </p>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8D6E63]">
                    HD Classes
                  </p>
                </div>
                <div className="h-8 w-px bg-[#EFEBE9]" />
                <div>
                  <p className="font-serif text-2xl font-bold text-[#3E2723]">180d</p>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8D6E63]">
                    Per Unlock
                  </p>
                </div>
              </div>
            </div>

            {/* Right Bespoke Editorial Graphic */}
            <div className="lg:col-span-6">
              <div className="relative rounded-3xl overflow-hidden bg-[#FAF7F5] border border-[#EFEBE9] shadow-xl">
                <img
                  src="/images/hero-academy.jpg"
                  alt="Koguta Academy — KSL Tutelage Program"
                  className="w-full h-full object-cover aspect-[4/3]"
                />
                {/* Minimal Floating Pill */}
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto rounded-2xl bg-white/95 backdrop-blur-md border border-[#EFEBE9] px-4 py-3 shadow-lg flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-[#3E2723] text-white flex items-center justify-center shrink-0">
                    <PlayCircle className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-sm font-bold text-[#3E2723] leading-tight">
                      KES 100 / recording
                    </p>
                    <p className="text-[11px] text-[#8D6E63]">
                      M-PESA STK push &bull; Pay only for what you watch
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Crisp 3-Step Strip */}
      <section className="w-full px-5 sm:px-8 lg:px-12 py-10">
        <div className="grid sm:grid-cols-3 gap-4">
          {STEPS.map((step) => {
            const Icon = step.icon
            return (
              <div
                key={step.num}
                className="rounded-2xl bg-white border border-[#EFEBE9] px-5 py-4 flex items-center gap-4 shadow-2xs"
              >
                <div className="h-11 w-11 rounded-xl bg-[#FAF7F5] border border-[#EFEBE9] flex items-center justify-center text-[#3E2723] shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#C59B6D]">
                      {step.num}
                    </span>
                    <h2 className="font-serif text-base font-bold text-[#3E2723]">
                      {step.title}
                    </h2>
                  </div>
                  <p className="text-xs text-[#8D6E63] mt-0.5">{step.caption}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Visual KSL ATP 100 - 108 Grid */}
      <section className="w-full px-5 sm:px-8 lg:px-12 pb-16">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#8D6E63]">
              Curriculum
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#3E2723] mt-0.5">
              ATP 100 – 108 Units
            </h2>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#3E2723] hover:text-[#5D4037]"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {units.map((unit) => (
            <Link
              key={unit.id}
              to="/dashboard"
              className="group rounded-2xl bg-white border border-[#EFEBE9] hover:border-[#8D6E63] overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
            >
              <UnitVisualBanner
                code={unit.code}
                compact
              />

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#3E2723] group-hover:text-[#5D4037] transition-colors">
                    {unit.title}
                  </h3>
                  <p className="text-xs text-[#8D6E63] mt-1 line-clamp-2">
                    {unit.description || unit.tagline}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EFEBE9] flex items-center justify-between text-[11px] text-[#5D4037]">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Clock className="h-3.5 w-3.5 text-[#8D6E63]" />
                    {unit.lesson_count}{' '}
                    {unit.lesson_count === 1 ? 'recording' : 'recordings'}
                    {unit.total_duration_seconds > 0
                      ? ` • ${formatDuration(unit.total_duration_seconds)}`
                      : ''}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Hall of Fame Showcase Strip */}
      <section className="w-full px-5 sm:px-8 lg:px-12 pb-16">
        <div className="rounded-3xl bg-[#231714] text-white p-7 sm:p-10 bg-espresso-pattern border border-[#3E2723] shadow-md grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C59B6D]">
              <Award className="h-3.5 w-3.5" />
              <span>Previous Cohort</span>
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white leading-snug">
              Explore the Koguta Academy Hall of Fame
            </h2>
            <p className="text-xs sm:text-sm text-[#D7CCC8] leading-relaxed max-w-xl">
              Meet our previous Kenya School of Law cohort — browse their portraits from the
              Koguta Academy KSL Tutelage Program.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-mono text-[#D7CCC8]">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#C59B6D]" />
                <span>Previous Cohort Gallery</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 flex lg:justify-end">
            <Link
              to="/hall-of-fame"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-xs sm:text-sm font-bold text-[#231714] hover:bg-[#FAF7F5] transition-colors shadow-sm"
            >
              <span>Visit Hall of Fame</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="bg-white border-t border-[#EFEBE9]">
        <div className="w-full px-5 sm:px-8 lg:px-12 py-5 flex items-center justify-between text-xs text-[#8D6E63]">
          <span className="font-serif font-bold text-[#3E2723]">Koguta Academy</span>
          <span>&copy; {new Date().getFullYear()} Koguta Academy</span>
        </div>
      </footer>
    </div>
  )
}
