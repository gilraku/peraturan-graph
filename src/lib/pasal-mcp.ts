import type { Article, LawRelationship } from './types'

const MCP_ENDPOINT = process.env.PASAL_MCP_URL ?? 'https://mcp.pasal.id/mcp'
const MCP_PROTOCOL_VERSION = '2025-03-26'

interface JsonRpcResponse {
  jsonrpc?: string
  id?: number | string | null
  result?: Record<string, unknown>
  error?: { code?: number; message?: string; data?: unknown }
}

interface McpToolDef {
  name: string
  description?: string
  inputSchema?: {
    type?: string
    properties?: Record<string, { type?: string; description?: string; enum?: string[] }>
    required?: string[]
  }
}

export interface McpLawContextResult {
  connected: boolean
  contextTool?: string
  articleTool?: string
  summary?: string
  relationships: LawRelationship[]
  articles: Article[]
  error?: string
}

// Cache discovered tools per serverless instance to avoid extra roundtrips
let cachedTools: { tools: McpToolDef[]; expiresAt: number } | null = null
const TOOLS_TTL_MS = 10 * 60 * 1000

function parseSseOrJson(text: string, expectedId?: number): JsonRpcResponse | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return (
          parsed.find((m) => m && typeof m === 'object' && m.id === expectedId) ??
          parsed.find((m) => m && typeof m === 'object' && ('result' in m || 'error' in m)) ??
          null
        )
      }
      return parsed as JsonRpcResponse
    } catch {
      // fall through to SSE parser
    }
  }

  // Streamable HTTP SSE format: lines prefixed with "data:"
  const messages: JsonRpcResponse[] = []
  const events = trimmed.split(/\r?\n\r?\n/)
  for (const ev of events) {
    const dataLines = ev
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
    if (dataLines.length === 0) continue
    const payload = dataLines.join('\n')
    if (payload === '[DONE]') continue
    try {
      messages.push(JSON.parse(payload) as JsonRpcResponse)
    } catch {
      // ignore non-JSON SSE comments/pings
    }
  }

  if (messages.length === 0) return null
  if (expectedId !== undefined) {
    const exact = messages.find((m) => m.id === expectedId)
    if (exact) return exact
  }
  return messages.find((m) => 'result' in m || 'error' in m) ?? messages[messages.length - 1]
}

class PasalMcpSession {
  private token: string
  private sessionId: string | null = null
  private nextId = 1

  constructor(token: string) {
    this.token = token
  }

  private async postRpc(
    method: string,
    params?: Record<string, unknown>,
    isNotification = false
  ): Promise<JsonRpcResponse | null> {
    const id = isNotification ? undefined : this.nextId++
    const body = isNotification
      ? { jsonrpc: '2.0', method, ...(params ? { params } : {}) }
      : { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${this.token}`,
    }
    if (this.sessionId) {
      headers['mcp-session-id'] = this.sessionId
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)

    try {
      const res = await fetch(MCP_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store',
      })

      const sid = res.headers.get('mcp-session-id')
      if (sid) this.sessionId = sid

      if (isNotification) return null

      const rawText = await res.text()
      if (!res.ok) {
        throw new Error(`MCP HTTP ${res.status}: ${rawText.slice(0, 200)}`)
      }

      const parsed = parseSseOrJson(rawText, id)
      if (!parsed) {
        throw new Error('MCP mengembalikan respons kosong/tidak valid')
      }
      if (parsed.error) {
        throw new Error(parsed.error.message ?? `MCP error ${parsed.error.code ?? ''}`)
      }
      return parsed
    } finally {
      clearTimeout(timeout)
    }
  }

  async initialize(): Promise<void> {
    await this.postRpc('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'peraturan-graph', version: '1.0.0' },
    })
    // Best-effort initialized notification
    await this.postRpc('notifications/initialized', undefined, true).catch(() => {})
  }

  async listTools(): Promise<McpToolDef[]> {
    if (cachedTools && cachedTools.expiresAt > Date.now()) {
      return cachedTools.tools
    }
    const res = await this.postRpc('tools/list', {})
    const tools = Array.isArray(res?.result?.tools) ? (res.result.tools as McpToolDef[]) : []
    if (tools.length > 0) {
      cachedTools = { tools, expiresAt: Date.now() + TOOLS_TTL_MS }
    }
    return tools
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    const res = await this.postRpc('tools/call', { name, arguments: args })
    return res?.result ?? null
  }
}

// Convert "/akn/id/act/uu/2020/11" → "uu-11-2020" (and keep frbr_uri as well)
function deriveLawIdentifiers(frbrUri: string): { frbrUri: string; path: string; slug: string } {
  const clean = frbrUri.startsWith('/') ? frbrUri : `/${frbrUri}`
  const path = clean.slice(1)
  const parts = path.split('/')
  // /akn/id/act/{type}/{year}/{number}
  const typeSeg = parts[3] ?? ''
  const yearSeg = parts[4] ?? ''
  const numSeg = parts[5] ?? ''
  const slug = typeSeg && yearSeg && numSeg ? `${typeSeg}-${numSeg}-${yearSeg}` : path
  return { frbrUri: clean, path, slug }
}

function pickLawParamKey(tool: McpToolDef): { key: string; prefersSlug: boolean } {
  const props = tool.inputSchema?.properties ?? {}
  const keys = Object.keys(props)
  const priority = ['frbr_uri', 'law_id', 'law', 'regulation_id', 'uri', 'id', 'slug']
  const found = priority.find((k) => keys.includes(k)) ?? keys[0] ?? 'law'
  const desc = (props[found]?.description ?? '').toLowerCase()
  const prefersSlug =
    found === 'slug' ||
    ((found === 'law' || found === 'law_id') &&
      !desc.includes('akn') &&
      !desc.includes('frbr') &&
      (desc.includes('uu-') || desc.includes('slug')))
  return { key: found, prefersSlug }
}

function extractPayloadFromMcpResult(result: Record<string, unknown> | null): {
  json: Record<string, unknown> | null
  text: string
  isError: boolean
} {
  if (!result) return { json: null, text: '', isError: true }
  const isError = Boolean(result.isError)

  if (result.structuredContent && typeof result.structuredContent === 'object') {
    return {
      json: result.structuredContent as Record<string, unknown>,
      text: JSON.stringify(result.structuredContent),
      isError,
    }
  }

  const content = Array.isArray(result.content) ? result.content : []
  const textParts = content
    .filter((c): c is { type: string; text: string } => Boolean(c && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string'))
    .map((c) => c.text)
  const combined = textParts.join('\n').trim()

  if (!combined) return { json: null, text: '', isError }

  // Try direct JSON or fenced ```json block
  const candidates = [combined]
  const fenceMatch = combined.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenceMatch?.[1]) candidates.unshift(fenceMatch[1].trim())

  for (const candidate of candidates) {
    if (candidate.startsWith('{') || candidate.startsWith('[')) {
      try {
        const parsed = JSON.parse(candidate)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { json: parsed as Record<string, unknown>, text: combined, isError }
        }
        if (Array.isArray(parsed)) {
          return { json: { items: parsed }, text: combined, isError }
        }
      } catch {
        // continue
      }
    }
  }

  return { json: null, text: combined, isError }
}

const GROUP_LABEL_MAP: Record<string, { label: string; direction: 'outgoing' | 'incoming' }> = {
  amends: { label: 'Mengubah', direction: 'outgoing' },
  mengubah: { label: 'Mengubah', direction: 'outgoing' },
  amended_by: { label: 'Diubah oleh', direction: 'incoming' },
  diubah_oleh: { label: 'Diubah oleh', direction: 'incoming' },
  amendments: { label: 'Perubahan', direction: 'incoming' },
  revokes: { label: 'Mencabut', direction: 'outgoing' },
  mencabut: { label: 'Mencabut', direction: 'outgoing' },
  revoked_by: { label: 'Dicabut oleh', direction: 'incoming' },
  dicabut_oleh: { label: 'Dicabut oleh', direction: 'incoming' },
  revocations: { label: 'Pencabutan', direction: 'incoming' },
  implements: { label: 'Melaksanakan', direction: 'outgoing' },
  melaksanakan: { label: 'Melaksanakan', direction: 'outgoing' },
  implemented_by: { label: 'Dilaksanakan oleh', direction: 'incoming' },
  dilaksanakan_oleh: { label: 'Dilaksanakan oleh', direction: 'incoming' },
  implementing: { label: 'Aturan Pelaksana', direction: 'incoming' },
  implementing_regulations: { label: 'Aturan Pelaksana', direction: 'incoming' },
  court_reviews: { label: 'Uji Materi MK', direction: 'incoming' },
  court_decisions: { label: 'Uji Materi MK', direction: 'incoming' },
  mk_decisions: { label: 'Uji Materi MK', direction: 'incoming' },
  judicial_reviews: { label: 'Uji Materi MK', direction: 'incoming' },
  references: { label: 'Merujuk', direction: 'outgoing' },
  referenced_by: { label: 'Dirujuk oleh', direction: 'incoming' },
  basis: { label: 'Dasar Hukum', direction: 'outgoing' },
  legal_basis: { label: 'Dasar Hukum', direction: 'outgoing' },
}

function normalizeRelLabel(raw: string): { label: string; direction: 'outgoing' | 'incoming' } {
  const key = raw.toLowerCase().trim().replace(/[\s-]+/g, '_')
  if (GROUP_LABEL_MAP[key]) return GROUP_LABEL_MAP[key]
  const low = raw.toLowerCase()
  if (low.includes('dicabut')) return { label: raw, direction: 'incoming' }
  if (low.includes('cabut') || low.includes('revok')) return { label: raw || 'Mencabut', direction: 'outgoing' }
  if (low.includes('diubah')) return { label: raw, direction: 'incoming' }
  if (low.includes('ubah') || low.includes('amend')) return { label: raw || 'Mengubah', direction: 'outgoing' }
  if (low.includes('dilaksana')) return { label: raw, direction: 'incoming' }
  if (low.includes('laksana') || low.includes('implement')) return { label: raw || 'Melaksanakan', direction: 'outgoing' }
  if (low.includes('mk') || low.includes('court') || low.includes('putusan')) return { label: raw || 'Uji Materi MK', direction: 'incoming' }
  return { label: raw || 'Terkait', direction: 'outgoing' }
}

function toRelationship(
  rawItem: unknown,
  defaultLabel = 'Terkait',
  defaultDirection: 'outgoing' | 'incoming' = 'outgoing'
): LawRelationship | null {
  if (!rawItem || typeof rawItem !== 'object') return null
  const obj = rawItem as Record<string, unknown>

  const nested =
    (obj.related_work as Record<string, unknown> | undefined) ??
    (obj.related_law as Record<string, unknown> | undefined) ??
    (obj.target as Record<string, unknown> | undefined) ??
    (obj.law as Record<string, unknown> | undefined) ??
    (obj.work as Record<string, unknown> | undefined) ??
    obj

  const rawType =
    (typeof obj.type === 'string' && obj.type) ||
    (typeof obj.relation === 'string' && obj.relation) ||
    (typeof obj.relationship === 'string' && obj.relationship) ||
    (typeof obj.relation_type === 'string' && obj.relation_type) ||
    (typeof obj.predicate === 'string' && obj.predicate) ||
    defaultLabel

  const rawUrl =
    (typeof nested.url === 'string' && nested.url) ||
    (typeof obj.url === 'string' && obj.url) ||
    undefined

  const rawFrbr =
    (typeof nested.frbr_uri === 'string' && nested.frbr_uri) ||
    (typeof obj.frbr_uri === 'string' && obj.frbr_uri) ||
    (typeof nested.uri === 'string' && nested.uri) ||
    (typeof rawUrl === 'string' && rawUrl.includes('/akn/') ? rawUrl.slice(rawUrl.indexOf('/akn/')) : '')

  const rawTitle =
    (typeof nested.title === 'string' && nested.title) ||
    (typeof nested.name === 'string' && nested.name) ||
    (typeof obj.title === 'string' && obj.title) ||
    (typeof obj.case_number === 'string' ? `Putusan MK ${obj.case_number}` : '') ||
    (typeof nested.citation === 'string' && nested.citation) ||
    ''

  if (!rawTitle && !rawFrbr) return null

  const yearRaw = nested.year ?? obj.year
  const yearFromTitle = rawTitle.match(/\b(19\d{2}|20\d{2})\b/)
  const year =
    typeof yearRaw === 'number'
      ? yearRaw
      : typeof yearRaw === 'string' && /^\d{4}$/.test(yearRaw)
        ? Number(yearRaw)
        : yearFromTitle
          ? Number(yearFromTitle[1])
          : 0

  const numberVal =
    typeof nested.number === 'string' || typeof nested.number === 'number'
      ? String(nested.number)
      : typeof obj.number === 'string' || typeof obj.number === 'number'
        ? String(obj.number)
        : ''

  const statusVal =
    (typeof nested.status === 'string' && nested.status) ||
    (typeof obj.status === 'string' && obj.status) ||
    'berlaku'

  const workType =
    (typeof nested.type === 'string' && nested.type !== rawType ? nested.type : undefined) ??
    (typeof nested.law_type === 'string' ? nested.law_type : undefined)

  const norm = normalizeRelLabel(rawType)
  const direction =
    obj.direction === 'incoming' || obj.direction === 'outgoing'
      ? obj.direction
      : rawType === defaultLabel
        ? defaultDirection
        : norm.direction

  return {
    type: norm.label,
    type_en: typeof obj.type_en === 'string' ? obj.type_en : undefined,
    direction,
    related_work: {
      frbr_uri: rawFrbr,
      title: rawTitle || rawFrbr,
      number: numberVal,
      year,
      status: statusVal,
      type: workType,
      url: rawUrl,
    },
  }
}

export function extractRelationshipsFromJson(data: Record<string, unknown> | null): LawRelationship[] {
  if (!data) return []
  const collected: LawRelationship[] = []

  const processGroupObject = (groupObj: Record<string, unknown>) => {
    for (const [key, val] of Object.entries(groupObj)) {
      if (!Array.isArray(val)) continue
      const mapped = GROUP_LABEL_MAP[key.toLowerCase()] ?? { label: key, direction: 'outgoing' as const }
      for (const entry of val) {
        const rel = toRelationship(entry, mapped.label, mapped.direction)
        if (rel) collected.push(rel)
      }
    }
  }

  // Case 1: top-level `relationships` is an array or grouped object
  const relField = data.relationships ?? data.relations ?? data.lineage ?? data.graph
  if (Array.isArray(relField)) {
    for (const entry of relField) {
      const rel = toRelationship(entry)
      if (rel) collected.push(rel)
    }
  } else if (relField && typeof relField === 'object') {
    processGroupObject(relField as Record<string, unknown>)
  }

  // Case 2: relationship groups directly at top level or inside `status` / `context`
  for (const container of [data, data.status, data.context, data.data]) {
    if (!container || typeof container !== 'object' || Array.isArray(container)) continue
    const rec = container as Record<string, unknown>
    for (const key of Object.keys(GROUP_LABEL_MAP)) {
      const val = rec[key]
      if (!Array.isArray(val)) continue
      const mapped = GROUP_LABEL_MAP[key]
      for (const entry of val) {
        const rel = toRelationship(entry, mapped.label, mapped.direction)
        if (rel) collected.push(rel)
      }
    }
  }

  return deduplicateRelationships(collected)
}

function extractRelationshipsFromMarkdown(text: string): LawRelationship[] {
  if (!text) return []
  const lines = text.split(/\r?\n/)
  const collected: LawRelationship[] = []
  let currentLabel: string | null = null
  let currentDir: 'outgoing' | 'incoming' = 'outgoing'

  const sectionMatchers: Array<{ re: RegExp; label: string; dir: 'outgoing' | 'incoming' }> = [
    { re: /diubah\s+oleh|amended\s+by/i, label: 'Diubah oleh', dir: 'incoming' },
    { re: /mengubah|amends/i, label: 'Mengubah', dir: 'outgoing' },
    { re: /dicabut\s+oleh|revoked\s+by/i, label: 'Dicabut oleh', dir: 'incoming' },
    { re: /mencabut|revokes/i, label: 'Mencabut', dir: 'outgoing' },
    { re: /dilaksanakan\s+oleh|aturan\s+pelaksana|implementing/i, label: 'Dilaksanakan oleh', dir: 'incoming' },
    { re: /melaksanakan|implements/i, label: 'Melaksanakan', dir: 'outgoing' },
    { re: /putusan\s+mk|uji\s+materi|court\s+review/i, label: 'Uji Materi MK', dir: 'incoming' },
    { re: /relasi|relationships|related/i, label: 'Terkait', dir: 'outgoing' },
  ]

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    // Heading or bold section title
    if (/^(#{1,4}\s+|\*\*)/.test(line)) {
      const matched = sectionMatchers.find((m) => m.re.test(line))
      if (matched) {
        currentLabel = matched.label
        currentDir = matched.dir
        continue
      }
      if (/^#{1,3}\s+/.test(line)) {
        currentLabel = null
      }
    }

    if (!currentLabel) continue
    if (!/^[-*•]\s+/.test(line)) continue

    const itemText = line.replace(/^[-*•]\s+/, '').trim()
    if (itemText.length < 4 || /^(tidak ada|none|-)$/i.test(itemText)) continue

    const linkMatch = itemText.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/akn\/[^\s)]+)\)/)
    const title = (linkMatch ? linkMatch[1] : itemText).replace(/\*\*/g, '').trim()
    const url = linkMatch ? linkMatch[2] : undefined
    const frbrMatch = itemText.match(/\/akn\/[^\s)\]]+/)
    const frbrUri = frbrMatch ? frbrMatch[0] : ''
    const yearMatch = title.match(/\b(19\d{2}|20\d{2})\b/)
    const status = /dicabut/i.test(itemText) ? 'dicabut' : /diubah/i.test(itemText) ? 'diubah' : 'berlaku'

    collected.push({
      type: currentLabel,
      direction: currentDir,
      related_work: {
        frbr_uri: frbrUri,
        title,
        number: '',
        year: yearMatch ? Number(yearMatch[1]) : 0,
        status,
        url,
      },
    })
  }

  return deduplicateRelationships(collected)
}

export function deduplicateRelationships(items: LawRelationship[]): LawRelationship[] {
  const seen = new Set<string>()
  const result: LawRelationship[] = []
  for (const item of items) {
    const targetKey = (item.related_work.frbr_uri || item.related_work.title).toLowerCase().trim()
    if (!targetKey) continue
    const key = `${item.type.toLowerCase()}::${targetKey}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

function extractSummary(json: Record<string, unknown> | null): string | undefined {
  if (!json) return undefined
  for (const key of ['summary', 'ringkasan', 'abstract', 'description']) {
    const val = json[key]
    if (typeof val === 'string' && val.trim().length > 10) return val.trim()
  }
  const nested = json.law ?? json.work ?? json.context
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const rec = nested as Record<string, unknown>
    if (typeof rec.summary === 'string' && rec.summary.trim().length > 10) return rec.summary.trim()
  }
  return undefined
}

function extractArticlesFromMcp(
  payload: { json: Record<string, unknown> | null; text: string },
  fallbackNumber: string
): Article[] {
  const articles: Article[] = []
  if (payload.json) {
    const rawList =
      (Array.isArray(payload.json.articles) && payload.json.articles) ||
      (Array.isArray(payload.json.pasals) && payload.json.pasals) ||
      (Array.isArray(payload.json.provisions) && payload.json.provisions) ||
      (Array.isArray(payload.json.items) && payload.json.items) ||
      null

    if (rawList) {
      rawList.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object') return
        const rec = entry as Record<string, unknown>
        const content =
          (typeof rec.content === 'string' && rec.content) ||
          (typeof rec.text === 'string' && rec.text) ||
          (typeof rec.body === 'string' && rec.body) ||
          null
        if (!content) return
        const numRaw = rec.number ?? rec.pasal ?? rec.article ?? fallbackNumber
        const num = String(numRaw).replace(/^pasal\s+/i, '').trim() || fallbackNumber
        articles.push({
          id: typeof rec.id === 'number' ? rec.id : idx + 1,
          type: 'pasal',
          number: num,
          heading: typeof rec.heading === 'string' ? rec.heading : `Pasal ${num}`,
          content: content.trim(),
          parent_id: null,
          sort_order: idx,
        })
      })
      if (articles.length > 0) return articles
    }

    const singleContent =
      (typeof payload.json.content === 'string' && payload.json.content) ||
      (typeof payload.json.text === 'string' && payload.json.text) ||
      (typeof payload.json.pasal_text === 'string' && payload.json.pasal_text) ||
      null
    if (singleContent) {
      return [
        {
          id: 1,
          type: 'pasal',
          number: fallbackNumber,
          heading: `Pasal ${fallbackNumber}`,
          content: singleContent.trim(),
          parent_id: null,
          sort_order: 0,
        },
      ]
    }
  }

  if (payload.text && payload.text.length > 15 && !payload.text.startsWith('{')) {
    return [
      {
        id: 1,
        type: 'pasal',
        number: fallbackNumber,
        heading: `Pasal ${fallbackNumber}`,
        content: payload.text.trim(),
        parent_id: null,
        sort_order: 0,
      },
    ]
  }

  return []
}

export async function fetchMcpLawContext(
  frbrUri: string,
  pasalNumbers: string[] = []
): Promise<McpLawContextResult> {
  const token = process.env.PASAL_API_KEY
  if (!token) {
    return { connected: false, relationships: [], articles: [], error: 'PASAL_API_KEY tidak tersedia' }
  }

  const ids = deriveLawIdentifiers(frbrUri)
  const session = new PasalMcpSession(token)

  try {
    await session.initialize()
    const tools = await session.listTools()

    const contextTool =
      tools.find((t) => t.name === 'get_law_context') ??
      tools.find((t) => t.name === 'get_law_status') ??
      tools.find((t) => /context|status|relation/i.test(t.name))

    const articleTool =
      tools.find((t) => t.name === 'read_law') ??
      tools.find((t) => t.name === 'get_pasal') ??
      tools.find((t) => /read_law|pasal/i.test(t.name))

    let relationships: LawRelationship[] = []
    let summary: string | undefined
    const articles: Article[] = []

    // 1. Fetch law context & relationships
    if (contextTool) {
      const { key, prefersSlug } = pickLawParamKey(contextTool)
      const primaryId = prefersSlug ? ids.slug : ids.frbrUri
      const fallbackId = prefersSlug ? ids.frbrUri : ids.slug

      const callContext = async (lawVal: string, extra?: Record<string, unknown>) => {
        const args: Record<string, unknown> = { [key]: lawVal, ...extra }
        const res = await session.callTool(contextTool.name, args)
        return extractPayloadFromMcpResult(res)
      }

      let payload = await callContext(primaryId)
      if ((payload.isError || (!payload.json && !payload.text)) && fallbackId !== primaryId) {
        payload = await callContext(fallbackId)
      }

      summary = extractSummary(payload.json)
      relationships = payload.json
        ? extractRelationshipsFromJson(payload.json)
        : extractRelationshipsFromMarkdown(payload.text)

      // If `get_law_context` supports a `mode` parameter and didn't include relationships yet, request mode="relationships"
      const modeProp = contextTool.inputSchema?.properties?.mode
      if (relationships.length === 0 && modeProp) {
        const relPayload = await callContext(primaryId, { mode: 'relationships' }).catch(() => null)
        if (relPayload && !relPayload.isError) {
          relationships = relPayload.json
            ? extractRelationshipsFromJson(relPayload.json)
            : extractRelationshipsFromMarkdown(relPayload.text)
        }
      }
    }

    // 2. Fetch matching pasal texts (capped to first 3 pasals for latency & token efficiency)
    const uniquePasals = Array.from(
      new Set(pasalNumbers.map((p) => p.replace(/^pasal\s+/i, '').trim()).filter(Boolean))
    ).slice(0, 3)

    if (articleTool && uniquePasals.length > 0) {
      const { key: lawKey, prefersSlug } = pickLawParamKey(articleTool)
      const props = articleTool.inputSchema?.properties ?? {}
      const propKeys = Object.keys(props)
      const selectorKey =
        ['selector', 'pasal_number', 'pasal', 'article', 'articles', 'range'].find((k) =>
          propKeys.includes(k)
        ) ?? 'selector'
      const lawVal = prefersSlug ? ids.slug : ids.frbrUri

      if (selectorKey === 'selector') {
        // `read_law` accepts selectors like "pasal 1, 36" or single "pasal 1"
        const results = await Promise.all(
          uniquePasals.map(async (num, idx) => {
            try {
              const res = await session.callTool(articleTool.name, {
                [lawKey]: lawVal,
                [selectorKey]: `pasal ${num}`,
              })
              const parsed = extractPayloadFromMcpResult(res)
              if (parsed.isError) return []
              return extractArticlesFromMcp(parsed, num).map((a) => ({
                ...a,
                id: idx * 100 + a.id,
              }))
            } catch {
              return []
            }
          })
        )
        results.flat().forEach((a) => articles.push(a))
      } else {
        const results = await Promise.all(
          uniquePasals.map(async (num, idx) => {
            try {
              const res = await session.callTool(articleTool.name, {
                [lawKey]: lawVal,
                [selectorKey]: num,
              })
              const parsed = extractPayloadFromMcpResult(res)
              if (parsed.isError) return []
              return extractArticlesFromMcp(parsed, num).map((a) => ({
                ...a,
                id: idx * 100 + a.id,
              }))
            } catch {
              return []
            }
          })
        )
        results.flat().forEach((a) => articles.push(a))
      }
    }

    return {
      connected: true,
      contextTool: contextTool?.name,
      articleTool: articleTool?.name,
      summary,
      relationships,
      articles,
    }
  } catch (err) {
    return {
      connected: false,
      relationships: [],
      articles: [],
      error: err instanceof Error ? err.message : 'Gagal terhubung ke MCP pasal.id',
    }
  }
}
