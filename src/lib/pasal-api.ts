import type { SearchResult, LawDetail } from './types'

const detailCache = new Map<string, Promise<LawDetail>>()

export async function searchPeraturan(query: string, limit = 20): Promise<SearchResult> {
  const res = await fetch(
    `/api/search?q=${encodeURIComponent(query)}&limit=${limit}`
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error ?? `Search gagal (${res.status})`)
  }
  return res.json()
}

export function fetchLawDetail(
  frbrUri: string,
  pasalNumbers: string[] = []
): Promise<LawDetail> {
  const cleanPasals = Array.from(
    new Set(pasalNumbers.map((s) => s.replace(/^pasal\s+/i, '').trim()).filter(Boolean))
  ).slice(0, 3)

  const cacheKey = `${frbrUri}::${cleanPasals.join(',')}`
  const cached = detailCache.get(cacheKey)
  if (cached) return cached

  const encoded = encodeURIComponent(frbrUri)
  const qs = cleanPasals.length > 0
    ? `?pasals=${encodeURIComponent(cleanPasals.join(','))}`
    : ''

  const promise = fetch(`/api/law/${encoded}${qs}`)
    .then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error ?? `Gagal mengambil detail peraturan (${res.status})`)
      }
      return res.json() as Promise<LawDetail>
    })
    .catch((err) => {
      detailCache.delete(cacheKey)
      throw err
    })

  detailCache.set(cacheKey, promise)
  return promise
}

export function extractPasalNumbers(pasalMatch?: string): string[] {
  if (!pasalMatch || typeof pasalMatch !== 'string') return []
  return pasalMatch
    .replace(/Pasal\s*/gi, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
