# Laporan Revisi Undangan

Dokumen ini merangkum pengerjaan revisi `prompt_revisi_undangan.json`.
**Status: sudah diimplementasikan dan diuji lokal, belum di-commit / di-push.**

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

## 7. Sisa pekerjaan / catatan

- Isi data rekening dan `REDIRECT_URL` (placeholder `TODO`).
- Deploy ulang Apps Script sebelum mempublikasikan undangan.
- CSS galeri/lightbox lama masih ada di `style.css` tetapi tidak lagi dipakai
  (tidak tampil dan tidak mengganggu). Bisa dibersihkan terpisah bila diinginkan.
- `_qa-mobile-preview.html` adalah file pratinjau buatan asisten, bukan bagian
  situs, dan tidak akan di-commit.
- Konfirmasi ulang nama orang tua Denayu dan alamat KUA (tidak ada di riwayat git).
- Belum ada commit/push; menunggu persetujuan setelah cek lokal.
