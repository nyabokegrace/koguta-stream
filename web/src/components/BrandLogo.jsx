import { Scale } from 'lucide-react'

export default function BrandLogo({ compact = false, light = false, subtitle = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg shadow-xs ${
          light
            ? 'bg-white text-[#3E2723]'
            : 'bg-[#3E2723] text-white'
        }`}
      >
        <Scale className="h-4.5 w-4.5" strokeWidth={2} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`block font-serif text-base font-bold tracking-tight ${
              light ? 'text-white' : 'text-[#3E2723]'
            }`}
          >
            Koguta Academy
          </span>
          {subtitle && (
            <span
              className={`block text-[10px] font-semibold uppercase tracking-[0.14em] ${
                light ? 'text-[#D7CCC8]' : 'text-[#8D6E63]'
              }`}
            >
              KSL Tutelage Program
            </span>
          )}
        </div>
      )}
    </div>
  )
}
