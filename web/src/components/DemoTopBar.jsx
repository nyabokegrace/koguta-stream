import { useLocation, useNavigate } from 'react-router-dom'
import { GraduationCap, ShieldCheck, RotateCcw, Radio } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function DemoTopBar() {
  const { user, isAdmin, switchRole, resetDemo } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const handleSelectStudent = () => {
    if (isAdmin || !user) {
      switchRole('student')
    }
    if (
      location.pathname.startsWith('/admin') ||
      location.pathname === '/login' ||
      location.pathname === '/register'
    ) {
      navigate('/dashboard')
    }
  }

  const handleSelectAdmin = () => {
    if (!isAdmin) {
      switchRole('admin')
    }
    if (!location.pathname.startsWith('/admin')) {
      navigate('/admin')
    }
  }

  const handleReset = () => {
    resetDemo()
    if (
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/units/')
    ) {
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="sticky top-0 z-50 h-11 bg-[#231714] text-[#FAF7F5] border-b border-white/10 shadow-xs">
      <div className="w-full h-full px-3 sm:px-6 flex items-center justify-between gap-2">
        {/* Left: Live Demo Indicator & Active Persona */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C59B6D] shrink-0">
            <Radio className="h-2.5 w-2.5 text-[#C59B6D] animate-pulse" />
            <span>Demo</span>
          </span>
          <span className="hidden md:inline text-xs text-[#D7CCC8] truncate">
            Active:{' '}
            <strong className="font-semibold text-white">
              {user?.full_name || 'Guest'}
            </strong>
            {user?.email && (
              <span className="hidden lg:inline font-mono text-[11px] text-[#A1887F] ml-1.5">
                ({user.email})
              </span>
            )}
          </span>
        </div>

        {/* Center/Right: Role Switcher + Reset Demo State */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center rounded-full bg-white/10 p-0.5 border border-white/10"
            role="group"
            aria-label="Switch demo role"
          >
            <button
              type="button"
              onClick={handleSelectStudent}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                user && !isAdmin
                  ? 'bg-white text-[#231714] shadow-xs'
                  : 'text-[#D7CCC8] hover:text-white'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 shrink-0" />
              <span>Student View</span>
            </button>
            <button
              type="button"
              onClick={handleSelectAdmin}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                isAdmin
                  ? 'bg-[#C59B6D] text-[#231714] shadow-xs'
                  : 'text-[#D7CCC8] hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Admin View (Siwolo)</span>
              <span className="sm:hidden">Admin</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 px-3 py-1 text-[11px] font-semibold text-[#FAF7F5] transition-colors cursor-pointer"
            title="Reset all unlocks, uploaded videos, unit edits, and progress"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">Reset Demo State</span>
            <span className="sm:hidden">Reset</span>
          </button>
        </div>
      </div>
    </div>
  )
}
