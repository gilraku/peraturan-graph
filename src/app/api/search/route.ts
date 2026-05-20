import { type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')
  const limit = request.nextUrl.searchParams.get('limit') ?? '20'

  if (!q) {
    return Response.json({ error: 'Query tidak boleh kosong' }, { status: 400 })
  }

  const res = await fetch(
    `https://pasal.id/api/v1/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.PASAL_API_KEY}`,
      },
      next: { revalidate: 3600 },
    }
  )

  if (!res.ok) {
    const body = await res.text()
    return Response.json(
      { error: 'Gagal fetch dari pasal.id', detail: body },
      { status: res.status }
    )
  }

  const data = await res.json()
  return Response.json(data, {
    headers: {
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
