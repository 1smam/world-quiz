# FlagPulse — World Flags Quiz (197 Countries)

Aplikasi web kuis bendera dunia yang terinspirasi dari [`sporcle.com/games/g/worldflags`](https://www.sporcle.com/games/g/worldflags), dibangun dengan workflow **Reference Analysis → PRD.md → Architecture → Pure Engine + Unit Tests → UI & Verification**.

## Fitur Utama

- **Dua mode permainan utama**: **Tebak Bendera** (terinspirasi Sporcle) dan **Tebak Peta** (terinspirasi Farflung *Learn Countries*).
- **Cross-Hint 2 arah**:
  - Di **Tebak Bendera**: Hint 1 menampilkan **mini locator map** lokasi negara + kawasan; Hint 2 menambahkan huruf awal & panjang nama.
  - Di **Tebak Peta**: Hint 1 menampilkan **bendera** negara target; Hint 2 menambahkan label kawasan & **zoom peta** ke kawasan tersebut.
- **197 Negara lengkap** (193 anggota PBB + Vatican City, Palestine, Kosovo, Taiwan), termasuk marker lingkaran agar negara kecil mudah diklik di peta.
- **Auto-accept tanpa Enter** dengan alias Bahasa Inggris & Bahasa Indonesia (`USA`, `UK`, `Inggris`, `Jepang`, `Pantai Gading`, `Selandia Baru`, dll.).
- **Aturan Tebak Peta**: 3 percobaan per negara, umpan balik nama negara yang salah diklik, `Skip (S)`, `Hint (H)`, dan **Learn Mode** pasca-ronde (klik negara mana saja untuk melihat bendera & namanya).
- **Filter kawasan langsung**: `World`, `Africa`, `Asia`, `Europe`, `N. America`, `S. America`, `Oceania`.
- **Mode `Classic` / `Practice`**, urutan `Shuffled` / `A–Z`, **Pause anti-curang** (`Esc`), **Retry Missed (N)**, **Dark Mode**, efek suara Web Audio, dan **Personal Best** lokal per game (`localStorage`).
- **Peta & bendera cepat**: `data/world-map.js` di-*lazy-load* saat dibutuhkan; bendera SVG memakai fallback emoji Unicode + kode ISO bila offline.

## Cara Menjalankan

Karena menggunakan ES Modules (`type="module"`), jalankan melalui static server lokal:

```bash
cd world-quiz
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Menjalankan Unit Tests & Regenerasi Data Peta

```bash
npm test            # Menjalankan seluruh unit test (countries, matcher, game, map-game, world-map)
npm run build:map   # Opsional: hanya diperlukan jika ingin me-regenerasi data/world-map.js
```

## Peta Dokumentasi Workflow (`docs/`)

- `docs/REFERENCE_ANALYSIS.md` — Bedah mekanik, pain points, edge case, dan diferensiasi dari Sporcle.
- `docs/PRD.md` — Single Source of Truth kebutuhan produk, scope, skema data, dan Definition of Done.
- `docs/ARCHITECTURE.md` — Struktur modul, state machine, strategi rendering, dan design tokens.
