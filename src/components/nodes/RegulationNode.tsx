'use client'
import { Handle, Position } from '@xyflow/react'
import type { RegulationNodeData } from '@/lib/types'
import { isAktif } from '@/lib/types'

const jenisAccent: Record<string, string> = {
  UU:      '#a78bfa',
  PP:      '#60a5fa',
  Perpres: '#34d399',
  Permen:  '#4ade80',
  Perda:   '#fbbf24',
  Lainnya: '#a8a29e',
}

export default function RegulationNode({ data }: { data: RegulationNodeData }) {
  const accent = jenisAccent[data.jenis] ?? jenisAccent.Lainnya
  const aktif = isAktif(data.status)
  const isExpanded = !!data.isExpanded
  const isExpanding = !!data.isExpanding
  const isSelected = !!data.isSelected
  const isChild = !!data.isChild

  const borderColor = isSelected
    ? accent + 'aa'
    : isExpanded
      ? accent + '55'
      : '#2d2b29'

  const shadow = isSelected
    ? `0 0 0 2px ${accent}33, 0 0 16px ${accent}18`
    : isExpanded
      ? `0 0 0 1px ${accent}22`
      : 'none'

  return (
    <div
      style={{
        width: isChild ? '190px' : '220px',
        borderRadius: '10px',
        background: isChild ? '#161514' : '#1a1917',
        border: `1px solid ${borderColor}`,
        boxShadow: shadow,
        padding: '12px 13px 10px',
        cursor: 'pointer',
        userSelect: 'none',
        position: 'relative',
        opacity: isChild ? 0.85 : 1,
        transition: 'border-color 0.18s, box-shadow 0.18s',
      }}
    >
      {/* Accent top line */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: '10px',
        right: '10px',
        height: '2px',
        borderRadius: '0 0 2px 2px',
        background: accent,
        opacity: isChild ? 0.35 : 0.55,
      }} />

      {/* Expanding spinner */}
      {isExpanding && (
        <div style={{
          position: 'absolute',
          top: '10px',
          right: '10px',
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          border: '1.5px solid rgba(232,229,223,0.12)',
          borderTopColor: 'rgba(232,229,223,0.55)',
          animation: 'spin 0.7s linear infinite',
        }} />
      )}

      {/* Relation label for child nodes */}
      {isChild && data.relationLabel && (
        <div style={{
          position: 'absolute',
          top: '-20px',
          left: 0,
          right: 0,
          textAlign: 'center',
          fontSize: '9px',
          color: '#6b6865',
          fontWeight: 500,
          pointerEvents: 'none',
          userSelect: 'none',
        }}>
          {data.relationLabel}
        </div>
      )}

      <Handle
        type="target"
        position={Position.Left}
        style={{ opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
      />

      {/* Header: type + year */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '7px' }}>
        <span style={{ fontSize: '10px', fontWeight: 500, color: accent, letterSpacing: '0.01em' }}>
          {data.jenisRaw}
        </span>
        <span style={{ fontSize: '10px', color: '#6b6865', fontVariantNumeric: 'tabular-nums' }}>
          {data.tahun}
        </span>
      </div>

      {/* Title */}
      <p style={{
        fontSize: '11.5px',
        fontWeight: 500,
        color: '#e0ddd8',
        lineHeight: 1.55,
        display: '-webkit-box',
        WebkitLineClamp: 3,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        marginBottom: '8px',
      }}>
        {data.label}
      </p>

      {/* Footer: pasal + status */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        borderTop: '1px solid #242220',
        paddingTop: '7px',
      }}>
        <span style={{
          fontSize: '10px',
          color: '#6b6865',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
        }}>
          {typeof data.pasalMatch === 'string' ? data.pasalMatch : ''}
        </span>
        <span style={{ fontSize: '10px', fontWeight: 500, flexShrink: 0, color: aktif ? '#4ade80' : '#f87171' }}>
          {aktif ? 'Aktif' : data.status}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
      />
    </div>
  )
}
