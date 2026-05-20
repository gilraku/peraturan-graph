import { type NextRequest } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  // frbr_uri from search results starts with "/", but the API path needs it without the leading slash
  // e.g. "/akn/id/act/pp/2020/26" → "akn/id/act/pp/2020/26"
  const path = id.startsWith('/') ? id.slice(1) : id

  const res = await fetch(`https://pasal.id/api/v1/laws/${path}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${process.env.PASAL_API_KEY}`,
    },
    next: { revalidate: 86400 },
  })

  if (!res.ok) {
    return Response.json({ error: 'Peraturan tidak ditemukan' }, { status: res.status })
  }

  const data = await res.json()
  return Response.json(data, {
    headers: {
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  })
}
