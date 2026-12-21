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
    "All:classic": { bestScore: 120, total: 197, bestTimeSeconds: 740, updatedAt: "..." }
  },
  history: [
    { region: "All", mode: "classic", score: 120, total: 197, pct: 61, elapsedSeconds: 740, endReason: "gave_up", playedAt: "..." }
  ]
}
```

---

## 6. Kriteria Penerimaan (Definition of Done)

1. `COUNTRIES.length === 197` dengan jumlah per kawasan tepat (54/49/45/23/12/14).
2. `detectCollisions(COUNTRIES)` mengembalikan array kosong `[]`.
3. Seluruh unit test di `tests/game.test.js` lulus 100% melalui `node --test`.
4. Seluruh file JS lolos `node --check`.
5. Alur utama di browser (`Start` → ketik jawaban Inggris & Indonesia → `Dark Mode` → `Pause` → `Give Up` → `Retry Missed`) berjalan tanpa error console.
6. Bendera tetap terbaca meski putih atau saat CDN gagal (border halus + fallback emoji/ISO).
