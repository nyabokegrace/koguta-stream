import {
  Gavel,
  Shield,
  ScrollText,
  PenTool,
  Mic2,
  Compass,
  Briefcase,
  Landmark,
  Building2,
  BookOpen,
} from 'lucide-react'

const UNIT_VISUALS = {
  'ATP 100': { icon: Gavel, motif: 'arches' },
  'ATP 101': { icon: Shield, motif: 'diagonal' },
  'ATP 102': { icon: ScrollText, motif: 'rings' },
  'ATP 103': { icon: PenTool, motif: 'lines' },
  'ATP 104': { icon: Mic2, motif: 'waves' },
  'ATP 105': { icon: Compass, motif: 'rings' },
  'ATP 106': { icon: Briefcase, motif: 'grid' },
  'ATP 107': { icon: Landmark, motif: 'arches' },
  'ATP 108': { icon: Building2, motif: 'grid' },
}

export function getUnitIcon(code) {
  return UNIT_VISUALS[code]?.icon || BookOpen
}

export function UnitVisualBanner({
  code,
  enrolled = false,
  rightBadge,
  compact = false,
}) {
  const visual = UNIT_VISUALS[code] || { icon: BookOpen, motif: 'arches' }
  const Icon = visual.icon

  return (
    <div
      className={`relative overflow-hidden ${
        compact ? 'h-20 px-4 py-3' : 'h-24 px-5 py-4'
      } flex items-start justify-between ${
        enrolled
          ? 'bg-gradient-to-br from-[#3E2723] via-[#4E342E] to-[#2B1B17] text-white'
          : 'bg-gradient-to-br from-[#FAF7F5] via-[#F3ECE7] to-[#EFEBE9] text-[#3E2723]'
      }`}
    >
      {/* Decorative subtle geometric SVG motif */}
      <svg
        aria-hidden="true"
        className={`pointer-events-none absolute -right-4 -bottom-6 h-32 w-32 ${
          enrolled ? 'text-white/[0.08]' : 'text-[#3E2723]/[0.07]'
        }`}
        viewBox="0 0 120 120"
        fill="none"
      >
        {visual.motif === 'arches' && (
          <>
            <path d="M15 110V55a45 45 0 0 1 90 0v55" stroke="currentColor" strokeWidth="4" />
            <path d="M35 110V58a25 25 0 0 1 50 0v52" stroke="currentColor" strokeWidth="3" />
            <circle cx="60" cy="58" r="8" fill="currentColor" />
          </>
        )}
        {visual.motif === 'rings' && (
          <>
            <circle cx="65" cy="65" r="46" stroke="currentColor" strokeWidth="3.5" />
            <circle cx="65" cy="65" r="30" stroke="currentColor" strokeWidth="3" />
            <circle cx="65" cy="65" r="14" stroke="currentColor" strokeWidth="3" />
          </>
        )}
        {visual.motif === 'grid' && (
          <>
            <rect x="20" y="20" width="24" height="80" rx="4" stroke="currentColor" strokeWidth="3" />
            <rect x="52" y="34" width="24" height="66" rx="4" stroke="currentColor" strokeWidth="3" />
            <rect x="84" y="14" width="24" height="86" rx="4" stroke="currentColor" strokeWidth="3" />
          </>
        )}
        {visual.motif === 'diagonal' && (
          <>
            <path d="M60 12L104 32v30c0 28-19 45-44 52-25-7-44-24-44-52V32L60 12Z" stroke="currentColor" strokeWidth="3.5" />
            <path d="M60 28L88 41v21c0 18-12 30-28 35-16-5-28-17-28-35V41L60 28Z" stroke="currentColor" strokeWidth="2.5" />
          </>
        )}
        {visual.motif === 'lines' && (
          <>
            <path d="M18 32h84M18 52h68M18 72h84M18 92h52" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        {visual.motif === 'waves' && (
          <>
            <path d="M10 45c20-16 40 16 60 0s40 16 40 0" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M10 70c20-16 40 16 60 0s40 16 40 0" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M10 95c20-16 40 16 60 0s40 16 40 0" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}
      </svg>

      {/* Left: Unit Icon + Code */}
      <div className="relative z-10 flex items-center gap-2.5">
        <div
          className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
            enrolled
              ? 'bg-white/15 text-[#FAF7F5] ring-1 ring-white/15'
              : 'bg-white text-[#3E2723] shadow-2xs border border-[#EFEBE9]'
          }`}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={1.9} />
        </div>
        <span
          className={`font-mono text-xs font-semibold tracking-wider uppercase ${
            enrolled ? 'text-[#FAF7F5]' : 'text-[#5D4037]'
          }`}
        >
          {code}
        </span>
      </div>

      {/* Right Badge */}
      {rightBadge && <div className="relative z-10">{rightBadge}</div>}
    </div>
  )
}

export function ProgressRing({
  value = 0,
  size = 44,
  strokeWidth = 4,
  dark = false,
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.18)' : '#EFEBE9'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={dark ? '#FAF7F5' : '#3E2723'}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <span
        className={`absolute font-mono text-[10px] font-semibold ${
          dark ? 'text-white' : 'text-[#3E2723]'
        }`}
      >
        {clamped}%
      </span>
    </div>
  )
}
