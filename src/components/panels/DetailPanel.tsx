'use client'
import { useState, useEffect } from 'react'
import { X, ExternalLink, ChevronDown, ChevronRight, Loader2, ArrowRight } from 'lucide-react'
import type { Node } from '@xyflow/react'
import type { RegulationNodeData, LawDetail, Article } from '@/lib/types'
import { isAktif } from '@/lib/types'
import { fetchLawDetail } from '@/lib/pasal-api'

interface Props {
  node: Node | null
  onClose: () => void
  onSearch: (query: string) => void
}

const jenisAccent: Record<string, string> = {
  UU:      '#a78bfa',
  PP:      '#60a5fa',
  Perpres: '#34d399',
  Permen:  '#4ade80',
  Perda:   '#fbbf24',
  Lainnya: '#a8a29e',
}

const S = {
  panel: {
    position: 'absolute' as const,
    right: '12px',
    top: '68px',
    bottom: '12px',
    width: '340px',
    zIndex: 40,
    display: 'flex',
    flexDirection: 'column' as const,
    background: 'rgba(26,25,23,0.96)',
    backdropFilter: 'blur(16px)',
    border: '1px solid #2d2b29',
    borderRadius: '12px',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 16px',
    borderBottom: '1px solid #272624',
    flexShrink: 0,
  },
  content: {
    flex: 1,
    overflowY: 'auto' as const,
    padding: '16px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
  },
  footer: {
    padding: '12px 16px',
    borderTop: '1px solid #272624',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
    flexShrink: 0,
  },
  sectionLabel: {
    fontSize: '11px',
    color: '#6b6865',
    fontWeight: 500,
    marginBottom: '6px',
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 10px',
    fontSize: '12px',
  },
  divider: {
    borderTop: '1px solid #272624',
  },
}

export default function DetailPanel({ node, onClose, onSearch }: Props) {
  const [detail, setDetail] = useState<LawDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [expandedPasals, setExpandedPasals] = useState<Set<number>>(new Set())

  const data = node?.data as unknown as RegulationNodeData | undefined

  useEffect(() => {
    if (!data?.frbrUri) return
    setDetail(null)
    setDetailError(null)
    setExpandedPasals(new Set())
    setLoadingDetail(true)

    fetchLawDetail(data.frbrUri)
      .then(setDetail)
      .catch((e) => setDetailError(e.message))
      .finally(() => setLoadingDetail(false))
  }, [data?.frbrUri])

  if (!node || !data) return null
  if (node.type !== 'regulationNode') return null

  const aktif = isAktif(data.status)
  const accent = jenisAccent[data.jenis] ?? jenisAccent.Lainnya
  const pasal1Url = data.url || detail?.url || detail?.work?.url || (data.frbrUri ? `https://pasal.id${data.frbrUri}` : 'https://pasal.id')
  const sourceUrl = detail?.work?.source_url ?? detail?.source_url

  const pasalMatchText = typeof data.pasalMatch === 'string' ? data.pasalMatch : ''
  const matchingNumbers = pasalMatchText
    ? pasalMatchText.replace(/Pasal\s*/gi, '').split(',').map((s) => s.trim()).filter(Boolean)
    : []

  const relevantArticles = detail?.articles?.filter(
    (a) => a.type === 'pasal' && matchingNumbers.includes(a.number) && a.content
  ) ?? []

  function togglePasal(id: number) {
    setExpandedPasals((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div style={S.panel} className="animate-fade-slide-up">
      {/* Header */}
      <div style={S.header}>
        <span style={{ fontSize: '12px', color: '#9b9894', fontWeight: 500 }}>
          Detail Peraturan
        </span>
        <button
          onClick={onClose}
          className="active:scale-[0.96] transition-[color,background-color,transform] cursor-pointer"
          style={{
            padding: '4px',
            borderRadius: '6px',
            border: 'none',
            background: 'none',
            color: '#6b6865',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#e8e5df'; e.currentTarget.style.background = '#272624' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#6b6865'; e.currentTarget.style.background = 'none' }}
          aria-label="Tutup panel"
        >
          <X size={15} />
        </button>
      </div>

      {/* Content */}
      <div style={S.content}>
        {/* Type + Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '10px', fontWeight: 500, color: accent, letterSpacing: '0.01em' }}>
            {data.jenisRaw}
          </span>
          <h2 style={{ fontSize: '13px', fontWeight: 500, color: '#e8e5df', lineHeight: 1.5 }} className="text-pretty">
            {data.label}
          </h2>
        </div>

        {/* Metadata */}
        <div style={{ borderRadius: '8px', border: '1px solid #272624', overflow: 'hidden' }}>
          <div style={S.metaRow}>
            <span style={{ color: '#6b6865' }}>Tahun terbit</span>
            <span style={{ color: '#c8c5bf', fontVariantNumeric: 'tabular-nums' }}>{data.tahun}</span>
          </div>
          <div style={{ ...S.metaRow, ...S.divider }}>
            <span style={{ color: '#6b6865' }}>Status</span>
            <span style={{ fontSize: '11px', fontWeight: 500, color: aktif ? '#4ade80' : '#f87171' }}>
              {data.status}
            </span>
          </div>
          {pasalMatchText && (
            <div style={{ ...S.metaRow, ...S.divider, gap: '12px' }}>
              <span style={{ color: '#6b6865', flexShrink: 0 }}>Pasal relevan</span>
              <span style={{ fontSize: '11px', color: '#c8c5bf', textAlign: 'right' }}>{pasalMatchText}</span>
            </div>
          )}
        </div>

        {/* Snippet */}
        {data.snippet && (
          <div>
            <p style={S.sectionLabel}>Kutipan terkait</p>
            <div
              style={{
                fontSize: '12px',
                color: '#9b9894',
                lineHeight: 1.65,
                background: '#161514',
                border: '1px solid #272624',
                borderRadius: '8px',
                padding: '12px 14px 12px 20px',
                position: 'relative',
                fontStyle: 'italic',
              }}
              className="text-pretty"
            >
              <span style={{
                position: 'absolute',
                left: '8px',
                top: '8px',
                fontSize: '18px',
                color: '#3a3835',
                fontFamily: 'Georgia, serif',
                lineHeight: 1,
                userSelect: 'none',
              }}>&ldquo;</span>
              {data.snippet}
            </div>
          </div>
        )}

        {/* Loading pasal */}
        {loadingDetail && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', color: '#6b6865', fontSize: '12px' }}>
            <Loader2 size={14} className="animate-spin" />
            <span>Memuat isi pasal...</span>
          </div>
        )}

        {detailError && (
          <p style={{ fontSize: '12px', color: '#f87171' }}>
            Gagal memuat isi pasal: {detailError}
          </p>
        )}

        {/* Pasal accordion */}
        {relevantArticles.length > 0 && (
          <div>
            <p style={S.sectionLabel}>Isi pasal</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {relevantArticles.map((article) => (
                <PasalAccordion
                  key={article.id}
                  article={article}
                  expanded={expandedPasals.has(article.id)}
                  onToggle={() => togglePasal(article.id)}
                />
              ))}
            </div>
          </div>
        )}

        {relevantArticles.length === 0 && !loadingDetail && data.pasalLinks && data.pasalLinks.length > 0 && (
          <div>
            <p style={S.sectionLabel}>Tautan pasal relevan</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {data.pasalLinks.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 9px',
                    borderRadius: '6px',
                    background: '#161514',
                    border: '1px solid #272624',
                    color: '#c8c5bf',
                    fontSize: '11px',
                    textDecoration: 'none',
                  }}
                >
                  <span>{item.pasal}</span>
                  <ExternalLink size={10} style={{ color: '#6b6865' }} />
                </a>
              ))}
            </div>
          </div>
        )}

        {detail && relevantArticles.length === 0 && (!data.pasalLinks || data.pasalLinks.length === 0) && !loadingDetail && pasalMatchText && (
          <p style={{ fontSize: '12px', color: '#6b6865', fontStyle: 'italic' }}>
            Isi pasal {pasalMatchText} tidak tersedia via REST API.
          </p>
        )}

        {/* Relationships */}
        {detail?.relationships && detail.relationships.length > 0 && (
          <div>
            <p style={S.sectionLabel}>Relasi ({detail.relationships.length})</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {detail.relationships.map((rel, i) => {
                const relKey = rel.type.toLowerCase()
                let relColor = '#6b6865'
                if (relKey.includes('cabut')) relColor = '#f87171'
                else if (relKey.includes('laksana')) relColor = '#4ade80'
                else if (relKey.includes('ubah') || relKey.includes('rujuk')) relColor = '#60a5fa'

                return (
                  <button
                    key={i}
                    onClick={() => { onSearch(rel.related_work.title); onClose() }}
                    className="active:scale-[0.98] transition-[background-color,transform] duration-100 cursor-pointer group"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      background: '#161514',
                      border: '1px solid #272624',
                      textAlign: 'left',
                      width: '100%',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#1f1e1c'; e.currentTarget.style.borderColor = '#3a3835' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#161514'; e.currentTarget.style.borderColor = '#272624' }}
                  >
                    <span style={{ fontSize: '10px', fontWeight: 500, color: relColor, flexShrink: 0, paddingTop: '2px' }}>
                      {rel.type}
                    </span>
                    <span style={{ fontSize: '11px', color: '#9b9894', lineHeight: 1.4, flex: 1 }} className="text-pretty">
                      {rel.related_work.title}
                    </span>
                    <ArrowRight size={11} style={{ color: '#3a3835', flexShrink: 0, marginTop: '3px', transition: 'color 0.1s' }}
                      className="group-hover:!text-[#6b6865]"
                    />
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={S.footer}>
        <a
          href={pasal1Url}
          target="_blank"
          rel="noopener noreferrer"
          className="active:scale-[0.96] transition-[color,background-color,border-color,transform] duration-150 cursor-pointer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '8px',
            background: '#1f1e1c',
            border: '1px solid #3a3835',
            color: '#c8c5bf',
            fontSize: '12px',
            fontWeight: 500,
            textDecoration: 'none',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = '#2a2926'; (e.currentTarget as HTMLAnchorElement).style.color = '#e8e5df' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = '#1f1e1c'; (e.currentTarget as HTMLAnchorElement).style.color = '#c8c5bf' }}
        >
          <ExternalLink size={13} />
          Buka di pasal.id
        </a>
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="active:scale-[0.96] transition-[color,transform] duration-150 cursor-pointer"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              color: '#6b6865',
              fontSize: '11px',
              textDecoration: 'none',
              background: 'none',
              border: 'none',
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = '#9b9894' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = '#6b6865' }}
          >
            <ExternalLink size={11} />
            Sumber Lembaran Negara
          </a>
        )}
      </div>
    </div>
  )
}

function PasalAccordion({
  article,
  expanded,
  onToggle,
}: {
  article: Article
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <div style={{ borderRadius: '6px', border: '1px solid #272624', overflow: 'hidden' }}>
      <button
        onClick={onToggle}
        className="cursor-pointer transition-[background-color] duration-100"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: 'none',
          border: 'none',
          textAlign: 'left',
          color: '#c8c5bf',
          fontSize: '12px',
          fontWeight: 500,
        }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = '#1f1e1c' }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'none' }}
      >
        <span>Pasal {article.number}</span>
        {expanded
          ? <ChevronDown size={13} style={{ color: '#6b6865', flexShrink: 0 }} />
          : <ChevronRight size={13} style={{ color: '#6b6865', flexShrink: 0 }} />
        }
      </button>
      {expanded && (
        <div
          style={{
            padding: '8px 12px 12px',
            fontSize: '11.5px',
            color: '#9b9894',
            lineHeight: 1.65,
            whiteSpace: 'pre-wrap',
            borderTop: '1px solid #272624',
            background: '#161514',
          }}
          className="text-pretty"
        >
          {article.content}
        </div>
      )}
    </div>
  )
}
