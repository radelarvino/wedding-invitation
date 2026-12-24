/* =====================================================================
   KONEKSI KE SPREADSHEET (satu pengaturan untuk undangan & dashboard)
   ---------------------------------------------------------------------
   1. Deploy apps-script/Code.gs sebagai Web App (Execute as: Me,
      Who has access: Anyone), lalu salin URL yang berakhiran /exec.
   2. Tempel URL tersebut di bawah. Jika dibiarkan kosong, undangan
      berjalan dalam mode demo (tidak menyimpan data).
   ===================================================================== */
window.WEDDING_CONFIG = {
  SCRIPT_URL: "https://script.google.com/macros/s/AKfycbzHk2gc2gLgqf4w5I9oyAmxfv9l_eMWzqq9-ALAFCNNrP4qSo82uJAj9CxIQnWpsBTBPA/exec",
  // Opsional: alamat halaman undangan yang sudah online (dipakai tombol bagikan)
  SITE_URL: "https://radelarvino.github.io/wedding-invitation/",
  // Foto asli tampak depan Roemah Kraton (menggantikan ilustrasi SVG)
  venuePhoto: "assets/img/roemah-kraton.jpg",
  // Nomor WhatsApp administrator untuk pengajuan akun moderator.
  // Tulis dengan kode negara, misalnya 6281234567890.
  ADMIN_WA: "6285591546882",
  ADMIN_NAME: "Vino",
  // Halaman pengalihan setelah peringatan undangan private.
  // TODO: isi URL tujuan (mis. halaman depan situs) sebelum publikasi.
  REDIRECT_URL: "",
  // Data bagian E-Gift: 1 rekening BCA dan alamat kirim kado.
  accounts: [
    { label: "BCA", bank: "BCA", number: "5425198375", holder: "Denayu Tiara Annisa Faisal" }
  ],
  giftAddress: {
    label: "Alamat",
    recipient: "Denayu Tiara Annisa Faisal",
    address: "Jl. Rela No.20 RT/RW 006/009 Kel. Menteng Atas, Kec. Setiabudi, Jakarta Selatan 12960"
  }
};

/* Default mode: tamu umum (Tasyakuran saja).
   Link prioritas (?k=KODE, /prioritas, ?vip=1, atau ?tier=priority)
   otomatis menampilkan Akad Nikah & Tasyakuran. */
window.GUEST_CONFIG = {
  isPriority: false
};

/* Penanda bahwa JavaScript aktif — agar animasi reveal tidak menyembunyikan
   konten bila JavaScript dimatikan. */
document.documentElement.classList.add("js");
