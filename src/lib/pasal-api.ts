import type { SearchResult, LawDetail } from './types'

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

export async function fetchLawDetail(frbrUri: string): Promise<LawDetail> {
  // frbrUri may start with "/" — encode the whole path for the route segment
  const encoded = encodeURIComponent(frbrUri)
  const res = await fetch(`/api/law/${encoded}`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error ?? `Gagal mengambil detail peraturan (${res.status})`)
  }
  return res.json()
}
