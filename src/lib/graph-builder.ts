import { MarkerType, type Node, type Edge } from '@xyflow/react'
import type {
  SearchResultItem,
  LawRelationship,
  RegulationNodeData,
  TopicNodeData,
  JenisPeraturan,
  LayoutMode,
} from './types'
import { normalizeJenis, normalizeMatchingPasals } from './types'

export const JENIS_ACCENT: Record<JenisPeraturan, string> = {
  UU:      '#a78bfa',
  PP:      '#60a5fa',
  Perpres: '#34d399',
  Permen:  '#4ade80',
  Perda:   '#fbbf24',
  Lainnya: '#a8a29e',
}

export const HIERARCHY_ORDER: JenisPeraturan[] = [
  'UU',
  'PP',
  'Perpres',
  'Permen',
  'Perda',
  'Lainnya',
]

export const HIERARCHY_LABELS: Record<JenisPeraturan, string> = {
  UU:      'UU / Perppu',
  PP:      'PP',
  Perpres: 'Perpres',
  Permen:  'Permen',
  Perda:   'Perda',
  Lainnya: 'Lainnya',
}

export const REL_LEGEND = [
  { key: 'ubah', label: 'Mengubah / Diubah', color: '#60a5fa' },
  { key: 'cabut', label: 'Mencabut / Dicabut', color: '#f87171' },
  { key: 'laksana', label: 'Pelaksana', color: '#4ade80' },
  { key: 'mk', label: 'Uji Materi MK', color: '#f59e0b' },
] as const

export function relEdgeColor(relType: string): string {
  const t = relType.toLowerCase()
  if (t.includes('cabut') || t.includes('revok')) return '#f87171'
  if (t.includes('laksana') || t.includes('implement')) return '#4ade80'
  if (t.includes('ubah') || t.includes('perubahan') || t.includes('amend')) return '#60a5fa'
  if (t.includes('mk') || t.includes('uji materi') || t.includes('putusan') || t.includes('court')) return '#f59e0b'
  return '#a8a29e'
}

export function inferJenis(
  apiType?: string,
  frbrUri?: string,
  title?: string
): { jenis: JenisPeraturan; jenisRaw: string } {
  if (apiType) {
    return { jenis: normalizeJenis(apiType), jenisRaw: apiType.toUpperCase() }
  }
  if (frbrUri) {
    // /akn/id/act/{type}/{year}/{number} — index 4 is the type segment
    const seg = (frbrUri.split('/')[4] ?? '').replace(/-/g, ' ').trim()
    if (seg) {
      return { jenis: normalizeJenis(seg), jenisRaw: seg.toUpperCase() }
    }
  }
  const t = (title ?? '').toLowerCase()
  if (t.includes('undang-undang') || t.startsWith('uu ') || t.includes('perppu')) {
    return { jenis: 'UU', jenisRaw: 'UU' }
  }
  if (t.includes('peraturan pemerintah') || t.startsWith('pp ')) {
    return { jenis: 'PP', jenisRaw: 'PP' }
  }
  if (t.includes('peraturan presiden') || t.includes('keputusan presiden') || t.startsWith('perpres')) {
    return { jenis: 'Perpres', jenisRaw: 'PERPRES' }
  }
  if (t.includes('peraturan menteri') || t.includes('keputusan menteri') || t.startsWith('permen') || t.startsWith('pmk')) {
    return { jenis: 'Permen', jenisRaw: 'PERMEN' }
  }
  if (t.includes('peraturan daerah') || t.includes('peraturan gubernur') || t.includes('peraturan bupati') || t.includes('peraturan walikota') || t.startsWith('perda')) {
    return { jenis: 'Perda', jenisRaw: 'PERDA' }
  }
  if (t.includes('putusan mk') || t.includes('mahkamah konstitusi')) {
    return { jenis: 'Lainnya', jenisRaw: 'PUTUSAN MK' }
  }
  return { jenis: 'Lainnya', jenisRaw: 'LAINNYA' }
}

export function getCanonicalLawKey(frbrUri?: string, title?: string): string {
  const uri = (frbrUri ?? '').trim().toLowerCase()
  if (uri) return uri.startsWith('/') ? uri : `/${uri}`
  return `title:${(title ?? '').toLowerCase().replace(/\s+/g, ' ').trim()}`
}

function makeRelationEdge(sourceId: string, targetId: string, relType: string): Edge {
  const color = relEdgeColor(relType)
  const slug = relType.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return {
    id: `e-rel-${sourceId}-${targetId}-${slug}`,
    source: sourceId,
    target: targetId,
    animated: false,
    label: relType,
    labelStyle: {
      fill: color,
      fontSize: 9.5,
      fontWeight: 500,
    },
    labelBgStyle: {
      fill: '#161514',
      fillOpacity: 0.92,
      stroke: '#272624',
      strokeWidth: 1,
    },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 6,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color,
      width: 14,
      height: 14,
    },
    style: {
      stroke: color,
      strokeWidth: 1.5,
      opacity: 0.72,
    },
    data: {
      isRelationEdge: true,
      relType,
    },
  }
}

export function buildGraph(results: SearchResultItem[], query: string) {
  const nodes: Node[] = []
  const edges: Edge[] = []

  nodes.push({
    id: 'topic',
    type: 'topicNode',
    position: { x: -55, y: -55 },
    data: { label: query } satisfies TopicNodeData,
  })

  const seenKeys = new Set<string>()
  const uniqueResults: SearchResultItem[] = []
  for (const item of results) {
    const work = item.work
    const url = item.url ?? work?.url
    const frbrUri =
      work?.frbr_uri ??
      item.frbr_uri ??
      (typeof url === 'string' && url.includes('/akn/') ? url.slice(url.indexOf('/akn/')) : '')
    const title = work?.title ?? item.title ?? 'Tanpa judul'
    const key = getCanonicalLawKey(frbrUri, title)
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    uniqueResults.push(item)
  }

  const count = uniqueResults.length
  const angleStep = count > 0 ? (2 * Math.PI) / count : 0
  const radius = count <= 2 ? 220 : count <= 4 ? 280 : Math.max(360, count * 52)

  uniqueResults.forEach((item, i) => {
    const angle = angleStep * i - Math.PI / 2
    const x = Math.cos(angle) * radius - 110
    const y = Math.sin(angle) * radius - 65
    const work = item.work
    const workId = typeof item.work_id === 'number'
      ? item.work_id
      : typeof work?.id === 'number'
        ? work.id
        : i
    const rawId = item.work_id ?? work?.id ?? item.id ?? i
    const nodeId = `work-${rawId}`

    const title = work?.title ?? item.title ?? 'Tanpa judul'
    const typeRaw = work?.type ?? item.type ?? 'Lainnya'
    const year = work?.year ?? item.year ?? 0
    const status = work?.status ?? item.status ?? 'berlaku'
    const url = item.url ?? work?.url
    const frbrUri =
      work?.frbr_uri ??
      item.frbr_uri ??
      (typeof url === 'string' && url.includes('/akn/') ? url.slice(url.indexOf('/akn/')) : '')
    const { label: pasalMatch, links: pasalLinks } = normalizeMatchingPasals(
      item.matching_pasals,
      item.best_passage
    )

    nodes.push({
      id: nodeId,
      type: 'regulationNode',
      position: { x, y },
      data: {
        label: title,
        jenis: normalizeJenis(typeRaw),
        jenisRaw: typeRaw,
        tahun: year,
        status,
        pasalMatch,
        pasalLinks,
        snippet: typeof item.snippet === 'string' ? item.snippet : '',
        frbrUri,
        url,
        workId,
        depth: 0,
      } satisfies RegulationNodeData,
    })

    edges.push({
      id: `e-topic-${nodeId}`,
      source: 'topic',
      target: nodeId,
      animated: false,
      style: { stroke: '#3a3835', strokeWidth: 1, opacity: 0.45 },
      data: { isTopicEdge: true },
    })
  })

  return { nodes, edges }
}

function resolveNonOverlappingPos(
  initialX: number,
  initialY: number,
  angle: number,
  occupied: Array<{ x: number; y: number }>
): { x: number; y: number } {
  let x = initialX
  let y = initialY
  const minDistX = 225
  const minDistY = 140

  for (let attempt = 0; attempt < 8; attempt++) {
    const collides = occupied.some(
      (p) => Math.abs(p.x - x) < minDistX && Math.abs(p.y - y) < minDistY
    )
    if (!collides) break
    x += Math.cos(angle) * 140
    y += Math.sin(angle) * 140
  }

  return { x, y }
}

export interface MergeRelationshipsResult {
  newNodes: Node[]
  newEdges: Edge[]
  targetNodeIds: string[]
}

// Multi-level + cross-linking relationship expansion
export function mergeRelationshipsIntoGraph(
  existingNodes: Node[],
  existingEdges: Edge[],
  parentNode: Node,
  relationships: LawRelationship[],
  maxNewNodes = 10
): MergeRelationshipsResult {
  const parentData = parentNode.data as unknown as RegulationNodeData
  const parentKey = getCanonicalLawKey(parentData.frbrUri, parentData.label)
  const parentDepth = parentData.depth ?? 0

  const keyToNode = new Map<string, Node>()
  const occupied: Array<{ x: number; y: number }> = []

  for (const n of existingNodes) {
    occupied.push({ x: n.position.x, y: n.position.y })
    if (n.type !== 'regulationNode') continue
    const d = n.data as unknown as RegulationNodeData
    keyToNode.set(getCanonicalLawKey(d.frbrUri, d.label), n)
  }

  const existingEdgeKeys = new Set(
    existingEdges.map((e) => `${e.source}::${e.target}::${String(e.label ?? '').toLowerCase()}`)
  )

  const newNodes: Node[] = []
  const newEdges: Edge[] = []
  const targetNodeIds: string[] = []

  // Separate cross-links (already on canvas) from brand-new nodes so we can fan new nodes evenly
  const toCrossLink: Array<{ rel: LawRelationship; targetNode: Node }> = []
  const toCreate: LawRelationship[] = []
  const pendingCreateKeys = new Set<string>()

  for (const rel of relationships) {
    const targetKey = getCanonicalLawKey(rel.related_work.frbr_uri, rel.related_work.title)
    if (!targetKey || targetKey === parentKey) continue

    const existingTarget = keyToNode.get(targetKey)
    if (existingTarget) {
      toCrossLink.push({ rel, targetNode: existingTarget })
    } else if (!pendingCreateKeys.has(targetKey) && toCreate.length < maxNewNodes) {
      pendingCreateKeys.add(targetKey)
      toCreate.push(rel)
    }
  }

  // 1. Add cross-link edges to existing nodes (no duplicate nodes!)
  for (const { rel, targetNode } of toCrossLink) {
    targetNodeIds.push(targetNode.id)
    const edgeKey = `${parentNode.id}::${targetNode.id}::${rel.type.toLowerCase()}`
    if (!existingEdgeKeys.has(edgeKey)) {
      existingEdgeKeys.add(edgeKey)
      newEdges.push(makeRelationEdge(parentNode.id, targetNode.id, rel.type))
    }
  }

  // 2. Spawn new nodes fanned outward from parentNode
  const count = toCreate.length
  const px = parentNode.position.x + 110
  const py = parentNode.position.y + 65
  const outwardAngle = Math.atan2(py, px)
  const fanSpread = (Math.PI * Math.min(160, Math.max(70, count * 28))) / 180
  const minRadius = count > 1 ? (count * 220) / fanSpread : 340
  const radius = Math.max(360, minRadius)
  const halfFan = fanSpread / 2

  toCreate.forEach((rel, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1)
    const angle = outwardAngle - halfFan + fanSpread * t
    const rawX = px + Math.cos(angle) * radius - 95
    const rawY = py + Math.sin(angle) * radius - 65
    const pos = resolveNonOverlappingPos(rawX, rawY, angle, occupied)
    occupied.push(pos)

    const targetKey = getCanonicalLawKey(rel.related_work.frbr_uri, rel.related_work.title)
    const safeIdSuffix = targetKey.replace(/[^a-z0-9]+/g, '-').slice(0, 48)
    const nodeId = `rel-${safeIdSuffix}-${i}`
    const { jenis, jenisRaw } = inferJenis(
      rel.related_work.type,
      rel.related_work.frbr_uri,
      rel.related_work.title
    )

    const newNode: Node = {
      id: nodeId,
      type: 'regulationNode',
      position: pos,
      data: {
        label: rel.related_work.title,
        jenis,
        jenisRaw,
        tahun: rel.related_work.year,
        status: rel.related_work.status || 'berlaku',
        pasalMatch: '',
        snippet: '',
        frbrUri: rel.related_work.frbr_uri,
        url: rel.related_work.url,
        workId: 0,
        depth: parentDepth + 1,
        isChild: true,
        relationLabel: rel.type,
      } satisfies RegulationNodeData,
    }

    newNodes.push(newNode)
    keyToNode.set(targetKey, newNode)
    targetNodeIds.push(nodeId)

    const edgeKey = `${parentNode.id}::${nodeId}::${rel.type.toLowerCase()}`
    if (!existingEdgeKeys.has(edgeKey)) {
      existingEdgeKeys.add(edgeKey)
      newEdges.push(makeRelationEdge(parentNode.id, nodeId, rel.type))
    }
  })

  return { newNodes, newEdges, targetNodeIds }
}

// Arrange nodes into Indonesian legislative hierarchy tiers (UU → PP → Perpres → Permen → Perda → Lainnya)
export function applyHierarchyLayout(nodes: Node[]): Node[] {
  const buckets = new Map<JenisPeraturan, Node[]>()
  for (const jenis of HIERARCHY_ORDER) {
    buckets.set(jenis, [])
  }

  let topicNode: Node | null = null
  for (const node of nodes) {
    if (node.type === 'topicNode') {
      topicNode = node
      continue
    }
    if (node.type !== 'regulationNode') continue
    const data = node.data as unknown as RegulationNodeData
    const bucket = buckets.get(data.jenis) ?? buckets.get('Lainnya')!
    bucket.push(node)
  }

  const X_GAP = 255
  const Y_GAP = 215
  const posById = new Map<string, { x: number; y: number }>()

  let rowIdx = 0
  for (const jenis of HIERARCHY_ORDER) {
    const rowNodes = buckets.get(jenis) ?? []
    if (rowNodes.length === 0) continue

    // Chronological left → right within each legislative tier
    const sorted = [...rowNodes].sort((a, b) => {
      const da = a.data as unknown as RegulationNodeData
      const db = b.data as unknown as RegulationNodeData
      const yearDiff = (da.tahun || 9999) - (db.tahun || 9999)
      if (yearDiff !== 0) return yearDiff
      return da.label.localeCompare(db.label)
    })

    const totalWidth = (sorted.length - 1) * X_GAP
    const startX = -totalWidth / 2 - 110
    const y = rowIdx * Y_GAP

    sorted.forEach((n, idx) => {
      posById.set(n.id, { x: startX + idx * X_GAP, y })
    })
    rowIdx++
  }

  if (topicNode) {
    posById.set(topicNode.id, { x: -55, y: -185 })
  }

  return nodes.map((n) => {
    const pos = posById.get(n.id)
    return pos ? { ...n, position: pos } : n
  })
}

export function applyLayoutMode(
  nodes: Node[],
  mode: LayoutMode,
  radialPositions: Map<string, { x: number; y: number }>
): Node[] {
  if (mode === 'hierarchy') {
    return applyHierarchyLayout(nodes)
  }
  return nodes.map((n) => {
    const saved = radialPositions.get(n.id)
    return saved ? { ...n, position: saved } : n
  })
}
