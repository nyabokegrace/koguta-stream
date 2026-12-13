import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import BrandLogo from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'
import api from '../lib/api'

const FALLBACK_UNITS = [
  { code: 'ATP 100', title: 'Civil Litigation', price_kes: 3500 },
  { code: 'ATP 101', title: 'Criminal Litigation', price_kes: 3500 },
  { code: 'ATP 102', title: 'Probate and Administration', price_kes: 3500 },
  { code: 'ATP 103', title: 'Legal Writing and Drafting', price_kes: 3500 },
  { code: 'ATP 104', title: 'Trial Advocacy', price_kes: 3500 },
  { code: 'ATP 105', title: 'Professional Ethics', price_kes: 3500 },
  { code: 'ATP 106', title: 'Legal Practice Management', price_kes: 3500 },
  { code: 'ATP 107', title: 'Conveyancing', price_kes: 3500 },
  { code: 'ATP 108', title: 'Commercial Transactions', price_kes: 3500 },
]

export default function LandingPage() {
  const { isAuthenticated } = useAuth()

  const { data: units } = useQuery({
    queryKey: ['public-units'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/public/units')
        return res.data.units?.length ? res.data.units : FALLBACK_UNITS
      } catch {
        return FALLBACK_UNITS
      }
    },
    staleTime: 5 * 60 * 1000,
  })

  const displayUnits = units || FALLBACK_UNITS

  return (
    <div className="min-h-screen bg-white text-[#2B1B17]">
      {/* Navbar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#EFEBE9]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4E342E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3E2723] transition-colors"
              >
                <span>Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#4E342E] hover:bg-[#EFEBE9] transition-colors"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-[#4E342E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3E2723] transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Clean Hero */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-16 pb-14 border-b border-[#EFEBE9]">
        <div className="max-w-xl space-y-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#795548]">
            KSL ATP 100 – 108
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold text-[#3E2723] tracking-tight leading-[1.12]">
            KSL Bar Exam Video Revision
          </h1>
          <p className="text-base text-[#6D4C41]">
            Recorded lectures and PDF notes for every ATP unit. Pay per unit via M-PESA.
          </p>
          <div className="flex items-center gap-3 pt-2">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4E342E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3E2723] transition-colors"
            >
              <span>{isAuthenticated ? 'Open Dashboard' : 'Get Started'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            {!isAuthenticated && (
              <Link
                to="/login"
                className="rounded-lg border border-[#D7CCC8] bg-white px-5 py-2.5 text-sm font-semibold text-[#4E342E] hover:bg-[#EFEBE9] transition-colors"
              >
                Log In
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Clean ATP Unit Grid */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-[#3E2723]">Available Units</h2>
          <span className="text-xs font-medium text-[#8D6E63]">
            {displayUnits.length} KSL ATP Units
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayUnits.map((unit) => (
            <Link
              key={unit.code}
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="group rounded-xl bg-white border border-[#D7CCC8] p-5 hover:border-[#4E342E] transition-colors flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-[#4E342E] px-2 py-0.5 text-xs font-semibold text-white">
                  {unit.code}
                </span>
                <span className="text-sm font-bold text-[#3E2723]">
                  KES {Number(unit.price_kes || 3500).toLocaleString()}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#3E2723]">
                  {unit.title}
                </h3>
                <ArrowRight className="h-4 w-4 text-[#8D6E63] group-hover:text-[#3E2723] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#EFEBE9]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex items-center justify-between text-xs text-[#8D6E63]">
          <span className="font-semibold text-[#4E342E]">Koguta Academy</span>
          <span>&copy; {new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  )
}
