# Analisis Referensi: Sporcle — Flags of the World

**Referensi utama:** `https://www.sporcle.com/games/g/worldflags`  
**Tujuan dokumen:** Membedah mekanik inti, kekurangan UX, edge case tersembunyi, dan peluang diferensiasi sebelum menulis satu baris kode pun.

---

## 1. Core Loop & Mekanik Inti

Sporcle *Flags of the World* sukses karena loop permainannya sangat cepat dan bebas hambatan:

1. **Tampilan grid visual:** Seluruh **197 bendera** ditampilkan sekaligus dalam satu grid.
2. **Single input auto-accept:** Pemain mengetik nama negara di satu kolom input. Begitu string cocok dengan salah satu negara yang belum terjawab, jawaban **otomatis diterima tanpa perlu menekan `Enter`**, kolom input langsung dikosongkan, dan kartu bendera terkait langsung berubah menjadi terjawab.
3. **Timer hitung mundur:** Waktu default adalah **18:00** (18 menit) untuk seluruh 197 negara. Timer langsung berjalan ketika pemain mulai bermain.
4. **Kontrol keluar & skor:** Pemain bisa menekan **Give Up** kapan saja untuk membuka semua jawaban yang terlewat. Skor ditampilkan dalam format `benar / total` serta persentase.

---

## 2. Friction & Pain Points di Website Referensi

| Pain Point di Referensi | Dampak ke Pemain | Solusi di FlagPulse |
|---|---|---|
| Iklan & elemen halaman yang ramai | Mengurangi fokus visual saat memindai 197 bendera | Antarmuka minimalis, bebas iklan, fokus penuh ke grid |
| Tidak ada filter `Remaining` instan | Sulit mencari 5–10 bendera terakhir yang belum terjawab | Tab filter `All`, `Remaining`, `Solved`, dan `Missed` (setelah selesai) |
| Tidak ada mode `Dark Mode` | Mata cepat lelah saat sesi 18 menit di malam hari | Toggle `Light / Dark` yang tersimpan otomatis |
| Tidak ada `Retry Missed Only` | Setelah selesai harus mengulang dari nol semua 197 negara | Tombol **Retry Missed (N)** di layar hasil |
| Rekor pribadi wajib login | Pemain baru kehilangan motivasi & progres cepat | Simpan `Personal Best` & riwayat di `localStorage` tanpa login |
| Quiz benua terpisah di halaman lain | Harus pindah URL untuk latihan per kawasan | Pemilih kawasan (`World`, `Africa`, `Asia`, `Europe`, `N. America`, `S. America`, `Oceania`) langsung di halaman yang sama |
| Hanya menerima nama Inggris | Pemain Indonesia kesulitan dengan beberapa nama umum | Mendukung alias Bahasa Inggris **dan** nama umum Bahasa Indonesia |

---

## 3. Hidden Edge Cases

Hal-hal yang sering terlewat kalau langsung coding tanpa bedah referensi:

1. **Jumlah 197 negara:** 193 negara anggota PBB ditambah **Vatican City**, **Palestine**, **Kosovo**, dan **Taiwan**.
2. **Normalisasi input & alias:**
   - Tanda diakritik (`Côte d'Ivoire` vs `cote divoire`), titik singkatan (`U.S.A.` vs `usa`, `St. Lucia` vs `st lucia`), tanda hubung (`Timor-Leste` vs `timor leste`), simbol `&` vs `and`.
   - Singkatan umum: `USA`, `UK`, `UAE`, `DRC`, `CAR`, `PNG`, `NZ`.
3. **Alias ambigu (bahaya collision!):**
   - Jangan pernah menambahkan alias pendek yang tumpang tindih dengan negara lain:
     - `dominica` **bukan** alias untuk `Dominican Republic` (`do`).
     - `guinea` **bukan** alias untuk `Equatorial Guinea`, `Guinea-Bissau`, atau `Papua New Guinea`.
     - `sudan` **bukan** alias untuk `South Sudan`.
     - `niger` **bukan** alias untuk `Nigeria`.
     - `korea` polos **tidak** dipasang ke Korea Selatan maupun Korea Utara.
4. **Bendera berwarna putih:** bendera seperti Jepang, Polandia, atau Siprus mudah "hilang" di atas kartu putih jika tidak diberi border halus.
5. **Pause anti-curang:** jika pemain bisa men-pause sambil tetap melihat bendera, timer kehilangan maknanya. Grid harus di-blur selama status `paused`.

---

## 4. Diferensiasi ("Our Twist")

- **Zero-clutter modern UI** dengan sticky HUD yang tetap menempel saat menggulir 197 bendera.
- **Dukungan kawasan + mode ganda** (`Classic Timed` & `Practice`).
- **Urutan fleksibel** (`Shuffled` / `A–Z`).
- **Focus & Hint system:** klik bendera untuk fokus, navigasi `Prev` / `Next` antar yang belum terjawab, lalu minta petunjuk (benua, huruf awal, panjang nama).
- **Review Missed & Retry Missed** dalam satu klik.
- **Efek suara Web Audio ringan** (bisa di-mute, tanpa aset MP3 eksternal).
- **Statistik & Personal Best lokal** via `localStorage`.
- **Fallback offline bendera:** jika CDN SVG gagal dimuat, kartu otomatis menampilkan emoji bendera + kode ISO.

---

## 5. Referensi 2: Farflung — Learn Countries

**Referensi tambahan:** `https://farflung.game/learn-countries`  
**Tujuan:** Menambahkan seksi kuis peta (*Tebak Peta*) sekaligus menciptakan *gebrakan* berupa **Cross-Hint** dua arah antara bendera dan peta.

### Core Loop & Mekanik Inti
1. **Prompt nama negara:** Pemain diberi nama satu negara target.
2. **Klik di peta dunia tanpa label:** Pemain menggeser (*pan*) dan memperbesar (*zoom*) peta dunia, lalu mengklik wilayah negara yang sesuai.
3. **Microstates sulit diklik:** Negara kecil (seperti Vatikan, Monako, San Marino, Nauru, Tuvalu, Maladewa) hampir tidak terlihat di zoom dunia.

### Friction & Pain Points di Referensi
| Pain Point | Dampak | Solusi di FlagPulse |
|---|---|---|
| Negara kecil sangat sulit diklik | Salah klik tetangga dan frustrasi | **Marker lingkaran** otomatis untuk negara kecil yang ukurannya menyesuaikan zoom |
| Klik salah tidak mengajari pemain | Pemain hanya tahu "salah", tidak tahu negara apa yang tadi diklik | Toast umpan balik **menyebutkan nama negara yang salah diklik** |
| Tidak terhubung dengan kuis bendera | Belajar bendera dan letak geografis terpisah | **Cross-Hint 2 arah**: hint bendera = mini peta lokasi; hint peta = bendera negara |
| Setelah selesai tidak bisa eksplorasi | Kesempatan belajar pasca-ronde terbuang | **Post-game Learn Mode**: klik negara mana saja setelah selesai untuk melihat bendera, nama, dan kawasan |

### Diferensiasi ("Our Twist" v2)
- **3 percobaan per negara** sebelum jawaban dibuka (`revealed`) dan di-zoom otomatis untuk dipelajari.
- **Skip (`S`)** tanpa penalti: memutar negara ke akhir antrean.
- **Cross-Hint bertingkat:**
  - Di *Tebak Bendera*: Hint 1 menampilkan **mini locator map** + kawasan; Hint 2 menambahkan huruf awal & panjang nama.
  - Di *Tebak Peta*: Hint 1 menampilkan **bendera** negara target; Hint 2 menampilkan kawasan + **zoom peta** ke kawasan tersebut.
- **Peta bebas label & anti-cheat:** tidak ada `<title>`/nama negara di SVG selama ronde berlangsung.

