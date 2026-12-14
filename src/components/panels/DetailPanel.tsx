'use client'
import { useState, useEffect, useMemo } from 'react'
import { X, ExternalLink, ChevronDown, ChevronRight, Loader2, ArrowRight, Search, GitBranch } from 'lucide-react'
import type { Node } from '@xyflow/react'
import type { RegulationNodeData, LawDetail, Article, LawRelationship } from '@/lib/types'
import { isAktif } from '@/lib/types'
import { fetchLawDetail, extractPasalNumbers } from '@/lib/pasal-api'
import { JENIS_ACCENT, relEdgeColor } from '@/lib/graph-builder'

interface Props {
  node: Node | null
  onClose: () => void
  onSearch: (query: string) => void
  onSelectRelation: (sourceNode: Node, rel: LawRelationship) => void
}

const S = {
  panel: {
    position: 'absolute' as const,
    right: '12px',
    top: '68px',
    bottom: '12px',
    width: '350px',
    maxWidth: 'calc(100vw - 24px)',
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

export default function DetailPanel({ node, onClose, onSearch, onSelectRelation }: Props) {
  const [detail, setDetail] = useState<LawDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [expandedPasals, setExpandedPasals] = useState<Set<number>>(new Set())

  const data = node?.data as unknown as RegulationNodeData | undefined
  const pasalMatchText = typeof data?.pasalMatch === 'string' ? data.pasalMatch : ''
  const matchingNumbers = useMemo(() => extractPasalNumbers(pasalMatchText), [pasalMatchText])
  const matchingKey = matchingNumbers.join(',')

  useEffect(() => {
    if (!data?.frbrUri) {
      setDetail(null)
      setDetailError(null)
      setLoadingDetail(false)
      return
    }
    let cancelled = false
    setDetail(null)
    setDetailError(null)
    setExpandedPasals(new Set())
    setLoadingDetail(true)

    const pasals = matchingKey ? matchingKey.split(',') : []
    fetchLawDetail(data.frbrUri, pasals)
      .then((res) => {
        if (cancelled) return
        setDetail(res)
        // Auto-expand first article if loaded via MCP/REST
        const firstArticle = res.articles?.find((a) => a.content)
        if (firstArticle) {
          setExpandedPasals(new Set([firstArticle.id]))
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setDetailError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })

    return () => {
      cancelled = true
    }
  }, [data?.frbrUri, matchingKey])

  if (!node || !data) return null
  if (node.type !== 'regulationNode') return null

  const aktif = isAktif(data.status)
  const accent = JENIS_ACCENT[data.jenis] ?? JENIS_ACCENT.Lainnya
  const pasal1Url =
    data.url ||
    detail?.url ||
    detail?.work?.url ||
    (data.frbrUri ? `https://pasal.id${data.frbrUri}` : 'https://pasal.id')
  const sourceUrl = detail?.work?.source_url ?? detail?.source_url

  const allArticlesWithContent = detail?.articles?.filter((a) => Boolean(a.content)) ?? []
  const relevantArticles =
    matchingNumbers.length > 0
      ? allArticlesWithContent.filter((a) => matchingNumbers.includes(a.number))
      : []
  const displayArticles = relevantArticles.length > 0 ? relevantArticles : allArticlesWithContent

  const relationships = detail?.relationships ?? []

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '12px', color: '#9b9894', fontWeight: 500 }}>
            Detail Peraturan
          </span>
          {detail?.mcp_meta?.connected && (
            <span
              style={{
                fontSize: '9.5px',
                color: '#4ade80',
                background: 'rgba(74,222,128,0.1)',
                border: '1px solid rgba(74,222,128,0.22)',
                borderRadius: '999px',
                padding: '1px 6px',
              }}
              title="Data diperkaya melalui Pasal.id MCP"
            >
              MCP
            </span>
          )}
        </div>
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
          {data.tahun > 0 && (
            <div style={S.metaRow}>
              <span style={{ color: '#6b6865' }}>Tahun terbit</span>
              <span style={{ color: '#c8c5bf', fontVariantNumeric: 'tabular-nums' }}>{data.tahun}</span>
            </div>
          )}
          <div style={{ ...S.metaRow, ...(data.tahun > 0 ? S.divider : {}) }}>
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

        {/* Summary from MCP */}
        {detail?.summary && (
          <div>
            <p style={S.sectionLabel}>Ringkasan</p>
            <p
              style={{
                fontSize: '12px',
                color: '#b4b0aa',
                lineHeight: 1.65,
                background: '#161514',
                border: '1px solid #272624',
                borderRadius: '8px',
                padding: '10px 12px',
              }}
              className="text-pretty"
            >
              {detail.summary}
            </p>
          </div>
        )}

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

        {/* Loading detail */}
        {loadingDetail && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0', color: '#6b6865', fontSize: '12px' }}>
            <Loader2 size={14} className="animate-spin" />
            <span>Memuat relasi &amp; isi pasal via MCP...</span>
          </div>
        )}

        {detailError && (
          <p style={{ fontSize: '12px', color: '#f87171' }}>
            Gagal memuat detail: {detailError}
          </p>
        )}

        {/* Pasal accordion (from MCP read_law/get_pasal) */}
        {displayArticles.length > 0 && (
          <div>
            <p style={S.sectionLabel}>Isi pasal</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {displayArticles.map((article) => (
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

        {/* Clickable Pasal links */}
        {data.pasalLinks && data.pasalLinks.length > 0 && (
          <div>
            <p style={S.sectionLabel}>Tautan pasal relevan</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {data.pasalLinks.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-[background-color,border-color]"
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

        {/* Relationships */}
        {relationships.length > 0 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <p style={{ ...S.sectionLabel, marginBottom: 0 }}>
                Relasi antar regulasi ({relationships.length})
              </p>
              <span style={{ fontSize: '10px', color: '#6b6865', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                <GitBranch size={10} />
                Klik untuk fokus di graph
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {relationships.map((rel, i) => {
                const relColor = relEdgeColor(rel.type)

                return (
                  <div
                    key={`${rel.type}-${rel.related_work.frbr_uri || rel.related_work.title}-${i}`}
                    style={{
                      display: 'flex',
                      alignItems: 'stretch',
                      borderRadius: '6px',
                      background: '#161514',
                      border: '1px solid #272624',
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      onClick={() => onSelectRelation(node, rel)}
                      className="active:scale-[0.99] transition-[background-color] duration-100 cursor-pointer group"
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '8px 10px',
                        background: 'transparent',
                        border: 'none',
                        textAlign: 'left',
                        flex: 1,
                        minWidth: 0,
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#1f1e1c' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                      title="Tambahkan & fokuskan di Knowledge Graph"
                    >
                      <span style={{ fontSize: '10px', fontWeight: 500, color: relColor, flexShrink: 0, paddingTop: '2px' }}>
                        {rel.type}
                      </span>
                      <span style={{ fontSize: '11px', color: '#b4b0aa', lineHeight: 1.4, flex: 1 }} className="text-pretty">
                        {rel.related_work.title}
                      </span>
                      <ArrowRight
                        size={11}
                        style={{ color: '#4a4845', flexShrink: 0, marginTop: '3px' }}
                      />
                    </button>
                    <button
                      onClick={() => { onSearch(rel.related_work.title); onClose() }}
                      className="cursor-pointer transition-[color,background-color]"
                      style={{
                        padding: '0 8px',
                        background: 'transparent',
                        border: 'none',
                        borderLeft: '1px solid #242220',
                        color: '#5a5753',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#1f1e1c'; e.currentTarget.style.color = '#c8c5bf' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#5a5753' }}
                      title="Jadikan topik pencarian baru"
                      aria-label="Jadikan topik pencarian baru"
                    >
                      <Search size={11} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {detail && !loadingDetail && relationships.length === 0 && (
          <p style={{ fontSize: '11.5px', color: '#6b6865', fontStyle: 'italic', lineHeight: 1.5 }}>
            {detail.mcp_meta?.connected
              ? 'Belum ada relasi antar regulasi yang tercatat untuk peraturan ini.'
              : `Relasi belum termuat${detail.mcp_meta?.error ? ` (${detail.mcp_meta.error})` : ''}.`}
          </p>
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
        <span>{article.heading || `Pasal ${article.number}`}</span>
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
