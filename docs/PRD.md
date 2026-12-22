# Product Requirements Document (PRD): FlagPulse — World Flags Quiz

**Status:** Ready for Implementation  
**Referensi Inspirasi:** `https://www.sporcle.com/games/g/worldflags`  
**Tujuan:** Membangun aplikasi web kuis bendera dunia yang cepat, bersih, responsif, dan lebih nyaman dipakai untuk latihan maupun speedrun dibanding referensi aslinya.

---

## 1. Masalah & Visi Produk

Banyak pemain suka kuis *Flags of the World* seperti Sporcle, tetapi terganggu oleh layout yang padat, ketiadaan filter sisa bendera, tidak adanya fitur mengulang bendera yang salah saja, serta keharusan login untuk menyimpan rekor pribadi.

**Visi:** Menghadirkan pengalaman kuis 197 bendera dunia yang instan (zero-setup, langsung main di browser), bersih, cepat pada setiap ketikan, dan punya alat bantu belajar yang benar-benar berguna (`Practice`, `Hint`, `Remaining`, `Retry Missed`, serta alias Inggris + Indonesia).

---

## 2. Target Pengguna

- Pemain trivia & geografi kasual yang ingin mengetes hafalan bendera dunia.
- Pelajar/pengguna Indonesia yang nyaman mengetik campuran nama Inggris (`USA`, `France`) maupun Indonesia (`Inggris`, `Jepang`, `Pantai Gading`).
- Speedrunner yang ingin memecahkan `Personal Best` per kawasan.

---

## 3. Cakupan Fitur (Scope)

### P0 — MVP (Wajib Ada)
- Dataset lengkap **197 negara** (193 PBB + Vatican City, Palestine, Kosovo, Taiwan) beserta kawasan dan alias bebas tabrakan.
- Input teks tunggal **auto-accept tanpa Enter** dengan umpan balik instan.
- Mode `Classic Timed` (default 18:00 untuk World) dan `Practice` (timer naik tanpa batas).
- Status `idle`, `playing`, `paused` (dengan grid blur), dan `finished` (`completed` / `timeout` / `gave_up`).
- Tombol `Give Up` untuk menampilkan seluruh jawaban yang terlewat.
- Pemilihan kawasan (`World 197`, `Africa 54`, `Asia 49`, `Europe 45`, `North America 23`, `South America 12`, `Oceania 14`).
- Filter grid: `All`, `Remaining`, `Solved`, dan `Missed` (saat selesai).

### P1 — Polish & UX Diferensiasi
- Urutan kartu `Shuffled` atau `A–Z`.
- Focus mode saat mengklik kartu bendera + tombol `Prev` / `Next` / `Hint`.
- Modal hasil berisi skor, persentase, waktu terpakai, hint terpakai, breakdown akurasi per benua (mode World), badge `New Personal Best!`, dan tombol **`Retry Missed (N)`**.
- `Light / Dark Mode` yang tersimpan di preferensi lokal.
- Efek suara Web Audio ringan dengan tombol mute.
- Modal Statistik (`Personal Best` per kawasan/mode + 10 riwayat terakhir) dengan tombol `Reset Stats`.

### P2 — Backlog Masa Depan (Di Luar Scope Saat Ini)
- Mode pilihan ganda (Multiple Choice).
- Papan peringkat daring & akun pengguna.
- Tantangan harian (Daily Challenge) dengan seed tanggal tetap.
- Dukungan PWA/offline bundle penuh untuk file SVG lokal.

### Tambahan v2 — Seksi Tebak Peta & Cross-Hint (P0/P1)
- **P0:** Switch tipe permainan (`Tebak Bendera` | `Tebak Peta`), peta dunia SVG interaktif (pan/zoom + marker negara kecil) dengan 197 negara, aturan 3 percobaan + reveal + skip, dan mode `Classic`/`Practice` + region/order yang dibagi bersama.
- **P0:** **Cross-Hint** dua arah:
  - Tebak Bendera: Hint 1 = mini locator map + kawasan; Hint 2 = huruf awal + panjang nama.
  - Tebak Peta: Hint 1 = bendera negara target; Hint 2 = kawasan + zoom peta ke kawasan target.
- **P1:** Post-game **Learn Mode** (klik negara mana saja di peta setelah ronde selesai untuk melihat bendera, nama, dan kawasan), statistik terpisah per tipe permainan (`flags` vs `map`), dan pintasan keyboard `H` (Hint) / `S` (Skip).

### Non-Goals
- Tidak ada backend, database eksternal, atau sistem autentikasi.
- Tidak ada iklan, pelacak analitik pihak ketiga, atau dependensi npm/build step.

---

## 4. Kebutuhan Fungsional (Functional Requirements)

- **F1 — Dataset 197 Negara:** Tepat 197 entri unik dengan distribusi: Africa (54), Asia (49), Europe (45), North America (23), South America (12), Oceania (14). Zero alias collision.
- **F2 — Pencocokan Instan (Auto-Match):** Menormalkan huruf besar/kecil, diakritik, tanda baca, titik singkatan, `&` → `and`, dan spasi berlebih. Jika cocok dengan negara aktif yang belum terjawab, langsung tandai selesai dan kosongkan input. Jika sudah terjawab, tampilkan status informatif tanpa menghitung ulang.
- **F3 — Timer & Pause:** Mode `Classic Timed` menghitung mundur dari durasi kawasan (World 18:00, Africa/Asia/Europe 8:00, N. America 5:00, S. America/Oceania 3:00). Peringatan warna amber `< 1:00`, merah berdenyut `< 0:15`. `Escape` atau tombol `Pause` menghentikan timer dan mengaburkan grid.
- **F4 — Region, Mode, Order:** Pemain dapat mengganti kawasan, mode (`classic`/`practice`), atau urutan (`shuffled`/`alpha`). Mengganti opsi saat permainan berlangsung memulai ulang sesi baru.
- **F5 — Filter Grid:** Pemain dapat menyaring kartu berdasarkan `All`, `Remaining`, `Solved`, dan `Missed` (setelah ronde selesai).
- **F6 — Focus & Hint:** Mengklik bendera yang belum terjawab memilih kartu tersebut. `Hint` menampilkan benua, huruf pertama, dan jumlah karakter nama negara, serta menambah penghitung `hintsUsed`.
- **F7 — Give Up & Review:** Menekan `Give Up` mengakhiri ronde (`gave_up`), menandai kartu yang belum terjawab sebagai `missed`, dan menampilkan nama negara dengan warna koral.
- **F8 — Retry Missed:** Dari modal hasil, pemain bisa mengulang ronde khusus berisi subset negara yang terlewat.
- **F9 — Penyimpanan Lokal:** Skor terbaik, waktu terbaik, riwayat 10 ronde terakhir, tema, dan preferensi suara disimpan di `localStorage` secara aman (graceful fallback bila storage diblokir).
- **F10 — Switch Tipe Permainan:** Header menyediakan toggle `Tebak Bendera` | `Tebak Peta`. Pengaturan kawasan, mode (`Classic`/`Practice`), dan urutan (`Shuffled`/`A–Z`) dipakai bersama; mengganti salah satunya memulai ulang ronde aktif. Pilihan tipe permainan terakhir disimpan di preferensi lokal.
- **F11 — Rendering Peta & Marker Microstate:** Peta dunia SVG tanpa label negara menampilkan seluruh 197 negara dalam proyeksi Natural Earth, mendukung zoom (wheel, pinch, tombol `+`/`−`/`reset`) dan geser (*drag pan*), serta menambahkan marker lingkaran bagi negara kecil agar tetap mudah diklik.
- **F12 — Aturan Tebak Peta:** Pemain mendapat **3 percobaan** per negara. Klik benar menandai negara selesai dan lanjut ke target berikutnya. Klik salah menampilkan nama negara yang diklik sebagai umpan balik belajar dan mengurangi sisa percobaan; saat percobaan habis, target ditandai `missed`, di-zoom singkat, lalu lanjut. Tombol `Skip` (`S`) memutar target ke akhir antrean tanpa penalti.
- **F13 — Cross-Hint di Tebak Peta:** Tombol `Hint` (`H`) bertingkat: level 1 menampilkan **bendera negara target**, level 2 menambahkan label kawasan dan **zoom peta ke kawasan target**.
- **F14 — Cross-Hint di Tebak Bendera:** Tombol `Hint` per bendera bertingkat: level 1 menampilkan **mini locator map** yang menyorot lokasi negara di peta (dengan ring berdenyut) dan nama kawasan; level 2 menambahkan huruf awal serta panjang nama negara.
- **F15 — Post-Game Learn Mode:** Setelah ronde *Tebak Peta* selesai, pemain bisa mengklik negara mana saja di peta untuk membuka kartu info (bendera, nama, kawasan).

---

## 5. Skema Data

### `Country`
```js
{
  code: "id",            // ISO 3166-1 alpha-2 lowercase (+ "xk" untuk Kosovo)
  name: "Indonesia",     // Nama kanonis yang ditampilkan
  region: "Asia",        // Salah satu dari 6 kawasan
  aliases: ["ri"]        // Variasi Inggris & Indonesia, dijamin bebas collision
}
```

### `GameState`
```js
{
  status: "idle",        // "idle" | "playing" | "paused" | "finished"
  endReason: null,       // null | "completed" | "timeout" | "gave_up"
  region: "All",
  mode: "classic",       // "classic" | "practice"
  order: "shuffled",     // "shuffled" | "alpha"
  isCustomSubset: false,
  activeCodes: [],
  solvedCodes: [],
  solvedOrder: [],
  focusedCode: null,
  elapsedSeconds: 0,
  remainingSeconds: 1080,
  totalDurationSeconds: 1080,
  streak: 0,
  bestStreak: 0,
  hintsUsed: 0
}
```

### `SavedStats` (`flagpulse_stats_v1`)
```js
{
  personalBests: {
    "All:classic": { gameType: "flags", bestScore: 120, total: 197, bestTimeSeconds: 740, updatedAt: "..." },
    "map:All:classic": { gameType: "map", bestScore: 95, total: 197, bestTimeSeconds: 820, updatedAt: "..." }
  },
  history: [
    { gameType: "flags", region: "All", mode: "classic", score: 120, total: 197, pct: 61, elapsedSeconds: 740, endReason: "gave_up", playedAt: "..." }
  ]
}
```

### `WORLD_MAP` (`data/world-map.js`)
```js
{
  width: 1000,
  height: 478,
  countries: {
    "id": { d: "M...", cx: 812.3, cy: 256.4, bbox: [760.1, 240.2, 890.5, 280.1], small: false }
  },
  otherLand: ["M..."]
}
```

---

## 6. Kriteria Penerimaan (Definition of Done)

1. `COUNTRIES.length === 197` dengan jumlah per kawasan tepat (54/49/45/23/12/14).
2. `detectCollisions(COUNTRIES)` mengembalikan array kosong `[]`.
3. Seluruh 197 kode negara tersedia di `data/world-map.js` dengan `d` non-kosong dan `cx/cy/bbox` valid.
4. Seluruh unit test di `tests/` (`game.test.js`, `map-game.test.js`, `world-map.test.js`) lulus 100% melalui `node --test tests/`.
5. Seluruh file JS lolos `node --check`.
6. Alur utama *Tebak Bendera* (termasuk Cross-Hint mini map → huruf/panjang) dan *Tebak Peta* (klik benar/salah, Hint bendera → zoom kawasan, Skip, pan/zoom, Give Up → Retry Missed, Learn Mode, Dark Mode) berjalan tanpa error console.
7. Bendera tetap terbaca meski putih atau saat CDN gagal (border halus + fallback emoji/ISO).
