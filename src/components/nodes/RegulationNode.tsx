'use client'
import { Handle, Position } from '@xyflow/react'
import type { RegulationNodeData } from '@/lib/types'
import { isAktif } from '@/lib/types'
import { JENIS_ACCENT } from '@/lib/graph-builder'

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

const edgeHandle: React.CSSProperties = {
  opacity: 0,
  width: 0,
  height: 0,
  minWidth: 0,
  minHeight: 0,
  border: 'none',
  background: 'transparent',
  pointerEvents: 'none',
}

export default function RegulationNode({ data }: { data: RegulationNodeData }) {
  const accent = JENIS_ACCENT[data.jenis] ?? JENIS_ACCENT.Lainnya
  const aktif = isAktif(data.status)
  const isExpanded = !!data.isExpanded
  const isExpanding = !!data.isExpanding
  const isSelected = !!data.isSelected
  const isChild = !!data.isChild
  const isHierarchy = data.layoutMode === 'hierarchy'

  const borderColor = isSelected
    ? accent + 'cc'
    : isExpanded
      ? accent + '55'
      : '#2d2b29'

  const shadow = isSelected
    ? `0 0 0 2px ${accent}33, 0 0 18px ${accent}20`
    : isExpanded
      ? `0 0 0 1px ${accent}22`
      : 'none'

  const baseOpacity = !aktif ? 0.68 : isChild ? 0.92 : 1

  return (
    <div
      style={{
        width: isChild && !isHierarchy ? '204px' : '220px',
        borderRadius: '10px',
        background: isChild ? '#161514' : '#1a1917',
        border: `1px solid ${borderColor}`,
        boxShadow: shadow,
        padding: '12px 13px 10px',
        cursor: 'pointer',
        userSelect: 'none',
        position: 'relative',
        opacity: isSelected ? 1 : baseOpacity,
        transition: 'border-color 0.18s, box-shadow 0.18s, opacity 0.18s',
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
        opacity: isSelected ? 0.9 : isChild ? 0.45 : 0.6,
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
          borderTopColor: 'rgba(232,229,223,0.65)',
          animation: 'spin 0.7s linear infinite',
        }} />
      )}

      {isHierarchy ? (
        <>
          <Handle type="target" position={Position.Top} style={edgeHandle} />
          <Handle type="source" position={Position.Bottom} style={edgeHandle} />
        </>
      ) : (
        <>
          <Handle type="target" position={Position.Left} style={centerHandle} />
          <Handle type="source" position={Position.Right} style={centerHandle} />
        </>
      )}

      {/* Header: type + year */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '7px', paddingRight: isExpanding ? '16px' : 0 }}>
        <span style={{ fontSize: '10px', fontWeight: 500, color: accent, letterSpacing: '0.01em' }}>
          {data.jenisRaw}
        </span>
        <span style={{ fontSize: '10px', color: '#6b6865', fontVariantNumeric: 'tabular-nums' }}>
          {data.tahun > 0 ? data.tahun : ''}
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

      {/* Footer: pasal / relation count + status */}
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
          {typeof data.pasalMatch === 'string' && data.pasalMatch
            ? data.pasalMatch
            : typeof data.relationCount === 'number' && data.relationCount > 0
              ? `${data.relationCount} relasi`
              : isChild && data.relationLabel
                ? data.relationLabel
                : ''}
        </span>
        <span style={{ fontSize: '10px', fontWeight: 500, flexShrink: 0, color: aktif ? '#4ade80' : '#f87171' }}>
          {aktif ? 'Aktif' : data.status}
        </span>
      </div>
    </div>
  )
}
