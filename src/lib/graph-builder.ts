import type { Node, Edge } from '@xyflow/react'
import type { SearchResultItem, LawDetail, RegulationNodeData, TopicNodeData, JenisPeraturan } from './types'
import { normalizeJenis, normalizeMatchingPasals } from './types'

function jenisFromFrbrUri(uri: string): JenisPeraturan {
  // /akn/id/act/{type}/{year}/{number} — index 4 is the type segment
  const seg = (uri.split('/')[4] ?? '').replace(/-/g, ' ')
  return normalizeJenis(seg)
}

function relEdgeColor(relType: string): string {
  const t = relType.toLowerCase()
  if (t.includes('cabut')) return '#f87171'
  if (t.includes('laksana')) return '#4ade80'
  if (t.includes('ubah') || t.includes('perubahan')) return '#60a5fa'
  return '#4a4845'
}

export function buildGraph(results: SearchResultItem[], query: string) {
  const nodes: Node[] = []
  const edges: Edge[] = []

  nodes.push({
    id: 'topic',
    type: 'topicNode',
    position: { x: 0, y: 0 },
    data: { label: query } satisfies TopicNodeData,
  })

  const count = results.length
  const angleStep = count > 0 ? (2 * Math.PI) / count : 0
  const radius = count <= 2 ? 200 : count <= 4 ? 260 : Math.max(320, count * 50)

  results.forEach((item, i) => {
    const angle = angleStep * i - Math.PI / 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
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
      } satisfies RegulationNodeData,
    })

    edges.push({
      id: `e-topic-${nodeId}`,
      source: 'topic',
      target: nodeId,
      animated: false,
      style: { stroke: '#3a3835', strokeWidth: 1, opacity: 0.5 },
    })
  })

  return { nodes, edges }
}

export function buildChildNodes(
  parentNode: Node,
  relationships: NonNullable<LawDetail['relationships']>
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = []
  const edges: Edge[] = []

  const MAX = 8
  const items = relationships.slice(0, MAX)
  const count = items.length
  const childW = 190 / 2
  const childH = 65

  // Center of the parent card
  const px = parentNode.position.x + 110
  const py = parentNode.position.y + childH

  // Direction from topic center (0,0) to this parent — children fan outward in this direction
  const outwardAngle = Math.atan2(py, px)

  // Adaptive radius: ensure arc length ≥ count × 200px so nodes don't crowd
  const fanSpread = (Math.PI * 140) / 180
  const minRadius = (count * 200) / fanSpread
  const radius = Math.max(380, minRadius)
  const halfFan = fanSpread / 2

  items.forEach((rel, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1) // 0..1
    const angle = outwardAngle - halfFan + fanSpread * t
    const x = px + Math.cos(angle) * radius - childW
    const y = py + Math.sin(angle) * radius - childH
    const nodeId = `child-${parentNode.id}-${i}`
    const jenis = jenisFromFrbrUri(rel.related_work.frbr_uri)

    nodes.push({
      id: nodeId,
      type: 'regulationNode',
      position: { x, y },
      data: {
        label: rel.related_work.title,
        jenis,
        jenisRaw: jenis,
        tahun: rel.related_work.year,
        status: rel.related_work.status,
        pasalMatch: '',
        snippet: '',
        frbrUri: rel.related_work.frbr_uri,
        workId: 0,
        isChild: true,
        relationLabel: rel.type,
      } satisfies RegulationNodeData,
    })

    edges.push({
      id: `e-${parentNode.id}-${nodeId}`,
      source: parentNode.id,
      target: nodeId,
      animated: false,
      style: {
        stroke: relEdgeColor(rel.type),
        strokeWidth: 1,
        opacity: 0.4,
      },
    })
  })

  return { nodes, edges }
}
