import { Scale } from 'lucide-react'

export default function BrandLogo({ compact = false, light = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          light
            ? 'bg-white text-[#4E342E]'
            : 'bg-[#4E342E] text-white'
        }`}
      >
        <Scale className="h-4.5 w-4.5" strokeWidth={2.2} />
      </div>
      {!compact && (
        <span
          className={`text-base font-bold tracking-tight ${
            light ? 'text-white' : 'text-[#3E2723]'
          }`}
        >
          Koguta Academy
        </span>
      )}
    </div>
  )
}
