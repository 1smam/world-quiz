# Arsitektur Teknis & Desain: FlagPulse

## 1. Pilihan Stack

- **HTML5 + CSS3 + Vanilla ES Modules (`type="module"`)**
- **Tanpa build step & tanpa npm dependencies**
  - Langsung jalan di static server mana pun (`python3 -m http.server`, `npx serve`, GitHub Pages, Netlify).
  - Unit test berjalan langsung menggunakan `node --test` bawaan Node.js.
  - Kode mudah dibaca dan dimodifikasi oleh manusia maupun AI.

---

## 2. Struktur Direktori

```text
world-flags-quiz/
├── index.html                 # Struktur semantik UI, sticky HUD, grid, modal
├── README.md                  # Panduan menjalankan & ringkasan proyek
├── docs/
│   ├── REFERENCE_ANALYSIS.md  # Bedah referensi Sporcle
│   ├── PRD.md                 # Spesifikasi produk (Single Source of Truth)
│   └── ARCHITECTURE.md        # Arsitektur teknis & design tokens
├── css/
│   └── styles.css             # Tema Light/Dark, layout responsif, animasi
├── js/
│   ├── countries.js           # Data 197 negara + alias + helper emoji
│   ├── matcher.js             # Normalisasi teks, deteksi collision, pencocokan
│   ├── game.js                # State machine kuis (pure, bebas DOM)
│   ├── sound.js               # Sintesis efek suara Web Audio API
│   ├── storage.js             # Persistensi localStorage yang aman
│   └── app.js                 # Pengikat DOM, event handler, pembaruan kartu
└── tests/
    └── game.test.js           # Unit test dataset, matcher, dan game engine
```

Prinsip utama: **pisahkan logika murni (`countries.js`, `matcher.js`, `game.js`) dari efek samping browser (`sound.js`, `storage.js`, `app.js`).** Dengan begitu seluruh aturan inti bisa diuji otomatis tanpa browser.

---

## 3. State Machine Kuis

```text
  [idle] ──start() / submitInput()──▶ [playing]
                                       │  ▲  │
                               pause() │  │  │ resume()
                                       ▼  │  │
                                     [paused]│
                                             │
            all solved / tick to 0 / giveUp()│
                                             ▼
                                        [finished]
                                             │
                         Play Again / Retry Missed (reset)
                                             ▼
                                     [idle] / [playing]
```

- Saat `idle`, mengetik langsung di kolom input atau menekan `Start Quiz` akan memulai timer.
- Saat `paused`, timer berhenti dan grid diberi efek blur (`pause-overlay`).
- Saat `finished`, `endReason` bernilai `"completed"`, `"timeout"`, atau `"gave_up"`, dan seluruh bendera yang belum terjawab berubah menjadi status `missed`.

---

## 4. Strategi Rendering Bendera & Performa

- **Sumber gambar:** `https://flagcdn.com/{code}.svg` (rasio aspek `3:2`, tajam di semua layar Retina/4K).
- **Border halus:** Setiap frame bendera memiliki outline/border tipis agar bendera dengan tepi putih tetap kontras di Light Mode maupun Dark Mode.
- **Fallback offline otomatis:** Jika event `onerror` terjadi pada elemen `<img>`, kartu menyembunyikan gambar yang gagal dan menampilkan emoji bendera hasil `codeToFlagEmoji(code)` beserta kode ISO.
- **Pembaruan DOM terarah:** Ketika pemain menjawab benar, `app.js` **hanya memperbarui kartu DOM yang cocok** (bukan me-render ulang seluruh 197 kartu). Ini menjaga interaksi tetap mulus 60fps.

---

## 4b. Map Data Pipeline & Lazy Loading (v2)

Runtime tetap **zero-dependency & tanpa build step**. Paket npm hanya dipakai sekali di waktu build (`devDependencies`):

- **`scripts/build-map.mjs`** (`npm run build:map`): membaca `world-atlas/countries-50m.json`, memetakan 197 negara (termasuk penggabungan *Somaliland → Somalia* dan *N. Cyprus → Cyprus*, serta pencocokan *Kosovo*), memproyeksikan dengan `geoNaturalEarth1().fitWidth(1000, ...)`, memformat path dengan `digits(1)`, dan menyimpan `data/world-map.js` sebagai ES module.
- **Centroid & bbox poligon terbesar:** untuk negara lintas antimeridian / kepulauan luas (Rusia, AS, Prancis, Fiji, Kiribati), `cx`, `cy`, dan `bbox` dihitung dari poligon terbesar (`geoArea`) agar fitur zoom selalu menyorot wilayah utama.
- **Lazy loading:** `data/world-map.js` baru di-`import()` dinamis ketika pemain pertama kali membuka tab **Tebak Peta** atau menekan tombol **Hint** di **Tebak Bendera**, lalu hasilnya di-cache.

### Modul Tambahan v2
- `js/map-game.js` — State machine kuis peta (pure, bebas DOM): `queue`, `attemptsUsed` (max 3), `currentHintLevel` (0/1/2), `firstTryCount`, `skip()`, `guess()`, `getHint()`, `giveUp()`.
- `js/map-render.js` — Renderer SVG peta dunia reusable (`createWorldMap`), dipakai baik untuk peta interaktif penuh maupun mini locator map non-interaktif di *Tebak Bendera*. Mendukung wheel zoom, drag pan, pinch zoom, marker negara kecil dengan radius kompensasi zoom, dan API `zoomToCountry` / `zoomToCodes` / `flash`.
- `js/map-app.js` — Controller UI seksi *Tebak Peta* (prompt, dot percobaan, hint bendera, zoom controls, toast umpan balik, learn mode pasca-ronde).
- `tests/world-map.test.js` & `tests/map-game.test.js` — Pengujian integritas 197 geometri peta dan state machine peta.

---

## 5. Design Tokens & Layout Responsif

### Palet Warna
| Token | Light Mode | Dark Mode | Fungsi |
|---|---|---|---|
| `--bg` | `#f8fafc` | `#0b1120` | Latar halaman |
| `--surface` | `#ffffff` | `#162032` | Kartu & panel |
| `--surface-alt` | `#f1f5f9` | `#1e293b` | Tombol sekunder & tab |
| `--text` | `#0f172a` | `#f1f5f9` | Teks utama |
| `--text-muted` | `#475569` | `#94a3b8` | Label sekunder |
| `--border` | `#e2e8f0` | `#293548` | Garis tepi halus |
| `--accent` | `#0284c7` | `#38bdf8` | Aksi utama & focus ring |
| `--solved` | `#10b981` | `#34d399` | Jawaban benar |
| `--missed` | `#ef4444` | `#f87171` | Jawaban terlewat / waktu kritis |
| `--warning` | `#f59e0b` | `#fbbf24` | Peringatan waktu `< 1:00` |

### Tipografi
- UI & Label: `Plus Jakarta Sans` (fallback `system-ui, sans-serif`)
- Timer, Skor, Kode ISO: `JetBrains Mono` (fallback `ui-monospace, monospace`) dengan `font-variant-numeric: tabular-nums` agar angka tidak bergoyang saat hitung mundur.

### Grid Responsif
- `>= 1280px`: 6 kolom
- `>= 1024px`: 5 kolom
- `>= 768px`: 4 kolom
- `>= 520px`: 3 kolom
- `< 520px`: 2 kolom
