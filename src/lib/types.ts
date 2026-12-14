// Actual pasal.id API v1 response shapes (supports both legacy and Discovery API v1 shapes)

export interface MatchingPasal {
  pasal: string
  url: string
}

export interface WorkInfo {
  frbr_uri: string        // e.g. "/akn/id/act/pp/2020/26"
  title: string
  number: string
  year: number
  status: string          // lowercase: "berlaku", "dicabut", "diubah"
  type: string            // uppercase: "UU", "PP", "PERMEN", "PERDA", etc.
  type_name?: string
  id?: number | string
  url?: string
  content_verified?: boolean
  source_url?: string
  source_pdf_url?: string
}

export interface SearchResultItem {
  work_id?: number
  id?: number | string
  snippet?: string | null
  score?: number
  matching_pasals?: string | Array<string | MatchingPasal> | MatchingPasal | null
  best_passage?: MatchingPasal | null
  total_chunks?: number
  work?: WorkInfo
  // Flat Discovery API v1 fields (fallback when `work` is omitted)
  frbr_uri?: string
  title?: string
  number?: string
  year?: number
  status?: string
  status_uncertain?: boolean
  type?: string
  url?: string
}

export interface SearchResult {
  query?: string
  total: number
  results: SearchResultItem[]
  did_you_mean?: Array<string | { work_id: number; similarity: number; work: WorkInfo }>
}

export interface Article {
  id: number
  type: string            // "bab", "pasal", "bagian", etc.
  number: string
  heading: string
  content: string | null
  parent_id: number | null
  sort_order: number
}

export interface LawRelationship {
  type: string
  type_en?: string
  direction?: 'outgoing' | 'incoming'
  related_work: {
    frbr_uri: string
    title: string
    number: string
    year: number
    status: string
    type?: string
    url?: string
  }
}

export interface LawDetail {
  work?: WorkInfo
  articles?: Article[]
  summary?: string
  relationships?: LawRelationship[]
  detail_access?: {
    level: string
    articles_included: boolean
    access_via: string
  }
  mcp_meta?: {
    connected: boolean
    context_tool?: string
    article_tool?: string
    relationship_count: number
    article_count: number
    error?: string
  }
  // Flat metadata fallback
  url?: string
  source_url?: string
}

// Normalize API type → display category
export type JenisPeraturan = 'UU' | 'PP' | 'Perpres' | 'Permen' | 'Perda' | 'Lainnya'

const JENIS_MAP: Record<string, JenisPeraturan> = {
  UU: 'UU',
  PERPPU: 'UU',
  PP: 'PP',
  PERPRES: 'Perpres',
  KEPPRES: 'Perpres',
}

export function normalizeJenis(apiType?: string | null): JenisPeraturan {
  if (!apiType) return 'Lainnya'
  const t = apiType.toUpperCase()
  if (JENIS_MAP[t]) return JENIS_MAP[t]
  if (t.includes('PERMEN') || t.includes('KEPMEN') || t === 'PERUKM' || t === 'PMK' || t === 'POJK') return 'Permen'
  if (t.includes('PERDA') || t === 'PERGUB' || t === 'PERBUP' || t === 'PERWALI' || t === 'QANUN') return 'Perda'
  return 'Lainnya'
}

export function isAktif(status?: string | null): boolean {
  return (status ?? '').toLowerCase() === 'berlaku'
}

// Strip leading slash for use in API URL path
export function frbrUriToPath(frbr_uri: string): string {
  return frbr_uri.startsWith('/') ? frbr_uri.slice(1) : frbr_uri
}

function formatSinglePasalLabel(raw: string): string {
  const clean = raw.trim()
  if (!clean) return ''
  if (/^pasal\s+/i.test(clean)) return clean
  // Bare pasal numbers like "1", "36", "24A" → "Pasal 1", "Pasal 36"
  if (/^\d+[a-zA-Z]*$/.test(clean)) return `Pasal ${clean}`
  return clean
}

// Normalize `matching_pasals` (legacy string OR Discovery API v1 `{ pasal, url }[]`) into safe display text + links
export function normalizeMatchingPasals(
  raw: SearchResultItem['matching_pasals'],
  bestPassage?: MatchingPasal | null
): { label: string; links: MatchingPasal[] } {
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    const links = bestPassage
      ? [{ pasal: formatSinglePasalLabel(bestPassage.pasal), url: bestPassage.url }]
      : []
    return { label: trimmed, links }
  }

  const rawItems: Array<string | MatchingPasal> = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? [raw]
      : []

  const links: MatchingPasal[] = []
  const labels: string[] = []
  const seen = new Set<string>()

  const pushEntry = (entry: string | MatchingPasal | null | undefined) => {
    if (!entry) return
    if (typeof entry === 'string') {
      const formatted = formatSinglePasalLabel(entry)
      if (formatted && !seen.has(formatted)) {
        seen.add(formatted)
        labels.push(formatted)
      }
      return
    }
    if (typeof entry === 'object' && typeof entry.pasal === 'string') {
      const formatted = formatSinglePasalLabel(entry.pasal)
      if (!formatted || seen.has(formatted)) return
      seen.add(formatted)
      labels.push(formatted)
      if (typeof entry.url === 'string' && entry.url) {
        links.push({ pasal: formatted, url: entry.url })
      }
    }
  }

  rawItems.forEach(pushEntry)
  if (labels.length === 0 && bestPassage) {
    pushEntry(bestPassage)
  }

  if (labels.length === 0) {
    return { label: '', links }
  }

  // Format ["Pasal 1", "Pasal 36"] → "Pasal 1, 36" for compact card display
  const allStartWithPasal = labels.every((l) => /^pasal\s+/i.test(l))
  const label = allStartWithPasal
    ? `Pasal ${labels.map((l) => l.replace(/^pasal\s+/i, '')).join(', ')}`
    : labels.join(', ')

  return { label, links }
}

export type LayoutMode = 'radial' | 'hierarchy'

// React Flow node data
export interface RegulationNodeData extends Record<string, unknown> {
  label: string
  jenis: JenisPeraturan
  jenisRaw: string
  tahun: number
  status: string
  pasalMatch: string
  pasalLinks?: MatchingPasal[]
  snippet: string
  frbrUri: string
  url?: string
  workId: number
  depth?: number
  relationCount?: number
  layoutMode?: LayoutMode
  isExpanded?: boolean
  isExpanding?: boolean
  isSelected?: boolean
  isChild?: boolean
  relationLabel?: string
}

export interface TopicNodeData extends Record<string, unknown> {
  label: string
  layoutMode?: LayoutMode
}
