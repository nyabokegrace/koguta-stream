// Default starter portraits + auto-discovery of local previous-cohort photos in
// `web/src/assets/cohort/`. Drop 30+ images (.jpg/.png/.webp) into that folder
// or add photo URLs in /admin -> Hall of Fame and they appear automatically.

const localCohortModules = import.meta.glob(
  '../assets/cohort/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}',
  { eager: true, import: 'default' }
)

function humanizeFilename(filePath, index) {
  const base = filePath.split('/').pop()?.replace(/\.[^.]+$/, '') || ''
  const cleaned = base
    .replace(/[-_]+/g, ' ')
    .replace(/\bimg\b|\bdsc\b|\bwa\d+\b/gi, '')
    .trim()
  if (!cleaned || /^\d+$/.test(cleaned)) {
    return `Cohort Member ${String(index + 1).padStart(2, '0')}`
  }
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function getLocalCohortEntries(defaultCohortLabel = '2025 Bar Cohort') {
  return Object.entries(localCohortModules)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([filePath, url], idx) => ({
      id: `local-cohort-${idx + 1}`,
      entry_type: 'alumni',
      cohort_label: defaultCohortLabel,
      name: humanizeFilename(filePath, idx),
      image_url: url,
    }))
}

export const DEFAULT_HALL_OF_FAME_ENTRIES = [
  {
    id: 'showcase-alumni-1',
    entry_type: 'alumni',
    cohort_label: '2025 Bar Cohort',
    name: 'Faith Wanjiku Mwangi',
    image_url: '',
  },
  {
    id: 'showcase-alumni-2',
    entry_type: 'alumni',
    cohort_label: '2025 Bar Cohort',
    name: 'Brian Ochieng Otieno',
    image_url: '',
  },
  {
    id: 'showcase-alumni-3',
    entry_type: 'alumni',
    cohort_label: '2025 Bar Cohort',
    name: 'Amina Hassan Mohamed',
    image_url: '',
  },
  {
    id: 'showcase-alumni-4',
    entry_type: 'alumni',
    cohort_label: '2025 Bar Cohort',
    name: 'Kevin Kipchoge Ruto',
    image_url: '',
  },
]
