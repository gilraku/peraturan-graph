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
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import RegulationNode from './nodes/RegulationNode'
import TopicNode from './nodes/TopicNode'

const nodeTypes = {
  regulationNode: RegulationNode,
  topicNode: TopicNode,
}

const jenisAccent: Record<string, string> = {
  UU:      '#a78bfa',
  PP:      '#60a5fa',
  Perpres: '#34d399',
  Permen:  '#4ade80',
  Perda:   '#fbbf24',
  Lainnya: '#a8a29e',
}

interface Props {
  nodes: Node[]
  edges: Edge[]
  onNodeClick: NodeMouseHandler
  fitViewTrigger?: number
}

function FlowInner({ nodes, edges, onNodeClick, fitViewTrigger = 0 }: Props) {
  const { fitView } = useReactFlow()

  const styledEdges = useMemo(() => {
    return edges.map((edge) => {
      // Child edges already have their own style set in graph-builder
      if (edge.style) return edge

      const targetNode = nodes.find((n) => n.id === edge.target)
      const jenis = (targetNode?.data as any)?.jenis ?? 'Lainnya'
      const stroke = jenisAccent[jenis] ?? jenisAccent.Lainnya

      return {
        ...edge,
        animated: false,
        type: 'default',
        style: { stroke, strokeWidth: 1, opacity: 0.25 },
      }
    })
  }, [edges, nodes])

  useEffect(() => {
    if (fitViewTrigger > 0) {
      const t = setTimeout(() => fitView({ padding: 0.25, duration: 500 }), 120)
      return () => clearTimeout(t)
    }
  }, [fitViewTrigger, fitView])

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
          const jenis = (n.data as any)?.jenis ?? 'Lainnya'
          return jenisAccent[jenis] ?? jenisAccent.Lainnya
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
