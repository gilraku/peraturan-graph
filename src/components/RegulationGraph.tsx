'use client'
import { useCallback, useMemo, useEffect } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  useReactFlow,
  type Node,
  type Edge,
  type NodeMouseHandler,
  type OnNodesChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import RegulationNode from './nodes/RegulationNode'
import TopicNode from './nodes/TopicNode'
import { JENIS_ACCENT } from '@/lib/graph-builder'
import type { JenisPeraturan, LayoutMode, RegulationNodeData } from '@/lib/types'

const nodeTypes = {
  regulationNode: RegulationNode,
  topicNode: TopicNode,
}

interface Props {
  nodes: Node[]
  edges: Edge[]
  layoutMode: LayoutMode
  onNodeClick: NodeMouseHandler
  onNodesChange?: OnNodesChange
  fitViewTrigger?: number
  focusNodeId?: string | null
  focusTrigger?: number
}

function FlowInner({
  nodes,
  edges,
  layoutMode,
  onNodeClick,
  onNodesChange,
  fitViewTrigger = 0,
  focusNodeId,
  focusTrigger = 0,
}: Props) {
  const { fitView, setCenter, getNode } = useReactFlow()

  const styledEdges = useMemo(() => {
    return edges.map((edge) => {
      const isRelation = Boolean((edge.data as { isRelationEdge?: boolean } | undefined)?.isRelationEdge)
      if (isRelation) {
        return {
          ...edge,
          type: layoutMode === 'hierarchy' ? 'smoothstep' : 'default',
        }
      }

      const targetNode = nodes.find((n) => n.id === edge.target)
      const jenis = ((targetNode?.data as RegulationNodeData | undefined)?.jenis ?? 'Lainnya') as JenisPeraturan
      const stroke = JENIS_ACCENT[jenis] ?? JENIS_ACCENT.Lainnya

      return {
        ...edge,
        animated: false,
        type: layoutMode === 'hierarchy' ? 'smoothstep' : 'default',
        style: {
          stroke,
          strokeWidth: 1,
          opacity: layoutMode === 'hierarchy' ? 0.14 : 0.28,
        },
      }
    })
  }, [edges, nodes, layoutMode])

  useEffect(() => {
    if (fitViewTrigger > 0) {
      const t = setTimeout(() => fitView({ padding: 0.22, duration: 480 }), 100)
      return () => clearTimeout(t)
    }
  }, [fitViewTrigger, fitView])

  useEffect(() => {
    if (!focusNodeId || focusTrigger === 0) return
    const t = setTimeout(() => {
      const target = getNode(focusNodeId)
      if (target) {
        setCenter(target.position.x + 110, target.position.y + 65, {
          zoom: 1.05,
          duration: 450,
        })
      }
    }, 120)
    return () => clearTimeout(t)
  }, [focusNodeId, focusTrigger, getNode, setCenter])

  const handleNodeClick = useCallback<NodeMouseHandler>(
    (event, node) => onNodeClick(event, node),
    [onNodeClick]
  )

  return (
    <ReactFlow
      nodes={nodes}
      edges={styledEdges}
      nodeTypes={nodeTypes}
      onNodeClick={handleNodeClick}
      onNodesChange={onNodesChange}
      fitView
      fitViewOptions={{ padding: 0.2, includeHiddenNodes: false }}
      minZoom={0.1}
      maxZoom={2.5}
      proOptions={{ hideAttribution: true }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        color="#2a2926"
        gap={28}
        size={1}
      />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        nodeColor={(n) => {
          if (n.type === 'topicNode') return '#3a3835'
          const jenis = ((n.data as RegulationNodeData | undefined)?.jenis ?? 'Lainnya') as JenisPeraturan
          return JENIS_ACCENT[jenis] ?? JENIS_ACCENT.Lainnya
        }}
        maskColor="rgba(17, 17, 16, 0.8)"
      />
    </ReactFlow>
  )
}

export default function RegulationGraph(props: Props) {
  return (
    <div style={{ width: '100%', height: '100%', background: '#111110' }}>
      <ReactFlowProvider>
        <FlowInner {...props} />
      </ReactFlowProvider>
    </div>
  )
}
