'use client'
import { useState, useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import type { Node, Edge, NodeMouseHandler } from '@xyflow/react'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import SearchBar from '@/components/SearchBar'
import DetailPanel from '@/components/panels/DetailPanel'
import { searchPeraturan, fetchLawDetail } from '@/lib/pasal-api'
import { buildGraph, buildChildNodes } from '@/lib/graph-builder'
import type { RegulationNodeData } from '@/lib/types'

const RegulationGraph = dynamic(() => import('@/components/RegulationGraph'), {
  ssr: false,
  loading: () => <GraphSkeleton />,
})

// Progress steps to show in the premium loader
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
  const [selectedNode, setSelectedNode] = useState<Node | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentQuery, setCurrentQuery] = useState('')
  const [resultCount, setResultCount] = useState<number | null>(null)
  const [loadingStepIndex, setLoadingStepIndex] = useState(0)

  // Expansion state
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null)
  const [expandingNodeId, setExpandingNodeId] = useState<string | null>(null)
  const [childNodes, setChildNodes] = useState<Node[]>([])
  const [childEdges, setChildEdges] = useState<Edge[]>([])
  const [fitViewTrigger, setFitViewTrigger] = useState(0)

  // Rotate loading step messages for premium UX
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

  const collapseExpansion = useCallback(() => {
    setExpandedNodeId(null)
    setExpandingNodeId(null)
    setChildNodes([])
    setChildEdges([])
  }, [])

  const handleSearch = useCallback(async (query: string) => {
    setIsLoading(true)
    setError(null)
    setSelectedNode(null)
    setCurrentQuery(query)
    collapseExpansion()

    try {
      const result = await searchPeraturan(query)
      if (!result.results || result.results.length === 0) {
        setNodes([])
        setEdges([])
        setResultCount(0)
        return
      }
      const { nodes: n, edges: e } = buildGraph(result.results, query)
      setNodes(n)
      setEdges(e)
      setResultCount(result.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan pengambilan data')
      setNodes([])
      setEdges([])
      setResultCount(null)
    } finally {
      setIsLoading(false)
    }
  }, [collapseExpansion])

  const handleNodeClick = useCallback<NodeMouseHandler>(async (_, node) => {
    if (node.type !== 'regulationNode') return
    const data = node.data as unknown as RegulationNodeData

    // Child nodes: only open DetailPanel, no further expansion
    if (data.isChild) {
      setSelectedNode((prev) => (prev?.id === node.id ? null : node))
      return
    }

    // Toggle DetailPanel
    setSelectedNode((prev) => (prev?.id === node.id ? null : node))

    // Same node → collapse
    if (expandedNodeId === node.id) {
      collapseExpansion()
      return
    }

    if (!data.frbrUri) return

    // New node → collapse previous, expand this one
    collapseExpansion()
    setExpandedNodeId(node.id)
    setExpandingNodeId(node.id)

    try {
      const detail = await fetchLawDetail(data.frbrUri)
      if (detail.relationships?.length) {
        const { nodes: cn, edges: ce } = buildChildNodes(node, detail.relationships)
        setChildNodes(cn)
        setChildEdges(ce)
        setFitViewTrigger((v) => v + 1)
      }
    } catch {
      // expansion fails silently; DetailPanel shows its own error
    } finally {
      setExpandingNodeId(null)
    }
  }, [expandedNodeId, collapseExpansion])

  // Merge base graph with any expanded children, marking the expanded node
  const allNodes = useMemo(() => {
    const base = nodes.map((n) => {
      const extra: Record<string, unknown> = {}
      if (n.id === expandedNodeId) extra.isExpanded = true
      if (n.id === expandingNodeId) extra.isExpanding = true
      if (n.id === selectedNode?.id) extra.isSelected = true
      return Object.keys(extra).length ? { ...n, data: { ...n.data, ...extra } } : n
    })
    const withChildSelected = childNodes.map((n) =>
      n.id === selectedNode?.id ? { ...n, data: { ...n.data, isSelected: true } } : n
    )
    return [...base, ...withChildSelected]
  }, [nodes, childNodes, expandedNodeId, expandingNodeId, selectedNode])

  const allEdges = useMemo(() => [...edges, ...childEdges], [edges, childEdges])

  const handleReset = useCallback(() => {
    setNodes([])
    setEdges([])
    setResultCount(null)
    setSelectedNode(null)
    setCurrentQuery('')
    setError(null)
    collapseExpansion()
  }, [collapseExpansion])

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
              Cari topik hukum dan temukan keterkaitan antar peraturan perundang-undangan Indonesia secara interaktif.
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
        style={{ background: 'rgba(17,17,16,0.8)', backdropFilter: 'blur(12px)', border: '1px solid var(--border)' }}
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

        {/* Results count */}
        <div className="shrink-0">
          {resultCount !== null && !isLoading && (
            <span className="tabular-nums text-xs" style={{ color: 'var(--muted)' }}>
              {resultCount} pasal
            </span>
          )}
        </div>
      </header>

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
              nodes={allNodes}
              edges={allEdges}
              onNodeClick={handleNodeClick}
              fitViewTrigger={fitViewTrigger}
            />
          </div>
        )}

        {/* Floating Detail panel Overlay */}
        {selectedNode && (
          <DetailPanel node={selectedNode} onClose={() => setSelectedNode(null)} onSearch={handleSearch} />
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
