'use client'
import { Handle, Position } from '@xyflow/react'
import type { TopicNodeData } from '@/lib/types'

const centerHandle: React.CSSProperties = {
  top: '50%',
  left: '50%',
  right: 'auto',
  bottom: 'auto',
  transform: 'translate(-50%, -50%)',
  width: 0,
  height: 0,
  minWidth: 0,
  minHeight: 0,
  opacity: 0,
  border: 'none',
  background: 'transparent',
  pointerEvents: 'none',
}

function shortenLabel(label: string): string {
  if (label.length <= 32) return label
  // Take first 4 meaningful words, skip common short words only if too long
  const words = label.split(/\s+/)
  return words.slice(0, 4).join(' ') + (words.length > 4 ? '…' : '')
}

export default function TopicNode({ data }: { data: TopicNodeData }) {
  const display = shortenLabel(data.label)

  return (
    <div
      style={{
        width: '110px',
        height: '110px',
        borderRadius: '50%',
        background: '#1a1917',
        border: '1px solid #3a3835',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        textAlign: 'center',
        padding: '16px',
        cursor: 'default',
        overflow: 'hidden',
      }}
    >
      <span style={{
        fontFamily: 'var(--font-lora), Georgia, serif',
        fontSize: '11.5px',
        fontWeight: 400,
        color: '#c8c5bf',
        lineHeight: 1.4,
        display: '-webkit-box',
        WebkitLineClamp: 4,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      }}>
        {display}
      </span>

      {/* All handles centered so edges radiate from the circle's midpoint */}
      <Handle type="source" position={Position.Right}  style={centerHandle} />
      <Handle type="target" position={Position.Left}   style={centerHandle} />
      <Handle type="source" position={Position.Bottom} style={centerHandle} />
      <Handle type="target" position={Position.Top}    style={centerHandle} />
    </div>
  )
}
