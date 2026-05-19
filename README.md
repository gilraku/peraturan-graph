# CLAUDE.md — Peraturan Knowledge Graph

## Project Overview

Aplikasi web interaktif yang memvisualisasikan hubungan antar peraturan hukum Indonesia dalam bentuk **knowledge graph**. User mengetik topik (contoh: "reklamasi hutan"), sistem mengambil data dari pasal.id API, lalu menampilkan peraturan dan pasal terkait sebagai node dan edge di graph interaktif menggunakan React Flow.

**Stack:** Next.js 15 (App Router) + TypeScript + React Flow + Tailwind CSS  
**Data source:** pasal.id REST API (Bearer token, disimpan di `.env.local`)  
**Deploy target:** Vercel

---

## API pasal.id

Base URL: `https://pasal.id/api/v1`

### Endpoints yang digunakan

```
GET /search?q={query}&limit={n}
```
Search peraturan/pasal berdasarkan keyword.

### Autentikasi

API pasal.id menggunakan Bearer token. Token disimpan di `.env.local` (jangan hardcode):

```
PASAL_API_KEY=pasal_mcp_5ee06e6fb75d
```

Tambahkan `.env.local` ke `.gitignore` — sudah otomatis di-ignore oleh Next.js template.

Untuk Vercel deployment, tambahkan `PASAL_API_KEY` di Environment Variables dashboard Vercel.

**Response shape (assumed dari dokumentasi publik):**
```json
{
  "data": [
    {
      "id": "string",
      "nomor_pasal": "Pasal 43",
      "isi": "Pemegang izin reklamasi wajib...",
      "peraturan": {
        "id": "string",
        "judul": "PP Nomor 76 Tahun 2008",
        "jenis": "PP",
        "nomor": "76",
        "tahun": 2008,
        "status": "Berlaku"
      }
    }
  ],
  "total": 42
}
```

```
GET /laws/{id}
```
Ambil detail satu peraturan beserta semua pasalnya.

**PENTING:** API pasal.id mengembalikan 401 jika dipanggil dari server (mungkin perlu header `Origin`). Panggil dari Next.js API Route (server-side) agar bisa set header dengan benar, jangan langsung dari client.

### Cara fetch yang benar (Next.js API Route)

```ts
// app/api/search/route.ts
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')

  if (!q) {
    return Response.json({ error: 'Query tidak boleh kosong' }, { status: 400 })
  }

  const res = await fetch(`https://pasal.id/api/v1/search?q=${encodeURIComponent(q)}&limit=20`, {
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${process.env.PASAL_API_KEY}`,
    },
    next: { revalidate: 3600 } // cache 1 jam
  })

  if (!res.ok) {
    return Response.json({ error: 'Gagal fetch dari pasal.id', status: res.status }, { status: res.status })
  }

  const data = await res.json()
  return Response.json(data)
}
```

```ts
// app/api/law/[id]/route.ts
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const res = await fetch(`https://pasal.id/api/v1/laws/${params.id}`, {
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${process.env.PASAL_API_KEY}`,
    },
    next: { revalidate: 3600 }
  })

  if (!res.ok) {
    return Response.json({ error: 'Peraturan tidak ditemukan' }, { status: res.status })
  }

  const data = await res.json()
  return Response.json(data)
}
```

---

## Struktur Project

```
peraturan-graph/
├── app/
│   ├── page.tsx                  # Homepage — search bar + graph
│   ├── api/
│   │   ├── search/route.ts       # Proxy ke pasal.id search
│   │   └── law/[id]/route.ts     # Proxy ke pasal.id law detail
│   └── layout.tsx
├── components/
│   ├── SearchBar.tsx             # Input + tombol search
│   ├── RegulationGraph.tsx       # React Flow wrapper utama
│   ├── nodes/
│   │   ├── RegulationNode.tsx    # Node peraturan (UU/PP/Permen dll)
│   │   └── PasalNode.tsx         # Node pasal individual
│   └── panels/
│       └── DetailPanel.tsx       # Sidebar detail saat node diklik
├── lib/
│   ├── pasal-api.ts              # Fungsi fetch ke /api/search & /api/law
│   ├── graph-builder.ts          # Transform data API → React Flow nodes/edges
│   └── types.ts                  # TypeScript types
├── hooks/
│   └── useGraph.ts               # State management graph
└── CLAUDE.md
```

---

## Data Model & Graph Logic

### Types

```ts
// lib/types.ts

export type JenisPeraturan = 'UU' | 'PP' | 'Perpres' | 'Permen' | 'Perda' | 'Lainnya'

export type StatusPeraturan = 'Berlaku' | 'Dicabut' | 'Diubah' | 'Tidak Berlaku'

export interface Peraturan {
  id: string
  judul: string
  jenis: JenisPeraturan
  nomor: string
  tahun: number
  status: StatusPeraturan
  tentang?: string
}

export interface Pasal {
  id: string
  nomor_pasal: string
  isi: string
  peraturan: Peraturan
}

export interface SearchResult {
  data: Pasal[]
  total: number
}

// React Flow custom node data
export interface RegulationNodeData {
  label: string
  jenis: JenisPeraturan
  tahun: number
  status: StatusPeraturan
  pasalCount: number
  peraturanId: string
}

export interface PasalNodeData {
  label: string       // "Pasal 43"
  isi: string         // isi pasal (truncated)
  peraturanId: string
  pasalId: string
}
```

### Graph Builder Logic

Transform hasil search API menjadi nodes & edges React Flow:

```ts
// lib/graph-builder.ts
import { Node, Edge } from '@xyflow/react'
import { Pasal, RegulationNodeData, PasalNodeData } from './types'

export function buildGraph(results: Pasal[], query: string) {
  const nodes: Node[] = []
  const edges: Edge[] = []

  // Group pasal by peraturan
  const peraturanMap = new Map<string, { peraturan: Pasal['peraturan'], pasals: Pasal[] }>()

  for (const pasal of results) {
    const pid = pasal.peraturan.id
    if (!peraturanMap.has(pid)) {
      peraturanMap.set(pid, { peraturan: pasal.peraturan, pasals: [] })
    }
    peraturanMap.get(pid)!.pasals.push(pasal)
  }

  // NODE: Topic (center)
  nodes.push({
    id: 'topic',
    type: 'topicNode',
    position: { x: 0, y: 0 },
    data: { label: query }
  })

  // NODE: Peraturan + Pasal, arranged in circle
  let peraturanIndex = 0
  const peraturanList = Array.from(peraturanMap.values())
  const angleStep = (2 * Math.PI) / peraturanList.length

  for (const { peraturan, pasals } of peraturanList) {
    const angle = angleStep * peraturanIndex
    const radius = 350
    const px = Math.cos(angle) * radius
    const py = Math.sin(angle) * radius

    // Peraturan node
    const peraturanNodeId = `peraturan-${peraturan.id}`
    nodes.push({
      id: peraturanNodeId,
      type: 'regulationNode',
      position: { x: px, y: py },
      data: {
        label: peraturan.judul,
        jenis: peraturan.jenis,
        tahun: peraturan.tahun,
        status: peraturan.status,
        pasalCount: pasals.length,
        peraturanId: peraturan.id
      } as RegulationNodeData
    })

    // Edge: topic → peraturan
    edges.push({
      id: `e-topic-${peraturanNodeId}`,
      source: 'topic',
      target: peraturanNodeId,
      label: 'mengatur',
      animated: true,
      style: { stroke: '#6366f1' }
    })

    // Pasal nodes (muncul di sekitar peraturan node-nya)
    pasals.slice(0, 5).forEach((pasal, i) => { // max 5 pasal per peraturan
      const pasalAngle = angle + (i - pasals.length / 2) * 0.3
      const pasalRadius = 200
      const pasalNodeId = `pasal-${pasal.id}`

      nodes.push({
        id: pasalNodeId,
        type: 'pasalNode',
        position: {
          x: px + Math.cos(pasalAngle) * pasalRadius,
          y: py + Math.sin(pasalAngle) * pasalRadius
        },
        data: {
          label: pasal.nomor_pasal,
          isi: pasal.isi.slice(0, 120) + '...',
          peraturanId: peraturan.id,
          pasalId: pasal.id
        } as PasalNodeData
      })

      // Edge: peraturan → pasal
      edges.push({
        id: `e-${peraturanNodeId}-${pasalNodeId}`,
        source: peraturanNodeId,
        target: pasalNodeId,
        style: { stroke: '#94a3b8', strokeDasharray: '4 2' }
      })
    })

    peraturanIndex++
  }

  return { nodes, edges }
}
```

---

## Komponen React Flow

### RegulationGraph.tsx (wrapper utama)

```tsx
'use client'
import { ReactFlow, Background, Controls, MiniMap } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import RegulationNode from './nodes/RegulationNode'
import PasalNode from './nodes/PasalNode'

const nodeTypes = {
  regulationNode: RegulationNode,
  pasalNode: PasalNode,
  topicNode: TopicNode, // buat inline atau file terpisah
}

export default function RegulationGraph({ nodes, edges, onNodeClick }) {
  return (
    <div className="w-full h-[600px] rounded-xl border border-slate-700 bg-slate-900">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: false }}
      >
        <Background color="#334155" gap={20} />
        <Controls />
        <MiniMap nodeColor={(n) => n.type === 'regulationNode' ? '#6366f1' : '#475569'} />
      </ReactFlow>
    </div>
  )
}
```

### RegulationNode.tsx

```tsx
import { Handle, Position } from '@xyflow/react'
import { RegulationNodeData } from '@/lib/types'

const jenisColor: Record<string, string> = {
  UU: 'bg-violet-600',
  PP: 'bg-blue-600',
  Perpres: 'bg-cyan-600',
  Permen: 'bg-teal-600',
  Perda: 'bg-green-600',
  Lainnya: 'bg-slate-600',
}

export default function RegulationNode({ data }: { data: RegulationNodeData }) {
  const color = jenisColor[data.jenis] ?? jenisColor.Lainnya
  const isActive = data.status === 'Berlaku'

  return (
    <div className={`
      rounded-lg border-2 p-3 w-52 cursor-pointer shadow-lg
      ${isActive ? 'border-slate-400 bg-slate-800' : 'border-slate-600 bg-slate-900 opacity-70'}
    `}>
      <Handle type="target" position={Position.Left} />
      <div className={`text-xs font-bold px-2 py-0.5 rounded-full w-fit mb-2 text-white ${color}`}>
        {data.jenis}
      </div>
      <div className="text-white text-xs font-semibold leading-tight line-clamp-2">
        {data.label}
      </div>
      <div className="text-slate-400 text-xs mt-1">
        {data.tahun} · {data.pasalCount} pasal relevan
      </div>
      {!isActive && (
        <div className="text-red-400 text-xs mt-1">⚠ {data.status}</div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
```

### PasalNode.tsx

```tsx
import { Handle, Position } from '@xyflow/react'
import { PasalNodeData } from '@/lib/types'

export default function PasalNode({ data }: { data: PasalNodeData }) {
  return (
    <div className="rounded-md border border-slate-600 bg-slate-800/80 p-2.5 w-44 cursor-pointer hover:border-indigo-400 transition-colors">
      <Handle type="target" position={Position.Left} />
      <div className="text-indigo-300 text-xs font-bold mb-1">{data.label}</div>
      <div className="text-slate-400 text-[10px] leading-snug line-clamp-3">{data.isi}</div>
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
```

---

## UI Layout (page.tsx)

Layout utama adalah **split view**: kiri graph, kanan detail panel.

```
┌─────────────────────────────────────────────────┐
│  [🔍 Cari topik peraturan...]    [Search]        │
├──────────────────────────┬──────────────────────┤
│                          │                      │
│    REACT FLOW GRAPH      │   DETAIL PANEL       │
│    (full height)         │   (saat node diklik) │
│                          │                      │
│  node = peraturan/pasal  │  - Judul peraturan   │
│  edge = relasi hirarki   │  - Isi pasal lengkap │
│                          │  - Status berlaku    │
│                          │  - Link ke pasal.id  │
└──────────────────────────┴──────────────────────┘
```

State yang dikelola di `page.tsx`:
- `query: string` — keyword pencarian saat ini
- `isLoading: boolean`
- `nodes: Node[]`, `edges: Edge[]`
- `selectedNode: Node | null` — untuk DetailPanel
- `error: string | null`

---

## Fitur MVP (wajib diimplementasi)

1. **Search bar** — input keyword, submit dengan Enter atau tombol
2. **Graph visualization** — node peraturan & pasal, edge relasi hirarki
3. **Node color coding** — beda warna per jenis peraturan (UU, PP, Permen, dll)
4. **Status indicator** — peraturan yang dicabut/tidak berlaku tampil beda (opacity rendah + warning)
5. **Click to detail** — klik node → sidebar menampilkan info lengkap + isi pasal
6. **Loading state** — skeleton atau spinner saat fetch
7. **Error state** — pesan jelas jika API gagal
8. **Link ke pasal.id** — setiap node ada tombol "Lihat di pasal.id" yang buka tab baru

---

## Fitur yang TIDAK perlu diimplementasi di MVP

- Autentikasi user
- Simpan riwayat pencarian ke database
- Filter/sort node di graph
- Export graph sebagai gambar
- Mode dark/light toggle (default dark saja)
- Animasi transisi node

---

## Dependencies

```bash
npm install @xyflow/react
npm install @xyflow/react lucide-react
# Tailwind CSS sudah ada di Next.js 15 template
```

`package.json` utama:
```json
{
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "@xyflow/react": "^12.0.0",
    "lucide-react": "^0.400.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "@types/node": "^20.0.0",
    "@types/react": "^19.0.0",
    "tailwindcss": "^3.4.0"
  }
}
```

---

## Cara Inisialisasi Project

```bash
npx create-next-app@latest peraturan-graph \
  --typescript \
  --tailwind \
  --app \
  --src-dir=false \
  --import-alias="@/*"

cd peraturan-graph
npm install @xyflow/react lucide-react
```

---

## Environment Variables

Buat file `.env.local` di root project sebelum menjalankan development server:

```
PASAL_API_KEY=pasal_mcp_5ee06e6fb75d
```

File ini sudah otomatis di-ignore oleh Next.js (`.gitignore` default). Jangan pernah commit token ini ke Git.

Untuk Vercel: tambahkan `PASAL_API_KEY` di **Settings → Environment Variables** pada project dashboard.

---

## Verifikasi API Sebelum Implementasi

Sebelum mulai coding, verifikasi dulu API berjalan dengan benar:

```bash
curl -H "Authorization: Bearer pasal_mcp_5ee06e6fb75d" \
  "https://pasal.id/api/v1/search?q=reklamasi+hutan"
```

Jika response OK (200), lanjut implementasi langsung dengan real API — tidak perlu mock data.

Jika response error, cek:
- Token sudah benar di `.env.local`
- Variabel dibaca dengan `process.env.PASAL_API_KEY` (bukan dari client-side)
- Fetch dilakukan dari API Route (server-side), bukan dari komponen React langsung

---

## Urutan Implementasi yang Disarankan

1. **Setup project** — inisialisasi Next.js + install dependencies
2. **`.env.local`** — buat file dengan `PASAL_API_KEY`, verifikasi dengan curl
3. **Types** — buat `lib/types.ts` sesuai response shape real API
4. **API Routes** — buat `/api/search/route.ts` dan `/api/law/[id]/route.ts`
5. **`lib/pasal-api.ts`** — fungsi fetch client-side ke API routes internal
6. **Graph builder** — buat `lib/graph-builder.ts`
7. **Custom nodes** — buat `RegulationNode`, `PasalNode`, `TopicNode`
8. **RegulationGraph** — assembling React Flow dengan custom nodes
9. **SearchBar** — komponen input sederhana
10. **DetailPanel** — sidebar yang muncul saat node diklik
11. **page.tsx** — gabungkan semua dengan state management
12. **Polish** — loading state, error state, empty state

---

## Catatan Penting

- **React Flow membutuhkan parent dengan `width` dan `height` yang eksplisit** — jangan lupa set `h-[600px]` atau sejenisnya pada wrapper div
- **Import CSS React Flow** wajib: `import '@xyflow/react/dist/style.css'` di file yang menggunakan ReactFlow atau di `layout.tsx`
- **`nodeTypes` harus didefinisikan di luar komponen** (bukan inside render) agar tidak re-render terus
- **`PASAL_API_KEY` hanya boleh diakses server-side** — via `process.env.PASAL_API_KEY` di API Route, bukan di komponen React (client-side tidak bisa baca env var tanpa prefix `NEXT_PUBLIC_`, dan token tidak boleh expose ke client)
- **Gunakan `'use client'`** pada semua komponen yang menggunakan React Flow karena mereka butuh browser API
- **Cache response** dengan `next: { revalidate: 3600 }` pada fetch di API Route untuk hemat kuota API