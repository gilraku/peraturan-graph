# Peraturan Knowledge Graph 🌿

Aplikasi web interaktif premium untuk memvisualisasikan hubungan hirarki dan keterkaitan antar peraturan hukum di Indonesia dalam bentuk **Knowledge Graph** dinamis. 

Didesain khusus dengan antarmuka modern, gelap (*dark-mode first*), performa tinggi, dan animasi mikro yang sangat responsif untuk memberikan pengalaman eksplorasi hukum terbaik.

---

## ✨ Fitur Utama

- **🔍 Pencarian Cerdas Real-time** – Cari topik hukum apapun (misalnya: *"reklamasi hutan"*, *"lingkungan hidup"*) untuk langsung menarik data secara dinamis dari **pasal.id API**.
- **🕸️ Visualisasi Knowledge Graph Dinamis** – Menampilkan visualisasi interaktif keterkaitan antara topik, jenis peraturan, dan pasal-pasal hukum menggunakan **@xyflow/react** (React Flow).
- **🎨 Skema Warna Berbasis Jenis Peraturan** – Klasifikasi visual instan dengan kode warna yang berbeda untuk berbagai level peraturan seperti **UU, PP, Perpres, Permen, Perda,** dan lainnya.
- **⚠️ Deteksi & Indikator Status Hukum** – Visualisasi otomatis untuk status peraturan yang tidak berlaku, dicabut, atau diubah dengan opacity redup dan peringatan kontekstual untuk mencegah disinformasi.
- **🎛️ Panel Detail Komprehensif** – Sidebar panel premium saat sebuah node diklik, menampilkan:
  - **Meta Peraturan:** Nomor, tahun, status, dan riwayat.
  - **Isi Pasal Lengkap:** Konten hukum asli secara terstruktur.
  - **Navigasi Terintegrasi:** Tombol pintas untuk menelusuri topik terkait atau membuka halaman dokumen langsung di pasal.id.
- **⚡ Optimalisasi & Transisi Halus** – Dilengkapi dengan efek blur kaca (*glassmorphic headers*), skeleton loaders dinamis, penanganan error cerdas, dan interaksi kanvas yang memukau.

---

## 🛠️ Tech Stack

- **Framework:** [Next.js 16 (App Router)](https://nextjs.org/)
- **Bahasa:** [TypeScript](https://www.typescriptlang.org/)
- **Visualisasi Graph:** [@xyflow/react (React Flow)](https://reactflow.dev/)
- **Styling & Desain:** [Tailwind CSS v4](https://tailwindcss.com/) & Vanilla CSS modern
- **Sumber Data:** [pasal.id API](https://pasal.id) (melalui Next.js Server-side API Routes Proxy)
- **Kumpulan Ikon:** [Lucide React](https://lucide.dev/)

---

## 📁 Struktur Proyek

```bash
peraturan-graph/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── search/route.ts       # API Proxy pencarian ke pasal.id
│   │   │   └── law/[id]/route.ts     # API Proxy detail peraturan
│   │   ├── globals.css               # Desain sistem & variabel CSS kustom
│   │   ├── layout.tsx                # Layout dasar dengan font Lora & Inter
│   │   └── page.tsx                  # Halaman utama aplikasi (State & Canvas)
│   ├── components/
│   │   ├── SearchBar.tsx             # Komponen bar pencarian premium
│   │   ├── RegulationGraph.tsx       # Pembungkus kanvas React Flow utama
│   │   ├── nodes/
│   │   │   ├── TopicNode.tsx         # Kustom node untuk pusat topik pencarian
│   │   │   └── RegulationNode.tsx    # Kustom node untuk peraturan & pasal hukum
│   │   └── panels/
│   │       └── DetailPanel.tsx       # Sidebar panel informasi pasal & regulasi
│   ├── lib/
│   │   ├── types.ts                  # Definisi tipe data & skema domain
│   │   ├── pasal-api.ts              # Service fetch internal client-side
│   │   └── graph-builder.ts          # Algoritma konversi data API -> Node & Edge Graph
└── package.json
```

---

## 🚀 Memulai Aplikasi

### 1. Prasyarat
Pastikan Anda sudah menginstal [Node.js](https://nodejs.org/) (versi 18.x atau yang lebih baru).

### 2. Kloning & Instalasi Dependensi
```bash
# Instal dependensi
npm install
```

### 3. Konfigurasi Environment Variables
Buat file bernama `.env.local` pada direktori root proyek Anda dan masukkan API Key pasal.id:

```env
PASAL_API_KEY=your_pasal_api_key_here
```

> [!NOTE]
> File `.env.local` telah otomatis diabaikan oleh `.gitignore` demi menjaga kerahasiaan kredensial API Anda. Jangan pernah mengunggah token ini ke repositori publik.

### 4. Jalankan Development Server
```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) pada browser Anda untuk melihat hasilnya.

---

## 🛡️ Lisensi & Sumber Data

Hak Cipta © 2026 Gilang.
Seluruh data hukum di dalam aplikasi ini bersumber langsung dari API resmi **pasal.id**. Hak cipta dari dokumen hukum dan isi pasal tetap menjadi milik Pemerintah Republik Indonesia dan pihak pasal.id.