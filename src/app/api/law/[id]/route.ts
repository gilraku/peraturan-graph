import { type NextRequest } from 'next/server'
import {
  fetchMcpLawContext,
  extractRelationshipsFromJson,
  deduplicateRelationships,
} from '@/lib/pasal-mcp'
import type { Article, LawDetail } from '@/lib/types'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  // frbr_uri from search results starts with "/", but the REST path needs it without the leading slash
  // e.g. "/akn/id/act/pp/2020/26" → "akn/id/act/pp/2020/26"
  const path = id.startsWith('/') ? id.slice(1) : id
  const frbrUri = `/${path}`

  const pasalsParam = req.nextUrl.searchParams.get('pasals') ?? ''
  const pasalNumbers = pasalsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  // Fetch REST Discovery metadata and MCP context (relationships + pasal text) in parallel
  const [restRes, mcpResult] = await Promise.all([
    fetch(`https://pasal.id/api/v1/laws/${path}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.PASAL_API_KEY}`,
      },
      next: { revalidate: 86400 },
    }).catch(() => null),
    fetchMcpLawContext(frbrUri, pasalNumbers),
  ])

  let restData: Record<string, unknown> | null = null
  if (restRes && restRes.ok) {
    restData = (await restRes.json().catch(() => null)) as Record<string, unknown> | null
  }

  if (!restData && !mcpResult.connected) {
    return Response.json(
      {
        error: 'Peraturan tidak ditemukan',
        detail: mcpResult.error,
      },
      { status: restRes?.status && restRes.status >= 400 ? restRes.status : 502 }
    )
  }

  const restRelationships = extractRelationshipsFromJson(restData)
  const mergedRelationships = deduplicateRelationships([
    ...restRelationships,
    ...mcpResult.relationships,
  ])

  const restArticles = Array.isArray(restData?.articles)
    ? (restData.articles as Article[]).filter((a) => Boolean(a?.content))
    : []
  const mergedArticles = restArticles.length > 0 ? restArticles : mcpResult.articles

  const payload: LawDetail = {
    ...(restData ? (restData as Partial<LawDetail>) : {}),
    summary: mcpResult.summary ?? (typeof restData?.summary === 'string' ? restData.summary : undefined),
    articles: mergedArticles,
    relationships: mergedRelationships,
    mcp_meta: {
      connected: mcpResult.connected,
      context_tool: mcpResult.contextTool,
      article_tool: mcpResult.articleTool,
      relationship_count: mergedRelationships.length,
      article_count: mergedArticles.length,
      ...(mcpResult.error ? { error: mcpResult.error } : {}),
    },
  }

  return Response.json(payload, {
    headers: {
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
