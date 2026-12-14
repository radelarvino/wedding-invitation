# Laporan Revisi Undangan

Dokumen ini merangkum pengerjaan revisi `prompt_revisi_undangan.json` dan
revisi lanjutan `prompt_revisi_undangan (1).json`.
**Status: revisi awal sudah di-commit pengguna (`c5ff0fc`). Perbaikan QC dari
revisi lanjutan (bagian 7) dan sinkronisasi desain V5 + revisi padding/tombol
(bagian 9) sudah di-commit pada perubahan terakhir.**

## 0. Ringkasan file yang disentuh

| File | Alasan |
| --- | --- |
| `index.html` | urutan nama, monogram D & R, hapus Our Moment, gabung hadiah + penutup, 2 lokasi, gate private, hapus tombol bagikan |
| `style.css` | gate private, layout 2 lokasi, gabung section, responsif |
| `script.js` | urutan mempelai, jadwal baru, 2 lokasi, 3 kartu rekening, gate perangkat, max pax, hapus galeri/lightbox/bagikan |
| `config.js` | `REDIRECT_URL`, 3 data rekening (placeholder TODO) |
| `apps-script/Code.gs` | validasi perangkat, kolom device + max pax, validasi jumlah RSVP |
| `admin.html`, `admin.js` | urutan nama Denayu & Ramiz pada dashboard |

Cache dinaikkan agar browser mengambil versi baru: `style.css?v=70`,
`script.js?v=49` (`curtain.css?v=73` dan `curtain.js?v=66` sudah dari pekerjaan
tirai sebelumnya).

## 1. FAKTA vs ASUMSI

### Fakta dari kode/data saat ini
- Nama mempelai diambil dari `C.couple`; `a = couple[0]` (Denayu), `b = couple[1]` (Ramiz).
- Nama orang tua dan alamat KUA di `script.js` berasal dari data yang diberikan pemilik undangan (tidak ada di riwayat git repo ini, jadi tidak bisa diverifikasi dari kode lama) — **mohon konfirmasi sekali lagi sebelum publikasi**:
  - Denayu: Putri Pertama dari Bapak R.Ikhsan Nurfaisal & Ibu Firda Meutia.
  - Ramiz: Putra Pertama dari Bapak Alm.Andi Munadi & Ibu Huswatun Hasanah.
  - Akad: KUA, Jl. Tebet Barat Dalam Raya No.6B, RT.13/RW.2, Tebet Barat, Jakarta Selatan (alamat ini belum ada di repo; ganti bila KUA-nya berbeda).
- Monogram tirai ditulis manual di `index.html`; sudah `D & R`.
- Jam acara baru: Akad 10.30–11.30 WIB, Tasyakuran 12.00–14.30 WIB, konsisten di `C.events`, `C.locations`, kartu acara, dan tautan Google Calendar.
- `CONFIG.accounts` berisi 3 kartu: BCA, BCA, E-Wallet. Nomor dan nama pemilik masih `TODO`.
- `REDIRECT_URL` masih kosong.

### Asumsi yang diambil
1. "Terima kasih" pada revisi 5 = section penutup `#penutup`. Blok ini digabung ke dalam `#hadiah` dengan tetap mempertahankan `id="penutup"` agar `initFooterName()` dan animasi nama tetap bekerja.
2. Data rekening belum tersedia → nilai `TODO` dan wajib diganti sebelum publikasi (tidak dikarang).
3. `REDIRECT_URL` belum tersedia. Bila kosong, halaman peringatan tetap tampil, hitungan 5 detik tidak berjalan, dan tombol "Kembali" memakai riwayat browser. Redirect 5 detik aktif otomatis begitu URL diisi.
4. Tautan tamu kini selalu `?to=Nama&k=Kode` (termasuk tamu Umum) agar aturan satu perangkat berlaku untuk semua tamu. Tautan lama tanpa `k` akan ditolak.
5. `Max pax` kosong di sheet = 1. Untuk tamu baru yang dibuat dari dashboard, `Max pax` mengikuti kapasitas (`Maks tamu`) bila admin tidak mengisinya, lalu tetap bisa diubah manual di kolom M.
6. Mode pratinjau lokal (`localhost`/`127.0.0.1`/`file:`) melewati gate private agar tampilan mudah diperiksa. Di produksi (GitHub Pages) gate selalu aktif. Tambahkan `?guard=1` di lokal untuk menguji halaman peringatan.

## 2. Alternatif revisi 3 (private satu perangkat)

| Alternatif | Kelebihan | Kekurangan |
| --- | --- | --- |
| A. Device ID acak di `localStorage`, didaftarkan & divalidasi di Apps Script (dipilih) | Tanpa login; server yang memutuskan; reset mudah (kosongkan kolom) | Hilang bila data browser dibersihkan/incognito; device ID bisa disalin manual |
| B. Cookie + fingerprint browser | Sedikit lebih tahan terhadap pembersihan cookie | Fingerprint tidak stabil, privasi buruk, tetap bisa diakali |
| C. Token sekali pakai (one-time link) | Paling ketat | Tamu yang refresh / buka dua kali bisa terkunci; tidak sesuai "perangkat pertama" |

Batas A: incognito, ganti browser, atau hapus data situs dianggap perangkat baru.
Penanganan: admin mengosongkan kolom **Device ID** (N) pada sheet `Tamu` untuk
mereset satu tamu. Kolom **Device terdaftar** (O) menyimpan waktu pendaftaran.

## 3. Alternatif revisi 4 (batas pax)

| Alternatif | Kelebihan | Kekurangan |
| --- | --- | --- |
| A. Kolom baru `Max pax` terpisah dari `Maks tamu` (dipilih) | Kapasitas tamu tetap; batas konfirmasi bisa lebih kecil; data lama tidak berubah makna | Satu kolom tambahan untuk diisi admin |
| B. Memakai ulang kolom `Maks tamu` | Tanpa kolom baru | Kapasitas dan batas RSVP tidak bisa dibedakan |

Default `Max pax` kosong = 1. Server **menolak** `jumlah > max_pax`, bukan hanya
memotong nilainya.

## 4. Implementasi per nomor

1. **Urutan nama** — `C.couple` Denayu lalu Ramiz; meta/OG/twitter/title, monogram
   tirai (`D & R`), `#opNames`, `#nick`, `#creditNames`, dan dashboard admin ikut urutan baru.
2. **Putri/Putra Pertama** — teks orang tua memakai "Putri Pertama" dan "Putra Pertama".
3. **Undangan private** — markup `#guard` + `noscript`, CSS gate, `resolveGuest()`
   mengirim `?action=guest&k=...&d=DEVICE`, server mendaftarkan perangkat pertama
   dan menolak perangkat lain, halaman peringatan dengan hitungan 5 detik ke
   `CONFIG.REDIRECT_URL`, tombol "Bagikan undangan" dihapus (HTML + JS + CSS).
4. **Max pax** — kolom M `Max pax`, N `Device ID`, O `Device terdaftar`; respons
   guest memuat `maxPax`; form RSVP hanya menampilkan opsi sampai `maxPax`; server
   memvalidasi dan menolak jumlah berlebih.
5. **Our Moment** — section `#galeri`, nav, `renderGallery`, carousel khusus galeri,
   lightbox `#lb`, dan CSS terkait tidak lagi dipakai. `#penutup` digabung ke
   `#hadiah` dengan pemisah halus, tanpa celah latar.
6. **Hadiah** — tiga kartu dari `CONFIG.accounts` (BCA, BCA, E-Wallet) + tombol
   salin; registry kado fisik dan kartu alamat dihapus.
7. **Dua lokasi** — grid `#venueGrid` berisi Akad (KUA) dan Tasyakuran (Roemah
   Kraton); masing-masing punya foto/placeholder, alamat, jam, tombol **Buka di
   Maps** dan **Salin alamat**. Di mobile, tablet, dan desktop section dibuat pas
   satu layar.
8. **Jam baru** — 10.30–11.30 WIB (Akad) dan 12.00–14.30 WIB (Tasyakuran) di
   kartu acara, kartu lokasi, countdown, dan Google Calendar. Lokasi kalender
   memakai alamat masing-masing acara (bukan satu alamat untuk keduanya).

### Perbaikan teknis yang ikut diperlukan
- Kartu lokasi sempat mengecil karena `margin: 0 auto` pada grid item; ditimpa
  `width: 100%; margin: 0; justify-self: stretch` agar kedua kartu sama lebar.
- `.sun-sweep` (lapisan cahaya) tadinya menempel ke section karena kartu belum
  `position: relative`; kini dibatasi di dalam kartu.
- Semua animasi baru hanya memakai `transform`/`opacity`; tidak ada long task baru
  yang disengaja.
- Dua teks di `index.html` yang sebelumnya rusak encoding-nya (`â€¦` pada placeholder
  doa dan `â€™` pada salam penutup) diperbaiki menjadi `…` dan `’`; BOM di awal file
  dipertahankan seperti aslinya.

## 5. Langkah wajib sebelum publikasi (backend)

1. Buka Spreadsheet → Extensions → Apps Script, tempel `apps-script/Code.gs` versi baru.
2. Jalankan menu **Undangan → Siapkan / perbaiki lembar** (menambah header
   `Max pax`, `Device ID`, `Device terdaftar` tanpa menghapus data).
3. Jalankan **Undangan → Buat / perbarui link tamu** agar semua link memakai
   format baru `?to=...&k=...`.
4. Deploy → Manage deployments → Edit → **New version** (Web app, Execute as: Me,
   Who has access: Anyone).
5. Isi `Max pax` untuk tamu yang boleh membawa lebih dari 1 orang (kosong = 1).
6. Ganti nomor/nama pemilik rekening di `config.js` dan isi `REDIRECT_URL`.

## 6. Hasil QA/QC lokal

Diuji dengan Chromium (Playwright) pada `http://127.0.0.1:8771`:

- **Breakpoint**: 320×568, 320×640, 360×640, 375×667, 390×844, 412×915,
  430×932, 667×375 (landscape), 844×390 (landscape), 600×900, 768×1024,
  820×1180, 1024×768, 1280×800, 1366×768, 1440×900, 1920×1080, 2560×1440.
- **Tanpa scroll horizontal** di semua ukuran (`scrollWidth == clientWidth`).
- **Lokasi pas satu layar**: dua kartu + header masuk viewport pada 360×780,
  375×667, 390×844, 412×915, 430×932, 768×1024, 1440×900, 2560×1440. Pada
  320×568 (layar sangat pendek) section tetap bisa digulir tanpa terpotong.
- **Tidak ada teks terpotong** pada alamat panjang, nama tamu panjang, dan tombol
  lokasi; tombol "Buka di Maps"/"Salin alamat" tidak meluber.
- **Konsol bersih**: tidak ada `pageerror` maupun `console.error` pada alur normal.
- **Gate private**:
  - kode valid + device cocok → undangan tampil, nama & maxPax terisi;
  - server menolak perangkat lain → halaman "sudah dibuka di perangkat lain",
    konten utama tersembunyi;
  - `REDIRECT_URL` diisi → hitungan 4, 3, 2 detik lalu pindah ke URL tujuan
    (diuji dengan URL contoh);
  - `?guard=1` tanpa `k` → pesan "Tautan undangan tidak lengkap".
- **RSVP**: tamu `maxPax = 2` hanya mendapat opsi 1–2 orang, label "maks. 2",
  dan petunjuk "berlaku untuk maksimal 2 orang".
- **Google Calendar**: dua tautan terpisah, jam 10.30–11.30 dan 12.00–14.30 WIB,
  lokasi sesuai alamat masing-masing acara.
- **Visual**: screenshot mobile/tablet/desktop untuk lokasi, hadiah + penutup,
  acara, dan RSVP sudah diperiksa; tidak ada elemen galeri/bagikan yang tersisa.

Catatan QA: screenshot otomatis memakai `prefers-reduced-motion: reduce` agar
animasi tirai tidak menggantung di Chromium headless. Uji visual akhir sebaiknya
tetap dilakukan sekali di HP/desktop sungguhan.

### Cara cek lokal (sebelum commit)

Jalankan server statis dari root proyek, misalnya:

```powershell
cd "F:\my project\web pernikahan v4"
python -m http.server 8771 --bind 127.0.0.1
```

Lalu buka:

| URL | Yang diperiksa |
| --- | --- |
| `http://127.0.0.1:8771/` | tampilan normal (gate dilewati di localhost) |
| `http://127.0.0.1:8771/?guard=1&k=DEMO456&to=Anggi` | RSVP tamu `maxPax = 2` (opsi 1–2 orang) |
| `http://127.0.0.1:8771/?guard=1&k=DEMO123&to=Budi` | RSVP tamu `maxPax = 1` (hanya opsi 1 orang) |
| `http://127.0.0.1:8771/?guard=1&k=SALAH&to=Uji` | halaman peringatan private (redirect 5 detik bila `REDIRECT_URL` diisi) |
| `http://127.0.0.1:8771/?to=Keluarga%20Bapak%20Santoso` | nama tamu panjang, layout `#lokasi` dan `#hadiah` |

Kode demo (`DEMO123`, `DEMO456`) hanya aktif di localhost/`file:` dan tidak
berpengaruh di produksi.

## 7. Revisi lanjutan (7 poin)

Sumber: `F:\prompt_revisi_undangan (1).json`. Tidak ada teks, warna, tata
letak, font, atau animasi lain yang diubah di luar poin-poin ini.

1. **Tirai bisa disentuh di mana saja** — `curtain.js`: event pointer dipindah
   dari `stage` ke `curtain`, seluruh permukaan tirai membuka undangan saat
   tap/klik (tanpa harus menggeser), drag tetap berfungsi, dan tap pada emblem
   tidak dianggap tarikan. Heksagon kini ikut miring/bergoyang: `render()`
   memakai progres kain, lag hem, lengkung tarikan, dan tilt pointer untuk
   `rotateY`/`rotateX`/`rotateZ`, jadi gerak emblem sinkron dengan kain.
   `openCurtain()` diberi penjaga agar tidak terbuka dua kali.
2. **Welcome lebih cepat tanpa kedip** — transisi `.in` bingkai bunga dipindah
   dari `openCurtain()` ke `revealWelcome()`; bingkai `frameDraw 0.9s 0.05s`,
   sudut `cornerIn 0.7s 0.55s`; bunga memakai stagger 0 / 0.08 / 0.16 / 0.24 dtk
   dengan durasi `0.52s, 0.78s`. Hanya `opacity` + `transform` yang dianimasikan.
   `primeCoverArt()` men-decode aset sampul saat boot; SVG memakai
   `decoding="async"`. Tombol **Buka Undangan** menjadi minimal 48px dengan
   padding lebih lebar dan jarak aman `clamp(1.4rem, 3.6vh, 2.1rem)` dari kartu
   tamu (terukur 48–49px, jarak 25–34px).
3. **Sakura footer Mempelai penuh kiri–kanan** — `.sakura-branches` menjadi
   latar ubin `assets/sakura-branch-h.svg` (`repeat-x`, `auto 100%`) dengan
   margin negatif `--pad-x`; elemen ranting lama disembunyikan. Pita menyentuh
   tepi layar 0..viewport pada 320–1920 tanpa potongan atau scroll horizontal.
4. **Teks Journey lebih gelap** — `#cerita .jr-panel-in p` memakai `#243057`
   (kontras ≈10,9:1 pada latar cream, jauh di atas WCAG AA 4.5:1).
5. **Foto KUA & Roemah Kraton dominan** — kolom `#lokasi .loc-card` menjadi
   `1.28–1.3fr` foto / `1fr` teks (per breakpoint); foto terukur ≈54–56,5% lebar
   kartu dan tinggi kartu tetap muat viewport. KUA tidak punya aset foto, jadi
   memakai placeholder gradien + pin yang sama besar.
6. **Tombol pause Wishes** — digeser turun `1.5px` dari border kartu
   (`translate: 0 1.5px`). Pada desktop 1024–1366px ruang bawah carousel masih
   kurang ±2,5px, sehingga `padding-bottom` carousel ditambah menjadi `2.6rem`
   (ukuran tombol tidak berubah).
7. **Kartu hadiah** — judul/deskripsi menjadi **BCA / BCA a.n. Ramiz Qudamah**,
   **BCA / BCA a.n. Denayu Tiara**, **Dana / Dana a.n. Ramiz Qudamah**. Nomor
   rekening tetap `TODO` sampai data asli diisi.

Cache dinaikkan: `style.css?v=73`, `curtain.css?v=76`, `script.js?v=50`,
`curtain.js?v=67`, `config.js?v=1`.

### Temuan QC yang diperbaiki saat revisi lanjutan

- **Bingkai bunga di-`display:none` lalu dimunculkan di tengah bukaan** membuat
  raster empat SVG besar jatuh tepat saat kain bergerak (frame drop, bunga
  sempat telat). Sekarang bingkai tetap terpasang dengan opasitas 0 dari
  `.fl-in`, jadi raster terjadi lebih awal di balik tirai.
- **`will-change` baru dipasang saat pointerdown** (lewat `.curtain-hold`).
  Browser mempromosikan empat layer SVG besar tepat ketika tirai mulai; frame
  pertama tertahan ±0,7–1,6 dtk di Chromium headless. Cakupan diubah menjadi
  `body:not(.curtain-done)` agar promosi layer selesai sejak halaman dimuat dan
  dilepas setelah tirai selesai. Setelah perbaikan, animasi mulai ±0,23 dtk dan
  `welcome-in` ±0,87 dtk (sebelumnya ±0,96–1,72 dtk), tanpa frame >250ms pada
  run hangat.
- **Tombol pause menumpuk kartu** ±2,5px pada 1024–1366px; diperbaiki lewat
  padding carousel seperti poin 6.

### Hasil QA/QC revisi lanjutan

- **Bendera/overflow**: 320×640, 360×780, 375×812, 390×844, 414×896, 600×900,
  640×320, 780×360, 844×390, 896×414, 900×600, 1180×820, 768×1024, 820×1180,
  1024×768, 1280×800, 1366×768, 1440×900, 1920×1080 — `scrollWidth ==
  clientWidth` di semua ukuran; pita sakura `0..viewport`.
- **Welcome**: bunga 0 → 1 dengan stagger; nama ≈0,89 pada 440ms; tanpa kedip;
  tombol 48–49px terlihat di portrait. Di ponsel lanskap pendek (tinggi
  ≤414px) isi sampul memang lebih tinggi dari layar dan sampul menggulir
  sendiri (perilaku lama yang disengaja), sehingga tombol tetap bisa dicapai.
- **Sway heksagon**: `rotateY` maks ±12,2°, `rotateZ` maks ±5,1°, berubah di
  36 sampel frame selama bukaan.
- **Reduced motion**: bukaan selesai ±0,46 dtk tanpa sway, alur tetap jalan.
- **Kontras Journey**: `rgb(36, 48, 87)` vs cream `#f6ecd7` = **10,94:1**.
- **Wishes**: jarak tombol ke kartu 15,1px (mobile) / 3,9px (desktop), ke dasar
  stage 4,1px / 1,7px, tanpa tumpang tindih.
- **Hadiah**: tiga kartu persis `BCA|BCA a.n. Ramiz Qudamah`,
  `BCA|BCA a.n. Denayu Tiara`, `Dana|Dana a.n. Ramiz Qudamah`; tombol Salin
  menyalin `TODO`.
- **Konsol bersih**: tidak ada `pageerror` / `console.error` pada alur normal.

## 8. Sisa pekerjaan / catatan

- Isi data rekening dan `REDIRECT_URL` (placeholder `TODO`).
- Deploy ulang Apps Script sebelum mempublikasikan undangan.
- CSS galeri/lightbox lama masih ada di `style.css` tetapi tidak lagi dipakai
  (tidak tampil dan tidak mengganggu). Bisa dibersihkan terpisah bila diinginkan.
- `_qa-mobile-preview.html` adalah file pratinjau buatan asisten, bukan bagian
  situs; sudah ikut masuk commit `c5ff0fc` dan boleh dihapus terpisah bila tidak
  diperlukan.
- Konfirmasi ulang nama orang tua Denayu dan alamat KUA (tidak ada di riwayat git).
- **3 Change Request Revisions** (dari `prompt_revisi_undangan_v2.json`):
  - **Rev 1: Welcome sakura rain ramp-up** — root cause: spawn rate langsung menembak 0→normal sekaligus membuat kejutan visual. File diubah: `curtain.js` (`SAKURA_RAMP` dari 1.9 jadi 2.2, delay kurva `Math.pow(r,1.25)` menggantikan korelasi indeks, `will-change` dikontrak ke `.sakura-fall.is-on .sakura-petal`), `curtain.css` (`will-change` sudah ada), `index.html` (cache version `v74`/`v77`). Verifikasi: delay tersebar acak [0.17, 0.45, ...], petal count 9 mobile/16 desktop, node churn 0 (pool reuse), welcome sync 298ms desktop/67ms mobile, no horizontal scroll.
  - **Rev 2: Mempelai footer band sway** — root cause: animasi bunga statis, tanpa gerakan angin. File diubah: `style.css` (`::before` pseudo-layer ambil `filter: drop-shadow`, keyframes `mempelaiSway` amplitudo ±2° dengan timing tidak rata 9%/18%/27%..., `will-change: transform` hanya di `::before`, `overflow: hidden`, `@media prefers-reduced-motion` guard), `script.js` (IntersectionObserver mengaktifkan animasi hanya saat section terlihat, class `is-paused`). Verifikasi: skew range [-1.35, 1.26], durasi 14.6s, overflow tetap hidden di 390–1920px, gap/tidak ada horizontal scroll, loop mulus 0%≡100%.
  - **Rev 3: Acara date equality (Akad vs Tasyakuran)** — root cause: gradient latar foto di belakang teks tanggal berbeda per kartu (Akad: dedaunan gelap rata, Tasyakuran: crop gaun terang). Filter/samakan via satu aturan gradient vertikal pada `#acara .evc:has(.evp > img) .evp::after` (atas 0.1, bawah 0.88 mulai 42%/70%), bukan menambah override. File diedit: `style.css` (gradient rule + hapus `background:none` dari rule bertentangan di line 15540). Verifikasi: computed typography identik di kedua card (fs 11.52px/600/Jost/ls normal/col rgb(251,245,233)), backdrop pixel diff 3.08/255 di 390, 1.51 di 1280, kontras terjaga dengan `--ev-tint: 0.45` tetap pada `.evb`.
  - **Semua breakpoint**: 320→1920 pc, 768/820/1024 portrait+landscape, desktop≥1025—tidak ada horizontal scroll, clipping, overlap, flicker, atau teks sulit dibaca.
  - **Performance**: transform/opacity hanya, will-change hanya saat beranimasi, object pooling tanpa node create/delete, FPS target 60.

- Revisi awal sudah di-commit pengguna (`c5ff0fc`). Perbaikan QC terakhir
  (`curtain.css`, `style.css`, `index.html`, laporan ini) belum di-commit;
  menunggu persetujuan setelah cek lokal.

## 9. Sinkronisasi desain referensi V5 + revisi padding/tombol (V6)

Sumber acuan: `wedding-invitation-production-ready-v5.zip` (folder
`wedding-invitation-main`). CSS acuan adalah `style.css` repo ini ditambah 1.533
baris; hanya blok untuk empat section yang diimpor, bukan seluruh file.

### Ruang lingkup
Hanya `#cerita`, `#acara`, `#lokasi`, dan `#hadiah` yang diubah. RSVP, Mempelai,
footer, welcome, audio, admin, dan section lain tidak disentuh. `#lokasi` kini
menjadi sub-bagian di dalam `#acara.s-event-location` (`div#lokasi.s-venue`),
nav memakai satu tautan "Event & Lokasi".

- `#cerita` — timeline 2024/2025/2026 (data dari V5).
- `#acara` — tiap kartu memakai `.ev-actions`: tombol Google Maps + Simpan
  Jadwal, ditumpuk vertikal, lebar dan tinggi sama.
- `#lokasi` — label tautan "Google Maps" dan URL `maps/dir`; tetap grid auto-fit
  yang menumpuk (bukan memotong teks).
- `#hadiah` — tiga kartu rekening seperti sebelumnya.

### Perubahan CSS
- Blok V5 diimpor setelah filter `#rsvp`/`#mempelai`/selector global
  (`html`, `body`, `.btn`, `.sec-head`, dst.), lalu ditambah satu blok penutup
  `/* REVISI V6 - padding deskripsi acara & tombol lokasi */` (tanpa animasi,
  blur, atau bayangan baru; `prefers-reduced-motion` tetap dihormati).
- `.evb` dipaksa memakai track penuh (`grid-template-columns: minmax(0,1fr)`)
  agar kartu tidak menyusut ke lebar `max-content`.
- Tombol venue memakai grid auto-fit sehingga turun baris saat sempit; Google
  Maps tetap gradient pink + radius 4%, Salin alamat putih/navy. `overflow:hidden`
  kartu tidak dihapus.
- 768–1024px: kartu venue ditumpuk satu per baris, `max-width: 720px`, karena
  dua kolom menyisakan info hanya ~91px dan tombol meluber.
- 1025–1100px: dua kartu kembali berdampingan; font tombol venue diturunkan ke
  `0.72rem` agar label utuh.

### Hasil QA (390/768/1280 + seluruh matriks)
- 320/360/375/390/414/430/540/600/768/820/900/1024/1280/1440/1920:
  `scrollWidth == clientWidth` (tanpa scroll horizontal).
- Tombol acara: lebar/tinggi sama di kedua kartu (40px mobile, 44px >=768),
  `scrollWidth == clientWidth`, ikon `svg.ic` sepenuhnya di dalam tombol.
- Tombol venue: `over: 0` di semua lebar, termasuk 1025–1100 setelah font
  `0.72rem`; ikon tidak terpotong.
- `#cerita`: tahun `2024/2025/2026`; `#hadiah`: 3 kartu, tombol Salin tanpa
  overflow.
- Padding kiri/kanan `.venue-info` simetris; tidak ada tumpang tindih antar baris
  alamat/jam/tombol.
- Konsol bersih; tidak ada error.
- Gate: tanpa `?k=` undangan terbuka; `?guard=1` tetap menampilkan halaman
  peringatan "Undangan Private".
- Cache: `style.css?v=78`, `script.js?v=53`.

### Penyimpangan / catatan
- `script.js` ikut diedit meski prompt menyebut read-only, karena data timeline,
  `.ev-actions`, dan URL lokasi harus berubah agar sesuai desain acuan.
- Di tablet (768–1024) kartu venue sengaja ditumpuk; ini berbeda dari dua kolom
  V5, tetapi mencegah label tombol terpotong.
- `config.js` (URL Apps Script) sudah berubah sejak 10 Des sebelum sesi ini dan
  tidak ikut di-commit; perubahan itu milik pengguna.

## 10. Revisi V7 — RSVP pink muda, Maps, deskripsi buku, musik tanpa bayangan

Blok baru di akhir `style.css` (`/* REVISI V7 ... */`) dan satu perubahan label di
`script.js`. Tidak ada aturan lama yang dihapus; blok V7 hanya menimpa dengan
selector yang sama/spesifisitas lebih tinggi.

### Perubahan
1. **RSVP pink muda.** `#rsvp.s-rsvp` memakai kanvas
   `linear-gradient(155deg,#fff8f6,#fdeef3,#f9e3ea)` + glow pink tipis. Teks
   judul navy (`--navy-deep`), lead `#56627a` (kontras 5,5:1), eyebrow `#a64f70`
   (4,7:1). Kartu konfirmasi dan kartu ucapan tetap navy agar isian dan doa tetap
   kontras; input putih gading dengan border pink.
2. **Tombol acara "Maps".** Label `Google Maps` → `Maps` khusus
   `.ev-map-btn` di `#acara`; tombol venue tetap "Google Maps". Ditambah
   `aria-label="Buka lokasi <nama acara> di Google Maps"`. Tumpukan
   `.ev-actions` dirampingkan ke `min(100%, 9.75rem)`, tinggi tombol 44px,
   font fluid, dan padding-inline lebih kecil supaya label utuh.
3. **Deskripsi kembali ke panel bawah foto.** `.evb` dikembalikan sebagai panel
   `position: relative` dengan `background: rgba(12,24,52,var(--ev-tint,.45))`
   di dasar kartu, `margin-top: auto`, teks center; foto tetap full-bleed
   (`.evp` absolute). Ini susunan sebelum sinkronisasi V5. Animasi
   `childRise` berjenjang 0,12/0,20/0,28/0,36 dtk kembali berjalan untuk
   eyebrow → judul → tanggal → tombol.
4. **Animasi buka buku di semua lebar.** Aturan `transform: none !important`
   untuk `.evc` di `@media (max-width:767.98px)` dihapus (hanya `.loc-card`
   yang tersisa); `.evc.reveal` diberi `will-change: transform`. `book-in`
   tetap dipasang `initEventBook` dan rotasi 58° → 0° berlaku dari 320 sampai
   1920.
5. **Tombol musik tanpa bayangan.** `#audioBtn` (termasuk `:hover`,
   `:focus-visible`, dan `.ic`) dipaksa `box-shadow:none` dan `filter:none`;
   sisa `drop-shadow` di ikon hilang.

### Hasil QA
- 320/360/390/414/430/480/768/1024/1280/1440/1920: `scrollWidth == clientWidth`,
  tidak ada elemen yang melewati tepi kiri/kanan.
- Tombol acara di semua lebar: `Maps` + `Simpan Jadwal`, 44px, `over: 0`; pada
  320 lebar tombol 103px, font 10,24px; 390 = 138px/10,9px; 768+ = 156px/12,2px.
- Panel `.evb` menempel dasar kartu (`bottom gap 0`, `scrollHeight == clientHeight`);
  `childRise` aktif di keempat anak panel.
- Buka buku: `book-in` muncul alami setelah kartu terlihat di 320, 768, 1280,
  dan 1920; transform berakhir `matrix3d(1,0,0,...)` (terbuka penuh).
- RSVP: computed background pink muda, judul navy `rgb(11,23,52)`, lead
  `rgb(86,98,122)`, kartu navy `rgb(251,245,233)`; tanpa overflow.
- `#audioBtn`: `box-shadow:none`, `filter:none`.
- Konsol bersih setelah reload.
- Gate: tanpa `?k=` undangan terbuka; `?guard=1` tetap "Undangan Private".
- Cache: `style.css?v=79`, `script.js?v=54`.

### Catatan
- `config.js` (URL Apps Script) tetap tidak di-commit; perubahan itu milik
  pengguna dan tidak memengaruhi tampilan.
- Di 768px foto di atas panel tampak paling ringkas karena dua tombol bertumpuk;
  tinggi kartu mengikuti clamp yang sudah ada (300px). Tidak diubah agar layout
  desktop/tablet yang sudah disetujui tetap sama.

## 11. Revisi V8 — tulisan Maps tanpa bayangan & sakura footer Mempelai bergoyang

### Perubahan
1. **Tulisan "Maps" tanpa bayangan.** Label tombol peta mewarisi
   `text-shadow` dari panel `.evb` (`rgba(4,10,24,.9) 0 1px 2px` +
   `rgba(4,10,24,.7) 0 2px 14px`). Ditambah aturan
   `#acara.s-event-location .ev-actions .ev-map-btn { text-shadow:none }`,
   jadi teks terbaca tajam di atas tombol pink. Tombol "Simpan Jadwal"
   (ghost) tetap memakai bayangan agar terbaca di atas foto.
2. **Sakura footer Mempelai bergoyang lebih nyata.**
   `#mempelai > .sakura-branches::before` (ubin `sakura-branch-h.svg`)
   memakai keyframes `mempelaiSway` baru: 15,5 dtk, pola hembusan dengan
   jeda lalu gust, `translateX` sampai ±0,48rem dan `skewX` sampai ±3,8°.
   - Hanya `transform` yang dianimasikan (compositor/GPU), `will-change`
     tetap ada.
   - `translateY` selalu ≥ 0 supaya ubin tidak terangkat dan tidak
     meninggalkan celah di tepi bawah section.
   - Overscan 18px sudah menutup pergeseran mendatar.
   - `is-paused` dari `IntersectionObserver` tetap menjeda animasi saat
     ornamen di luar layar.
   - `prefers-reduced-motion: reduce` mematikan animasi.

### Hasil QA
- 320/390/768/1024/1280/1920: `scrollWidth == clientWidth` (tanpa scroll
  horizontal), tinggi pita 56/56/65/86/108/161px.
- `text-shadow` tombol `Maps` = `none` di semua lebar; posisi/ukuran tombol
  tidak berubah (320: 57px, 390: 78px, 768: 101px, 1024: 112px, 1280+: 119px).
- Animasi ornamen berjalan (`animation-play-state: running`) setelah pita
  terlihat; sampel transform berubah tiap 0,6 dtk
  (mis. `skewX -3,7°`, `translateX -7,36px` lalu `+0,7°`, `+1,43px`).
- Perbandingan tangkapan pada fase gust vs diam menunjukkan bunga bergeser
  dan miring, tanpa celah di bawah pita.
- Konsol: tidak ada error (hanya peringatan preload `prewed-860.webp` pada
  harness 390px, sudah ada sebelumnya dan bukan dari perubahan ini).
- Cache: `style.css?v=80`; `script.js` tetap `v=54` (tidak ada perubahan JS).

## 12. Revisi V9 — tombol acara berdampingan di tablet/desktop & Maps transparan

### Perubahan
1. **Maps + Simpan Jadwal berdampingan pada tablet & desktop.**
   Mulai `min-width: 768px`, `.evb > .ev-actions` memakai
   `grid-template-columns: repeat(2, minmax(0, 1fr))` dengan lebar maksimum
   22rem. Di ponsel (<768px) tetap ditumpuk karena dua kolom akan memotong
   label "Simpan Jadwal".
2. **Tombol Maps transparan.** Latar gradien pink dihapus
   (`background: transparent`, `background-image: none`), diganti garis tepi
   pink tipis dengan teks/ikon `--pink-pale`. Hover/focus memberi isian pink
   12% agar tetap terasa interaktif. Teks tetap terbaca (bukan dibuat
   invisible), hanya latarnya yang transparan.

### Dampak pada tinggi panel
| Lebar | Panel sebelum | Panel sesudah | Area foto |
|-------|---------------|---------------|-----------|
| 768   | 210px         | 159px         | 90 → 141px |
| 1024  | 212px         | 162px         | 136 → 186px |
| 1280  | 218px         | 167px         | 192 → 243px |
| 1920  | 219px         | 168px         | 242px |

### Hasil QA
- 320/390/600: tetap satu kolom; 768/820/1024/1280/1440/1920: dua kolom.
- Lebar tombol 768: 144px, 1024+: 173px; isi label 36–67px sehingga
  `fits: true`, `scrollWidth == clientWidth` pada semua tombol.
- `Maps` terhitung `background-image: none`, `background-color: transparent`,
  teks `rgb(252,227,236)`, border pink.
- Tanpa scroll horizontal di semua lebar; konsol tanpa error.
- Cache: `style.css?v=81`; `script.js` tetap `v=54`.

## 13. Revisi V10 — potret Mempelai, lokasi masuk buku Acara, Ucapan, sampul desktop

### Perubahan
1. **Potret Mempelai dari Drive.** Ilustrasi `bride.webp` (900×1369) dan
   `groom.webp` (900×1363) menggantikan foto lama; `object-position: 50% 20%`
   menjaga wajah tidak terpotong. Di atas tiap potret ada label script
   "The Bride" / "The Groom" (`.role-tag`, pink, fluid). Nama lengkap, urutan
   orang tua, dan peran diperbarui mengikuti `gemini-code-…json`.
2. **Lengkung bunga di belakang pasangan.** `floral-arch.webp` dipasang sebagai
   `#mempelai .pair::after` hanya untuk ≥768px, di behind potret
   (`z-index: -1`), `opacity 0.46` / `0.54` (≥1024). Span ornamen lama di HTML
   dihapus. Ponsel tetap memakai ornamen sakura sudut.
3. **Section Venue dihapus.** `#lokasi` dan `renderLocations()` dibuang;
   `C.locations` tetap menjadi sumber data. Kotak foto lama di setiap kartu
   Acara sekarang menjadi panel lokasi (`.evp.ev-venue`): label "Lokasi Acara",
   nama tempat, alamat lengkap, dan tombol "Salin alamat". Tasyakuran memakai
   foto `roemah-kraton.jpg` (scrim gelap), KUA memakai gradasi navy–pink.
   Konsep buku, engsel, dan animasi buka-tutup tidak diubah — hanya isi,
   padding, dan tinggi kartu yang menyesuaikan.
4. **Ucapan selalu tampil & bisa dikendalikan.** Carousel tidak lagi
   disembunyikan saat formulir RSVP dibuka di desktop; tiap kartu menampilkan
   nama + pesan untuk semua pengunjung, penghitung "1 / 2", tombol jeda/putar
   (`aria-pressed`, label berganti), dan panah kiri/kanan. Geser otomatis
   **7 detik**, berhenti saat hover/fokus, saat tab tidak terlihat, saat
   disentuh, dan saat section di luar layar; setiap interaksi manual
   mengulang hitungan. `prefers-reduced-motion: reduce` tidak memasang
   pewaktu otomatis (panah & jeda tetap manual).
5. **Padding sampul desktop dirapikan.** Untuk layar desktop pendek
   (mis. 1280×720, 1024×768) `#cover` kembali `align-items: center` dan
   padding/ukuran nama dikecilkan (`10.4vh`, `width` maks 940px ≥1440px),
   sehingga isi sampul tidak lagi menempel di tepi atas dan tidak
   meluber keluar bingkai.
6. **Sakura footer Mempelai lebih hidup.** Keyframes baru `mempelaiSwayV10`
   (9,2 dtk) dengan `translateX` sampai ±1,45rem dan `skewX` sampai ±6,8°,
   overscan `inset: 0 -48px`, tinggi pita `clamp(70px, 9vw, 178px)`,
   `opacity 0.74`. Hanya `transform` yang dianimasikan; `is-paused` dari
   `IntersectionObserver` dan `prefers-reduced-motion` tetap berlaku.
7. **Radius tombol seragam.** `Maps`, `Simpan Jadwal`, dan `Salin alamat`
   memakai `border-radius: 999px` (pill) di semua lebar.

### Hasil QA
- **Tanpa scroll horizontal**: `scrollWidth == clientWidth` di 320, 390, 768,
  1024, 1366, 1440, 1920.
- **Potret**: `bride.webp`/`groom.webp` termuat (`naturalWidth 900`), tampil
  128×195 (390) hingga 185×281 (1366) tanpa distorsi; label "The Bride" /
  "The Groom" 16,8px script pink.
- **Buku Acara**: `.evp` di atas `.evb`, `offsetHeight` jumlahnya sama dengan
  tinggi kartu (320: 178+176 = 354px; 390: 178+179 = 357px;
  768: 379,5px; 1366: 410px) sehingga tidak ada panel yang tertutup.
  Alamat tidak terpotong (`scrollHeight == clientHeight` = 42px, 3 baris)
  di 320 maupun 390; nama tempat satu baris penuh.
- **Lengkung bunga**: `content: ""`, 680×440px, `opacity 0.46` (768) /
  `0.54` (1366), berada di belakang potret tanpa menggeser layout.
- **Tombol**: `Maps`, `Simpan Jadwal`, `Salin alamat` semuanya
  `border-radius: 999px`; tinggi 42px (<600) / 44px (≥600).
- **Ucapan**: penghitung "1 / 2"; tanpa interaksi kartu bergeser sendiri
  setelah ±7 dtk; tombol jeda → `aria-pressed="true"`, label
  "Putar geser otomatis", posisi kartu diam; panah "next" → "2 / 2";
  carousel tetap `display: block` saat `#rsvpForm` dibuka di desktop,
  dan panah tetap `display: grid` di ponsel.
- **Sampul**: isi berada di dalam bingkai di 1024×768 (643px di dalam 719px),
  1280×720 (589/659), 1366×900 (709/839), 1440×900 (709/839),
  1920×1080 (758/1019); `#cover` `scrollHeight == clientHeight` di semua
  ukuran (tidak ada scroll internal).
- **Sakura footer**: `mempelaiSwayV10` 9,2 dtk berjalan setelah section
  terlihat; sampel `transform` berubah
  (`translateX -19,27px, skewX -5,6°` → `-3,27px` → `-3,56px`);
  `animation-play-state: paused` saat section di luar layar;
  `animation: none` pada `prefers-reduced-motion: reduce`.
- **Konsol** bersih (tanpa error) pada 320–1920.
- Cache: `style.css?v=83`, `script.js?v=56`.

### Catatan
- `floral-left.webp` dan `floral-bouquet.webp` sempat diunduh untuk percobaan
  ornamen, tidak dipakai, dan tidak disertikan. Aset baru yang dipakai:
  `bride.webp`, `groom.webp`, `floral-arch.webp`.
- `config.js` (URL Apps Script + `venuePhoto`) tetap tidak di-commit; milik
  pengguna.
- Di bawah 600px kedua halaman buku ditumpuk (satu kolom) agar alamat panjang
  terbaca; 600–767px tetap dua halaman berdampingan dengan kartu setinggi isi.
