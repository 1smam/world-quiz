# FlagPulse — World Flags Quiz (197 Countries)

Aplikasi web kuis bendera dunia yang terinspirasi dari [`sporcle.com/games/g/worldflags`](https://www.sporcle.com/games/g/worldflags), dibangun dengan workflow **Reference Analysis → PRD.md → Architecture → Pure Engine + Unit Tests → UI & Verification**.

## Fitur Utama

- **197 Negara lengkap** (193 anggota PBB + Vatican City, Palestine, Kosovo, Taiwan).
- **Auto-accept tanpa Enter** dengan alias Bahasa Inggris & Bahasa Indonesia (`USA`, `UK`, `Inggris`, `Jepang`, `Pantai Gading`, `Selandia Baru`, dll.).
- **Mode ganda**: `Classic` (hitung mundur, 18:00 untuk World) dan `Practice` (tanpa batas waktu).
- **Filter kawasan langsung**: `World`, `Africa`, `Asia`, `Europe`, `N. America`, `S. America`, `Oceania`.
- **Filter grid**: `All`, `Remaining`, `Solved`, dan `Missed` (saat selesai).
- **Focus & Hint system**: klik bendera untuk fokus, navigasi `←` / `→`, dan tombol `Hint`.
- **Pause anti-curang** (`Escape` atau tombol `Pause`) dengan efek blur pada grid.
- **Retry Missed (N)** untuk langsung mengulang bendera yang terlewat saja.
- **Dark Mode, Efek Suara Web Audio, & Personal Best lokal** (`localStorage`).
- **Fallback offline bendera**: otomatis memakai emoji bendera + kode ISO jika SVG gagal dimuat.

## Cara Menjalankan

Karena menggunakan ES Modules (`type="module"`), jalankan melalui static server lokal:

```bash
cd world-quiz
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Menjalankan Unit Tests

```bash
node --test tests/game.test.js
```

## Peta Dokumentasi Workflow (`docs/`)

- `docs/REFERENCE_ANALYSIS.md` — Bedah mekanik, pain points, edge case, dan diferensiasi dari Sporcle.
- `docs/PRD.md` — Single Source of Truth kebutuhan produk, scope, skema data, dan Definition of Done.
- `docs/ARCHITECTURE.md` — Struktur modul, state machine, strategi rendering, dan design tokens.
