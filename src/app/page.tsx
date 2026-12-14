'use client'
import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import {
  applyNodeChanges,
  type Node,
  type Edge,
  type NodeMouseHandler,
  type OnNodesChange,
} from '@xyflow/react'
import { AlertCircle, ArrowLeft, GitFork, Network, RotateCcw, ShieldCheck } from 'lucide-react'
import SearchBar from '@/components/SearchBar'
import DetailPanel from '@/components/panels/DetailPanel'
import { searchPeraturan, fetchLawDetail, extractPasalNumbers } from '@/lib/pasal-api'
import {
  buildGraph,
  mergeRelationshipsIntoGraph,
  applyLayoutMode,
  HIERARCHY_ORDER,
  HIERARCHY_LABELS,
  JENIS_ACCENT,
  REL_LEGEND,
} from '@/lib/graph-builder'
import {
  isAktif,
  type JenisPeraturan,
  type LayoutMode,
  type LawRelationship,
  type RegulationNodeData,
} from '@/lib/types'

const RegulationGraph = dynamic(() => import('@/components/RegulationGraph'), {
  ssr: false,
  loading: () => <GraphSkeleton />,
})

const LOADING_STEPS = [
  'Menghubungkan ke pangkalan data hukum...',
  'Mengambil pasal dan ayat yang relevan...',
  'Menganalisis keterkaitan dan rujukan...',
  'Menghitung posisi optimal hubungan regulasi...',
  'Membangun visualisasi knowledge graph...',
]

export default function Home() {
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentQuery, setCurrentQuery] = useState('')
  const [resultCount, setResultCount] = useState<number | null>(null)
  const [loadingStepIndex, setLoadingStepIndex] = useState(0)

  // Multi-level expansion & layout state
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set())
  const [expandingNodeIds, setExpandingNodeIds] = useState<Set<string>>(new Set())
  const [relationCounts, setRelationCounts] = useState<Map<string, number>>(new Map())
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('radial')
  const [hiddenJenis, setHiddenJenis] = useState<Set<JenisPeraturan>>(new Set())
  const [onlyActive, setOnlyActive] = useState(false)
  const [fitViewTrigger, setFitViewTrigger] = useState(0)
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null)
  const [focusTrigger, setFocusTrigger] = useState(0)

  // Keep refs for latest graph snapshot, base search snapshot, and radial positions
  const nodesRef = useRef<Node[]>([])
  const edgesRef = useRef<Edge[]>([])
  const baseGraphRef = useRef<{ nodes: Node[]; edges: Edge[] }>({ nodes: [], edges: [] })
  const radialPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map())
  const layoutModeRef = useRef<LayoutMode>('radial')

  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  useEffect(() => {
    layoutModeRef.current = layoutMode
  }, [layoutMode])

  useEffect(() => {
    let timer: NodeJS.Timeout
    if (isLoading) {
      timer = setInterval(() => {
        setLoadingStepIndex((prev) => (prev + 1) % LOADING_STEPS.length)
      }, 1200)
    } else {
      setLoadingStepIndex(0)
    }
    return () => clearInterval(timer)
  }, [isLoading])

  const handleSearch = useCallback(async (query: string) => {
    setIsLoading(true)
    setError(null)
    setSelectedNodeId(null)
    setCurrentQuery(query)
    setExpandedNodeIds(new Set())
    setExpandingNodeIds(new Set())
    setRelationCounts(new Map())
    setHiddenJenis(new Set())
    setOnlyActive(false)
    setFocusNodeId(null)

    try {
      const result = await searchPeraturan(query)
      if (!result.results || result.results.length === 0) {
        setNodes([])
        setEdges([])
        baseGraphRef.current = { nodes: [], edges: [] }
        radialPositionsRef.current = new Map()
        setResultCount(0)
        return
      }
      const { nodes: radialNodes, edges: baseEdges } = buildGraph(result.results, query)
      const posMap = new Map<string, { x: number; y: number }>()
      radialNodes.forEach((n) => posMap.set(n.id, { ...n.position }))
      radialPositionsRef.current = posMap
      baseGraphRef.current = { nodes: radialNodes, edges: baseEdges }

      const positioned = applyLayoutMode(radialNodes, layoutModeRef.current, posMap)
      setNodes(positioned)
      setEdges(baseEdges)
      setResultCount(result.total)
      setFitViewTrigger((v) => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan pengambilan data')
      setNodes([])
      setEdges([])
      setResultCount(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const mergeAndCommitRelationships = useCallback(
    (parentNode: Node, relationships: LawRelationship[], maxNew = 10): string[] => {
      const currentNodes = nodesRef.current
      const currentEdges = edgesRef.current
      const { newNodes, newEdges, targetNodeIds } = mergeRelationshipsIntoGraph(
        currentNodes,
        currentEdges,
        parentNode,
        relationships,
        maxNew
      )

      if (newNodes.length === 0 && newEdges.length === 0) {
        return targetNodeIds
      }

      newNodes.forEach((n) => {
        radialPositionsRef.current.set(n.id, { ...n.position })
      })

      const combinedNodes = [...currentNodes, ...newNodes]
      const nextNodes =
        layoutModeRef.current === 'hierarchy'
          ? applyLayoutMode(combinedNodes, 'hierarchy', radialPositionsRef.current)
          : combinedNodes
      const nextEdges = [...currentEdges, ...newEdges]

      nodesRef.current = nextNodes
      edgesRef.current = nextEdges
      setNodes(nextNodes)
      setEdges(nextEdges)
      return targetNodeIds
    },
    []
  )

  const handleNodeClick = useCallback<NodeMouseHandler>(
    async (_, node) => {
      if (node.type !== 'regulationNode') return
      const data = node.data as unknown as RegulationNodeData

      setSelectedNodeId((prev) => (prev === node.id ? null : node.id))

      if (!data.frbrUri || expandedNodeIds.has(node.id) || expandingNodeIds.has(node.id)) {
        return
      }

      setExpandingNodeIds((prev) => {
        const next = new Set(prev)
        next.add(node.id)
        return next
      })

      try {
        const pasals = extractPasalNumbers(data.pasalMatch)
        const detail = await fetchLawDetail(data.frbrUri, pasals)
        const rels = detail.relationships ?? []

        if (detail.mcp_meta?.connected !== false || rels.length > 0) {
          setExpandedNodeIds((prev) => {
            const next = new Set(prev)
            next.add(node.id)
            return next
          })
        }
        setRelationCounts((prev) => {
          const next = new Map(prev)
          next.set(node.id, rels.length)
          return next
        })

        if (rels.length > 0) {
          const latestParent = nodesRef.current.find((n) => n.id === node.id) ?? node
          mergeAndCommitRelationships(latestParent, rels, 10)
          setFitViewTrigger((v) => v + 1)
        }
      } catch {
        // DetailPanel surfaces any fetch error directly
      } finally {
        setExpandingNodeIds((prev) => {
          const next = new Set(prev)
          next.delete(node.id)
          return next
        })
      }
    },
    [expandedNodeIds, expandingNodeIds, mergeAndCommitRelationships]
  )

  const handleSelectRelation = useCallback(
    (sourceNode: Node, rel: LawRelationship) => {
      const latestSource = nodesRef.current.find((n) => n.id === sourceNode.id) ?? sourceNode
      const targetIds = mergeAndCommitRelationships(latestSource, [rel], 1)
      const targetId = targetIds[0]
      if (targetId) {
        // Ensure target jenis isn't hidden by active filters
        const targetNode = nodesRef.current.find((n) => n.id === targetId)
        if (targetNode && targetNode.type === 'regulationNode') {
          const td = targetNode.data as unknown as RegulationNodeData
          setHiddenJenis((prev) => {
            if (!prev.has(td.jenis)) return prev
            const next = new Set(prev)
            next.delete(td.jenis)
            return next
          })
          if (onlyActive && !isAktif(td.status)) {
            setOnlyActive(false)
          }
        }
        setSelectedNodeId(targetId)
        setFocusNodeId(targetId)
        setFocusTrigger((v) => v + 1)
      }
    },
    [mergeAndCommitRelationships, onlyActive]
  )

  const handleLayoutChange = useCallback((mode: LayoutMode) => {
    setLayoutMode(mode)
    setNodes((prev) => {
      const next = applyLayoutMode(prev, mode, radialPositionsRef.current)
      nodesRef.current = next
      return next
    })
    setFitViewTrigger((v) => v + 1)
  }, [])

  const handleResetBranches = useCallback(() => {
    const { nodes: baseNodes, edges: baseEdges } = baseGraphRef.current
    const positioned = applyLayoutMode(baseNodes, layoutModeRef.current, radialPositionsRef.current)
    nodesRef.current = positioned
    edgesRef.current = baseEdges
    setNodes(positioned)
    setEdges(baseEdges)
    setExpandedNodeIds(new Set())
    setExpandingNodeIds(new Set())
    setRelationCounts(new Map())
    setSelectedNodeId((prev) => (positioned.some((n) => n.id === prev) ? prev : null))
    setFitViewTrigger((v) => v + 1)
  }, [])

  const handleNodesChange = useCallback<OnNodesChange>((changes) => {
    setNodes((prev) => {
      const next = applyNodeChanges(changes, prev)
      if (layoutModeRef.current === 'radial') {
        for (const ch of changes) {
          if (ch.type === 'position' && ch.position) {
            radialPositionsRef.current.set(ch.id, { ...ch.position })
          }
        }
      }
      nodesRef.current = next
      return next
    })
  }, [])

  const toggleJenisFilter = useCallback((jenis: JenisPeraturan) => {
    setHiddenJenis((prev) => {
      const next = new Set(prev)
      if (next.has(jenis)) next.delete(jenis)
      else next.add(jenis)
      return next
    })
  }, [])

  const handleReset = useCallback(() => {
    setNodes([])
    setEdges([])
    baseGraphRef.current = { nodes: [], edges: [] }
    radialPositionsRef.current = new Map()
    setResultCount(null)
    setSelectedNodeId(null)
    setCurrentQuery('')
    setError(null)
    setExpandedNodeIds(new Set())
    setExpandingNodeIds(new Set())
    setRelationCounts(new Map())
    setHiddenJenis(new Set())
    setOnlyActive(false)
    setFocusNodeId(null)
  }, [])

  // Available jenis counts in the current graph (for interactive legend/filter pills)
  const jenisCounts = useMemo(() => {
    const counts = new Map<JenisPeraturan, number>()
    for (const n of nodes) {
      if (n.type !== 'regulationNode') continue
      const d = n.data as unknown as RegulationNodeData
      counts.set(d.jenis, (counts.get(d.jenis) ?? 0) + 1)
    }
    return counts
  }, [nodes])

  const presentJenis = useMemo(
    () => HIERARCHY_ORDER.filter((j) => (jenisCounts.get(j) ?? 0) > 0),
    [jenisCounts]
  )

  // Apply visibility filters & live node state flags
  const { visibleNodes, visibleEdges, regCount, relationEdgeCount } = useMemo(() => {
    const visibleIdSet = new Set<string>()
    const vNodes: Node[] = []
    let rCount = 0

    for (const n of nodes) {
      if (n.type === 'topicNode') {
        visibleIdSet.add(n.id)
        vNodes.push({
          ...n,
          data: { ...n.data, layoutMode },
        })
        continue
      }

      const d = n.data as unknown as RegulationNodeData
      if (hiddenJenis.has(d.jenis)) continue
      if (onlyActive && !isAktif(d.status)) continue

      visibleIdSet.add(n.id)
      rCount++
      vNodes.push({
        ...n,
        data: {
          ...d,
          layoutMode,
          isExpanded: expandedNodeIds.has(n.id),
          isExpanding: expandingNodeIds.has(n.id),
          isSelected: n.id === selectedNodeId,
          relationCount: relationCounts.get(n.id),
        },
      })
    }

    let relEdgeCount = 0
    const vEdges = edges.filter((e) => {
      if (!visibleIdSet.has(e.source) || !visibleIdSet.has(e.target)) return false
      if ((e.data as { isRelationEdge?: boolean } | undefined)?.isRelationEdge) {
        relEdgeCount++
      }
      return true
    })

    return {
      visibleNodes: vNodes,
      visibleEdges: vEdges,
      regCount: rCount,
      relationEdgeCount: relEdgeCount,
    }
  }, [
    nodes,
    edges,
    layoutMode,
    hiddenJenis,
    onlyActive,
    expandedNodeIds,
    expandingNodeIds,
    selectedNodeId,
    relationCounts,
  ])

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  )

  const hasExpandedBranches = nodes.length > baseGraphRef.current.nodes.length || expandedNodeIds.size > 0
  const isEmpty = nodes.length === 0 && !isLoading && !error && resultCount === null

  // --- STATE 1: Empty / Landing View ---
  if (isEmpty) {
    return (
      <div className="flex flex-col h-screen overflow-hidden select-none" style={{ background: 'var(--background)', color: 'var(--foreground)' }}>
        <div className="flex-1 flex flex-col justify-center px-10 max-w-[500px] mx-auto w-full gap-8">
          <div className="space-y-2.5">
            <h1 style={{ fontFamily: 'var(--font-lora), Georgia, serif', fontWeight: 400, fontSize: '1.375rem', letterSpacing: '-0.015em', color: 'var(--foreground)' }}>
              Peraturan Graph
            </h1>
            <p className="text-pretty" style={{ fontSize: '0.875rem', lineHeight: '1.65', color: 'var(--muted)' }}>
              Cari topik hukum dan eksplorasi knowledge graph keterkaitan antar peraturan perundang-undangan Indonesia secara interaktif.
            </p>
          </div>

          <SearchBar onSearch={handleSearch} isLoading={isLoading} />
        </div>
      </div>
    )
  }

  // --- STATE 2: Graph Dashboard View ---
  return (
    <div className="flex flex-col h-screen relative overflow-hidden select-none" style={{ background: 'var(--background)', color: 'var(--foreground)' }}>
      {/* Floating Header */}
      <header
        className="absolute top-3 left-3 right-3 z-30 h-14 rounded-xl flex items-center justify-between px-4 animate-fade-slide-up"
        style={{ background: 'rgba(17,17,16,0.84)', backdropFilter: 'blur(12px)', border: '1px solid var(--border)' }}
      >
        {/* Back action */}
        <div
          onClick={handleReset}
          className="flex items-center gap-2 cursor-pointer group active:scale-[0.96] transition-[color,transform]"
          style={{ color: 'var(--muted)' }}
          title="Kembali"
          onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.color = 'var(--foreground)' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.color = 'var(--muted)' }}
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span className="text-sm hidden sm:inline-block" style={{ fontFamily: 'var(--font-lora), Georgia, serif', fontWeight: 400 }}>
            Peraturan Graph
          </span>
        </div>

        {/* Embedded search */}
        <div className="flex-1 max-w-md mx-5">
          <SearchBar onSearch={handleSearch} isLoading={isLoading} initialValue={currentQuery} />
        </div>

        {/* Live graph counters */}
        <div className="shrink-0 flex items-center gap-2">
          {resultCount !== null && !isLoading && (
            <span className="tabular-nums text-xs" style={{ color: 'var(--muted)' }}>
              {regCount} regulasi{relationEdgeCount > 0 ? ` · ${relationEdgeCount} relasi` : ''}
            </span>
          )}
        </div>
      </header>

      {/* Floating Layout Switcher + Interactive Filter/Legend Toolbar */}
      {nodes.length > 0 && !isLoading && (
        <div
          className="absolute top-[76px] left-3 z-20 flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-xl animate-fade-slide-up"
          style={{
            background: 'rgba(22,21,20,0.88)',
            backdropFilter: 'blur(12px)',
            border: '1px solid var(--border)',
            maxWidth: selectedNode ? 'calc(100vw - 386px)' : 'calc(100vw - 24px)',
          }}
        >
          {/* Layout switcher */}
          <div
            className="flex items-center rounded-lg p-0.5"
            style={{ background: '#111110', border: '1px solid #242220' }}
          >
            <button
              onClick={() => handleLayoutChange('radial')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                background: layoutMode === 'radial' ? '#272624' : 'transparent',
                color: layoutMode === 'radial' ? '#e8e5df' : '#7a7773',
                border: 'none',
              }}
              title="Tata letak Radial (eksplorasi bebas)"
            >
              <Network size={12} />
              <span>Radial</span>
            </button>
            <button
              onClick={() => handleLayoutChange('hierarchy')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                background: layoutMode === 'hierarchy' ? '#272624' : 'transparent',
                color: layoutMode === 'hierarchy' ? '#e8e5df' : '#7a7773',
                border: 'none',
              }}
              title="Tata Urutan Perundang-undangan (UU → PP → Perpres → Permen → Perda)"
            >
              <GitFork size={12} />
              <span>Hierarki PUU</span>
            </button>
          </div>

          {/* Divider */}
          <div style={{ width: '1px', height: '18px', background: '#272624', margin: '0 2px' }} />

          {/* Interactive Jenis Legend / Filter pills */}
          {presentJenis.map((jenis) => {
            const active = !hiddenJenis.has(jenis)
            const color = JENIS_ACCENT[jenis]
            const count = jenisCounts.get(jenis) ?? 0
            return (
              <button
                key={jenis}
                onClick={() => toggleJenisFilter(jenis)}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] cursor-pointer transition-opacity"
                style={{
                  background: active ? '#1f1e1c' : 'transparent',
                  border: `1px solid ${active ? '#32302d' : '#22211f'}`,
                  color: active ? '#d4d0ca' : '#5a5753',
                  opacity: active ? 1 : 0.55,
                }}
                title={`${active ? 'Sembunyikan' : 'Tampilkan'} ${HIERARCHY_LABELS[jenis]}`}
              >
                <span
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: color,
                    flexShrink: 0,
                  }}
                />
                <span>{HIERARCHY_LABELS[jenis]}</span>
                <span className="tabular-nums" style={{ fontSize: '10px', color: '#6b6865' }}>
                  {count}
                </span>
              </button>
            )
          })}

          {/* Only Active status toggle */}
          <button
            onClick={() => setOnlyActive((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
            style={{
              background: onlyActive ? 'rgba(74,222,128,0.12)' : 'transparent',
              border: `1px solid ${onlyActive ? 'rgba(74,222,128,0.35)' : '#272624'}`,
              color: onlyActive ? '#4ade80' : '#7a7773',
            }}
            title="Hanya tampilkan peraturan yang masih berlaku"
          >
            <ShieldCheck size={12} />
            <span>Hanya Berlaku</span>
          </button>

          {/* Reset expanded branches */}
          {hasExpandedBranches && (
            <button
              onClick={handleResetBranches}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                background: 'transparent',
                border: '1px solid #272624',
                color: '#9b9894',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#e8e5df'; e.currentTarget.style.borderColor = '#3a3835' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#9b9894'; e.currentTarget.style.borderColor = '#272624' }}
              title="Tutup semua cabang relasi yang sudah diekspansi"
            >
              <RotateCcw size={11} />
              <span>Reset Cabang</span>
            </button>
          )}
        </div>
      )}

      {/* Main Canvas Body */}
      <main className="flex-1 w-full h-full relative overflow-hidden z-0">
        {/* Loader Overlay */}
        {isLoading && <LoadingOverlay currentStep={LOADING_STEPS[loadingStepIndex]} />}

        {/* Error Dialog */}
        {error && !isLoading && (
          <div className="absolute inset-0 flex items-center justify-center p-6 z-20 backdrop-blur-sm" style={{ background: 'rgba(17,17,16,0.5)' }}>
            <div className="flex items-start gap-3 px-5 py-4 max-w-md animate-fade-slide-up rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: '#e57373' }} />
              <div>
                <p className="text-sm font-medium mb-1" style={{ color: 'var(--foreground)' }}>Gagal mengambil data</p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>{error}</p>
                <button
                  onClick={() => setError(null)}
                  className="mt-3 text-xs cursor-pointer active:scale-[0.96] transition-[color,transform]"
                  style={{ color: 'var(--muted)', background: 'none', border: 'none', padding: 0, textDecoration: 'underline', textUnderlineOffset: '3px' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--foreground)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--muted)' }}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Zero Results State */}
        {resultCount === 0 && !isLoading && !error && (
          <div className="absolute inset-0 flex items-center justify-center z-10 px-4">
            <div className="text-center space-y-2 animate-fade-slide-up">
              <p style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                Tidak ditemukan hasil untuk &ldquo;{currentQuery}&rdquo;
              </p>
              <button
                onClick={handleReset}
                className="text-xs cursor-pointer active:scale-[0.96] transition-[color,transform]"
                style={{ color: 'var(--muted)', background: 'none', border: 'none', padding: 0, textDecoration: 'underline', textUnderlineOffset: '3px' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--foreground)' }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--muted)' }}
              >
                Cari topik lain
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Interactive Graph */}
        {nodes.length > 0 && (
          <div className="w-full h-full">
            <RegulationGraph
              nodes={visibleNodes}
              edges={visibleEdges}
              layoutMode={layoutMode}
              onNodeClick={handleNodeClick}
              onNodesChange={handleNodesChange}
              fitViewTrigger={fitViewTrigger}
              focusNodeId={focusNodeId}
              focusTrigger={focusTrigger}
            />
          </div>
        )}

        {/* Bottom Compact Relationship Legend */}
        {nodes.length > 0 && !isLoading && (
          <div
            className="hidden md:flex absolute bottom-3 left-1/2 -translate-x-1/2 z-20 items-center gap-3.5 px-3.5 py-1.5 rounded-full text-[11px]"
            style={{
              background: 'rgba(22,21,20,0.86)',
              backdropFilter: 'blur(10px)',
              border: '1px solid var(--border)',
              color: '#8a8681',
            }}
          >
            {REL_LEGEND.map((item) => (
              <span key={item.key} className="flex items-center gap-1.5">
                <span
                  style={{
                    width: '12px',
                    height: '2px',
                    borderRadius: '2px',
                    background: item.color,
                    display: 'inline-block',
                  }}
                />
                <span>{item.label}</span>
              </span>
            ))}
            <span style={{ color: '#4a4845' }}>·</span>
            <span style={{ color: '#6b6865' }}>Klik node untuk ekspansi relasi</span>
          </div>
        )}

        {/* Floating Detail panel Overlay */}
        {selectedNode && (
          <DetailPanel
            node={selectedNode}
            onClose={() => setSelectedNodeId(null)}
            onSearch={handleSearch}
            onSelectRelation={handleSelectRelation}
          />
        )}
      </main>
    </div>
  )
}

function LoadingOverlay({ currentStep }: { currentStep: string }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center z-20 backdrop-blur-sm animate-fade-slide-up select-none"
      style={{ background: 'rgba(17,17,16,0.6)' }}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            border: '2px solid rgba(232,229,223,0.15)',
            borderTopColor: 'rgba(232,229,223,0.7)',
            animation: 'spin 0.7s linear infinite',
          }}
        />
        <p style={{ fontSize: '0.75rem', color: 'var(--muted)' }} className="animate-pulse">{currentStep}</p>
      </div>
    </div>
  )
}

function GraphSkeleton() {
  return <div className="w-full h-full" style={{ background: 'var(--background)' }} />
}
