/**
 * Verifikasi 2 langkah + daftar akun yang diizinkan untuk dashboard.
 * File ini tidak berisi rahasia. Tempel sebagai file BARU di proyek Apps Script.
 *
 * PEMASANGAN
 * 1. Di Code.gs, ganti nama  function doGet(  menjadi  function doGetAsli(
 *    dan  function doPost(  menjadi  function doPostAsli(
 * 2. Project Settings > Script Properties, tambah properti MFA_EMAILS, contoh:
 *    {"admin":"emailanda@gmail.com","moderator1":"panitia@gmail.com"}
 *    Hanya username di daftar ini yang bisa masuk dashboard.
 * 3. Jalankan fungsi ujiMfa sekali (beri izin kirim email).
 * 4. Deploy > Manage deployments > Edit > New version.
 */
var MFA_TTL = 300;        // masa berlaku kode (detik)
var MFA_MAX_TRIES = 5;    // percobaan per kode
var MFA_MAX_FAILS = 10;   // total salah sebelum akun dikunci 30 menit
var MFA_COOLDOWN = 60;    // jeda kirim kode (detik)

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'kuota') {
    var kode = p.k || p.kd;
    var t = mfaCariTamu_(kode, p.nama);
    /* Nama dari sheet hanya dikirim bila tamu dicari lewat kode (nama di tautan bisa diubah-ubah). */
    return mfaJson_({
      ok: true,
      data: {
        exists: Boolean(t),
        kuota: t ? t.cap : 1,
        nama: (t && kode) ? t.nama : '',
        terkunci: Boolean(t && t.terkunci),
        hadir: (t && t.terkunci) ? t.hadir : '',
        jumlah: (t && t.terkunci) ? t.jumlah : null,
        v: 7
      }
    });
  }
  return mfaGate_(doGetAsli(e));
}

function doPost(e) {
  var body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (!body) return mfaGate_(doPostAsli(e));
  if (body.action === 'mfaverify') return mfaVerify_(body);
  if (body.action === 'mfaresend') return mfaResend_(body);
  if (body.action === 'guestupdate') return mfaUpdateGuest_(e, body);
  if (body.action === 'exportspreadsheet') return mfaExportSpreadsheet_(e, body);
  if (body.action === 'introget' || body.action === 'introsave') return mfaKataPengantar_(body);
  if ((body.action || 'rsvp') === 'rsvp') {
    var checkedEvent = mfaBatasiPax_(e, body);
    if (!checkedEvent) return mfaError_('Undangan tidak terdaftar atau sudah dihapus.');
    return mfaTandai_(mfaGate_(doPostAsli(checkedEvent)));
  }
  return mfaGate_(doPostAsli(e));
}

/** Tahan SETIAP respons yang berisi token sampai kode OTP benar. */
function mfaGate_(out) {
  var json;
  try { json = JSON.parse(out.getContent()); } catch (err) { return out; }
  var data = json && (json.data || json);
  if (!data || !data.token) return out;

  var user = String((data.user && data.user.username) || '').trim().toLowerCase();
  var email = mfaEmail_(user);
  if (!email) return mfaError_('Akun ini tidak diizinkan membuka dashboard.');

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (mfaLocked_(user)) return mfaError_('Akun dikunci sementara. Coba lagi 30 menit lagi.');
    var cache = CacheService.getScriptCache();
    if (cache.get('mfacool:' + user)) return mfaError_('Tunggu 1 menit sebelum meminta kode baru.');
    var id = Utilities.getUuid() + Utilities.getUuid();
    mfaKirim_(id, { user: user, payload: json, tries: 0 }, email);
    return mfaJson_({ ok: true, data: { mfaRequired: true, challenge: id, maskedEmail: mfaSamarkan_(email) } });
  } finally {
    lock.releaseLock();
  }
}

function mfaValidChallenge_(raw) {
  var s = String(raw || '').trim();
  return /^[a-f0-9-]{32,100}$/i.test(s) ? s : '';
}

function mfaSafeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function mfaKirim_(id, entry, email) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var n = 0;
  for (var i = 0; i < 4; i++) n = n * 256 + (bytes[i] & 255);
  var code = ('000000' + (n % 1000000)).slice(-6);
  MailApp.sendEmail(email, 'Kode verifikasi Dashboard Undangan',
    'Kode verifikasi Anda: ' + code + '\n\nBerlaku 5 menit. Jangan bagikan kepada siapa pun.');
  entry.hash = mfaHash_(id, code);
  var cache = CacheService.getScriptCache();
  cache.put('mfa:' + id, JSON.stringify(entry), MFA_TTL);
  cache.put('mfacool:' + entry.user, '1', MFA_COOLDOWN);
}

function mfaVerify_(body) {
  var challenge = mfaValidChallenge_(body && body.challenge);
  if (!challenge) return mfaError_('Sesi verifikasi tidak valid.');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var key = 'mfa:' + challenge;
    var raw = cache.get(key);
    if (!raw) return mfaError_('Kode sudah kedaluwarsa. Silakan masuk ulang.');
    var entry = JSON.parse(raw);
    if (mfaLocked_(entry.user) || !mfaEmail_(entry.user)) return mfaError_('Akses ditolak.');

    if (!mfaSafeEqual_(mfaHash_(challenge, String(body.code || '').trim()), entry.hash)) {
      entry.tries++;
      cache.put('mfafail:' + entry.user, String(Number(cache.get('mfafail:' + entry.user) || 0) + 1), 1800);
      if (entry.tries >= MFA_MAX_TRIES) cache.remove(key);
      else cache.put(key, JSON.stringify(entry), MFA_TTL);
      return mfaError_('Kode verifikasi salah.');
    }
    cache.remove(key);
    cache.remove('mfafail:' + entry.user);
    var json = entry.payload;
    (json.data || json).mfaVerified = true;
    return mfaJson_(json);
  } finally {
    lock.releaseLock();
  }
}

function mfaResend_(body) {
  var challenge = mfaValidChallenge_(body && body.challenge);
  if (!challenge) return mfaError_('Sesi verifikasi tidak valid.');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var raw = cache.get('mfa:' + challenge);
    if (!raw) return mfaError_('Sesi verifikasi berakhir. Silakan masuk ulang.');
    var entry = JSON.parse(raw);
    var email = mfaEmail_(entry.user);
    if (!email || mfaLocked_(entry.user)) return mfaError_('Akses ditolak.');
    if (cache.get('mfacool:' + entry.user)) return mfaError_('Tunggu 1 menit sebelum meminta kode baru.');
    mfaKirim_(challenge, entry, email);
    return mfaJson_({ ok: true, data: { maskedEmail: mfaSamarkan_(email) } });
  } finally {
    lock.releaseLock();
  }
}

var MFA_KUNCI_ = null;

/**
 * RSVP: nama selalu nama dari sheet, kehadiran + jumlah hanya bisa diisi sekali
 * (isian berikutnya diganti nilai yang sudah tersimpan; ucapan tetap boleh diubah),
 * dan jumlah tidak melebihi kuota tamu.
 */
function mfaBatasiPax_(e, body) {
  var requested = Math.floor(Number(body.jumlah));
  if (!isFinite(requested) || requested < 1) requested = 1;
  /* Tautan harus cocok dengan database Spreadsheet; jika tidak ditemukan / sudah dihapus, tolak. */
  var kode = String(body.k || body.kd || '').trim();
  var hasTo = Boolean(String(body.to || '').trim());
  var t = kode ? mfaCariTamu_(kode, '') : (hasTo ? mfaCariTamu_('', body.to) : mfaCariTamu_('', body.nama));
  MFA_KUNCI_ = null;
  if (!t) return null;

  body.nama = t.nama;
  if (t.terkunci) {
    body.hadir = t.hadir;
    if (t.jumlah != null) body.jumlah = t.hadir.toLowerCase() === 'hadir' ? t.jumlah : 0;
    MFA_KUNCI_ = { hadir: body.hadir, jumlah: body.jumlah };
    return { parameter: e.parameter, postData: { type: e.postData.type, contents: JSON.stringify(body) } };
  }
  body.jumlah = Math.min(t.cap, requested);
  return { parameter: e.parameter, postData: { type: e.postData.type, contents: JSON.stringify(body) } };
}

/** Beri tahu halaman nilai yang benar-benar tersimpan bila isian dikunci. */
function mfaTandai_(out) {
  if (!MFA_KUNCI_) return out;
  var json;
  try { json = JSON.parse(out.getContent()); } catch (err) { return out; }
  if (!json || typeof json !== 'object' || json.ok === false) return out;
  json.kunci = MFA_KUNCI_;
  return mfaJson_(json);
}

/** Data tamu dari sheet "Tamu" menurut kode, atau nama bila tanpa kode. null = tidak ditemukan. */
function mfaCariTamu_(k, namaTamu) {
  var kode = String(k || '').trim().toUpperCase();
  var nama = kode ? '' : String(namaTamu || '').trim().toLowerCase();
  if (!kode && !nama) return null;
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book && book.getSheetByName('Tamu');
  if (!sheet) return null;
  var rows = sheet.getDataRange().getValues();
  var head = rows.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  var iNama = mfaKolom_(head, 'nama'), iKode = mfaKolom_(head, 'kode'),
      cols = mfaMaxCols_(head), iMax = cols.iMax, iPax = cols.iPax;
  var iJumlah = mfaKolomIf_(head, function (h) { return h.indexOf('jumlah') >= 0; });
  var iHadir = mfaKolomIf_(head, function (h) { return h.indexOf('konfirmasi') >= 0 && h.indexOf('jumlah') < 0; });
  if (iKode < 0 && iNama < 0) return null;
  var hasil = null;
  rows.forEach(function (r) {
    var cocok = kode ? (iKode >= 0 && String(r[iKode]).trim().toUpperCase() === kode)
                     : (iNama >= 0 && String(r[iNama]).trim().toLowerCase() === nama);
    if (!cocok || hasil) return;
    var pax = iPax < 0 ? 0 : Number(r[iPax]) || 0;
    var maks = iMax < 0 ? 0 : Number(r[iMax]) || 0;
    var status = iHadir < 0 ? '' : String(r[iHadir]).trim();
    var belum = !status || /^(belum|-|0)/i.test(status);
    hasil = {
      cap: Math.min(20, Math.max(1, Math.floor(pax > 1 ? pax : maks || pax || 1))),
      nama: iNama >= 0 ? String(r[iNama]).trim() : '',
      hadir: status,
      jumlah: iJumlah < 0 ? null : Math.floor(Number(r[iJumlah]) || 0),
      terkunci: !belum
    };
  });
  return hasil;
}

/** Cari kolom menurut judul: sama persis dulu, lalu judul yang memuat kata itu (mis. "Kode Undangan"). */
function mfaKolom_(head, nama) {
  var i = head.indexOf(nama);
  if (i >= 0) return i;
  for (var n = 0; n < head.length; n++) if (head[n].indexOf(nama) >= 0) return n;
  return -1;
}

function mfaKolomIf_(head, uji) {
  for (var n = 0; n < head.length; n++) if (uji(head[n])) return n;
  return -1;
}

/** Pencarian kolom kuota/pax yang seragam untuk baca (kuota/RSVP) maupun tulis (edit admin). */
function mfaMaxCols_(head) {
  var iMax = mfaKolomIf_(head, function (h) {
    if (h.indexOf('konfirmasi') >= 0) return false;
    return h === 'maks tamu' || h === 'maks' || h === 'max' ||
      h === 'jumlah tamu' || h === 'jumlah undangan' || h === 'kuota' || h === 'kapasitas' ||
      (h.indexOf('maks') >= 0 && h.indexOf('pax') < 0) ||
      h.indexOf('kapasitas') >= 0 ||
      h.indexOf('kuota') >= 0;
  });
  var iPax = mfaKolomIf_(head, function (h) {
    if (h.indexOf('konfirmasi') >= 0) return false;
    return h === 'max pax' || h === 'maks pax' || h === 'pax' || h.indexOf('pax') >= 0;
  });
  return { iMax: iMax, iPax: iPax };
}

function mfaEmail_(user) {
  var map = {};
  try { map = JSON.parse(PropertiesService.getScriptProperties().getProperty('MFA_EMAILS') || '{}'); } catch (err) {}
  var found = '';
  Object.keys(map).forEach(function (k) { if (k.trim().toLowerCase() === user) found = String(map[k]).trim(); });
  return found;
}
function mfaLocked_(user) {
  return Number(CacheService.getScriptCache().get('mfafail:' + user) || 0) >= MFA_MAX_FAILS;
}
function mfaHash_(id, code) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id + ':' + code));
}
function mfaSamarkan_(email) { return email.replace(/^(.{2})[^@]*/, '$1***'); }
function mfaJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function mfaError_(msg) { return mfaJson_({ ok: false, error: msg }); }

/**
 * Kata pengantar bersama untuk administrator & moderator (sesi aktif wajib).
 * Disimpan di Script Properties, satu properti per kolom teks; sheet tidak diubah.
 * introsave dengan seed=true hanya mengisi kolom yang belum pernah disimpan.
 * Pihak mempelai tiap tamu ikut disimpan (properti SIDE_<kunci tamu>).
 */
var MFA_INTRO_KEYS = ['priority_pria', 'priority_perempuan', 'general_pria', 'general_perempuan', 'emailSubject', 'emailBody'];
var MFA_INTRO_MAKS = 3000; // batas karakter, agar muat dalam satu properti (9 KB)

function mfaKataPengantar_(body) {
  var token = String((body && body.token) || '').trim();
  if (!token) return mfaError_('Sesi login tidak valid.');
  var authCheck = doGetAsli({ parameter: { action: 'admin', token: token, type: 'stats' } });
  var authJson = null;
  try { authJson = JSON.parse(authCheck.getContent()); } catch (err) {}
  if (!authJson || authJson.ok === false) {
    return mfaError_('Sesi Anda tidak memiliki izin untuk membuka kata pengantar.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties();
    if (body.action === 'introsave') {
      var items = body.items || {};
      var keys = MFA_INTRO_KEYS.filter(function (k) { return typeof items[k] === 'string'; });
      var terlaluPanjang = keys.some(function (k) { return items[k].length > MFA_INTRO_MAKS; });
      if (terlaluPanjang) return mfaError_('Kata pengantar terlalu panjang (maksimal ' + MFA_INTRO_MAKS + ' karakter).');
      keys.forEach(function (k) {
        if (body.seed && props.getProperty('INTRO_' + k) !== null) return;
        props.setProperty('INTRO_' + k, items[k]);
      });
      var sisi = body.sides || {};
      var baru = {};
      Object.keys(sisi).slice(0, 2000).forEach(function (k) {
        var v = sisi[k];
        if (!/^[kn]:./.test(k) || k.length > 100) return;
        if (v !== 'pria' && v !== 'perempuan' && v !== '') return;
        if (body.seed && props.getProperty('SIDE_' + k) !== null) return;
        baru['SIDE_' + k] = v;
      });
      if (Object.keys(baru).length) props.setProperties(baru);
    }
    var intro = {};
    MFA_INTRO_KEYS.forEach(function (k) {
      var v = props.getProperty('INTRO_' + k);
      if (v !== null) intro[k] = v;
    });
    var sides = {};
    var semua = props.getProperties();
    Object.keys(semua).forEach(function (k) {
      if (k.indexOf('SIDE_') === 0) sides[k.slice(5)] = semua[k];
    });
    return mfaJson_({ ok: true, intro: intro, sides: sides });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Edit data undangan (administrator & moderator yang memiliki sesi aktif).
 * Memverifikasi token lewat endpoint `stats` yang hanya diizinkan untuk sesi valid.
 */
function mfaUpdateGuest_(e, body) {
  var token = String((body && body.token) || '').trim();
  if (!token) return mfaError_('Sesi login tidak valid.');
  var authCheck = doGetAsli({ parameter: { action: 'admin', token: token, type: 'stats' } });
  var authJson = null;
  try { authJson = JSON.parse(authCheck.getContent()); } catch (err) {}
  if (!authJson || authJson.ok === false) {
    return mfaError_('Sesi Anda tidak memiliki izin untuk mengubah data undangan.');
  }

  var nama = String(body.nama || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!nama) return mfaError_('Nama undangan wajib diisi.');
  var maxPax = Math.floor(Number(body.maxPax != null ? body.maxPax : body.max));
  if (!isFinite(maxPax) || maxPax < 1 || maxPax > 20) {
    return mfaError_('Jumlah undangan (pax) harus antara 1 sampai 20.');
  }
  var tipeRaw = String(body.tipe || 'prioritas').trim().toLowerCase();
  var tipe = (tipeRaw === 'umum' || tipeRaw === 'general') ? 'Umum' : 'Prioritas';
  var kodeBaru = String(body.kode || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  var wa = String(body.wa || '').trim().slice(0, 20);
  var catatan = String(body.catatan || '').trim().slice(0, 120);
  var sisiRaw = String(body.sisi || '').trim().toLowerCase();
  var sisiLabel = sisiRaw === 'perempuan' ? 'Perempuan' : (sisiRaw === 'pria' ? 'Pria' : '');

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = book && book.getSheetByName('Tamu');
    if (!sheet) return mfaError_('Sheet "Tamu" tidak ditemukan.');
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return mfaError_('Data tamu kosong.');

    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var head = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var iNama = mfaKolom_(head, 'nama');
    var iKode = mfaKolom_(head, 'kode');
    var cols = mfaMaxCols_(head);
    var iMax = cols.iMax;
    var iPax = cols.iPax;
    var iTipe = mfaKolomIf_(head, function (h) { return h === 'tipe' || h === 'jenis' || h.indexOf('tipe') >= 0 || h.indexOf('jenis') >= 0; });
    var iWa = mfaKolomIf_(head, function (h) { return h.indexOf('wa') >= 0 || h.indexOf('whatsapp') >= 0 || h.indexOf('telepon') >= 0; });
    var iCatatan = mfaKolomIf_(head, function (h) { return h.indexOf('catatan') >= 0 || h.indexOf('note') >= 0; });
    var iSisi = mfaKolomIf_(head, function (h) { return h === 'sisi' || h === 'pihak' || h.indexOf('mempelai') >= 0; });
    var iLink = mfaKolomIf_(head, function (h) { return h.indexOf('link') >= 0 || h.indexOf('tautan') >= 0; });

    var reqRow = Math.floor(Number(body.row));
    var prevKode = String(body.prevKode || '').trim().toUpperCase();
    var prevNama = String(body.prevNama || '').trim().toLowerCase();
    var targetRow = -1;

    if (isFinite(reqRow) && reqRow >= 2 && reqRow <= lastRow) {
      var rData = values[reqRow - 1];
      var rKode = iKode >= 0 ? String(rData[iKode]).trim().toUpperCase() : '';
      var rNama = iNama >= 0 ? String(rData[iNama]).trim().toLowerCase() : '';
      if ((!prevKode && !prevNama) || (prevKode && rKode === prevKode) || (prevNama && rNama === prevNama)) {
        targetRow = reqRow;
      }
    }
    if (targetRow < 0) {
      for (var r = 1; r < values.length; r++) {
        var rowKode = iKode >= 0 ? String(values[r][iKode]).trim().toUpperCase() : '';
        var rowNama = iNama >= 0 ? String(values[r][iNama]).trim().toLowerCase() : '';
        if ((prevKode && rowKode === prevKode) || (!prevKode && prevNama && rowNama === prevNama)) {
          targetRow = r + 1;
          break;
        }
      }
    }
    if (targetRow < 0) return mfaError_('Baris tamu tidak ditemukan di Spreadsheet.');

    var rowVals = values[targetRow - 1].slice();
    if (iNama >= 0) rowVals[iNama] = nama;
    if (iMax >= 0) rowVals[iMax] = maxPax;
    if (iPax >= 0) rowVals[iPax] = maxPax;
    if (iTipe >= 0) rowVals[iTipe] = tipe;
    if (iKode >= 0) rowVals[iKode] = kodeBaru;
    if (iWa >= 0) rowVals[iWa] = wa;
    if (iCatatan >= 0) rowVals[iCatatan] = catatan;
    if (iSisi >= 0 && sisiLabel) rowVals[iSisi] = sisiLabel;

    var updatedLink = iLink >= 0 ? String(rowVals[iLink] || '').trim() : '';
    if (iLink >= 0 && updatedLink) {
      try {
        var qIdx = updatedLink.indexOf('?');
        var base = qIdx >= 0 ? updatedLink.slice(0, qIdx) : updatedLink;
        var parts = [];
        if (tipe === 'Prioritas' && kodeBaru) {
          parts.push('k=' + encodeURIComponent(kodeBaru));
        } else {
          parts.push('vip=' + (tipe === 'Prioritas' ? '1' : '0'));
          if (kodeBaru) parts.push('kd=' + encodeURIComponent(kodeBaru));
        }
        parts.push('to=' + encodeURIComponent(nama));
        updatedLink = base + '?' + parts.join('&');
        rowVals[iLink] = updatedLink;
      } catch (err) {}
    }

    sheet.getRange(targetRow, 1, 1, lastCol).setValues([rowVals]);
    return mfaJson_({
      ok: true,
      guest: {
        row: targetRow,
        nama: nama,
        max: maxPax,
        maxPax: maxPax,
        tipe: tipe,
        kode: kodeBaru,
        wa: wa,
        catatan: catatan,
        sisi: sisiRaw,
        link: updatedLink
      }
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ekspor daftar undangan rapi ke 1 tab Google Spreadsheet ("Rekap Kirim Undangan") berisi 7 kolom lengkap
 * termasuk Kata Pengantar + Link Undangan (hanya admin), sekaligus menghapus 4 tab kategori lama
 * karena pengelolaan kategori dilakukan langsung dari dashboard Admin & Moderator.
 */
function mfaExportSpreadsheet_(e, body) {
  var token = String((body && body.token) || '').trim();
  if (!token) return mfaError_('Sesi admin tidak valid.');
  var authCheck = doGetAsli({ parameter: { action: 'admin', token: token, type: 'accounts' } });
  var authJson = null;
  try { authJson = JSON.parse(authCheck.getContent()); } catch (err) {}
  if (!authJson || authJson.ok === false) {
    return mfaError_('Hanya administrator yang dapat mengekspor ke Google Spreadsheet.');
  }

  var headers = Array.isArray(body.headers) && body.headers.length === 7
    ? body.headers.map(function (h) { return String(h || ''); })
    : ['No', 'Nama Tamu', 'Pihak Mempelai', 'Tipe Undangan', 'Kode', 'Maks Tamu', 'Kata Pengantar + Link Undangan'];
  var sheetDefs = Array.isArray(body.sheets) ? body.sheets : [];
  if (!sheetDefs.length) return mfaError_('Tidak ada data tamu untuk diekspor.');

  var removeTabs = Array.isArray(body.removeTabs)
    ? body.removeTabs.map(function (t) { return String(t || '').trim(); }).filter(Boolean)
    : ['Prioritas Pria', 'Prioritas Perempuan', 'Umum Pria', 'Umum Perempuan', 'Belum Ditentukan'];

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    if (!book) return mfaError_('Google Spreadsheet tidak ditemukan.');
    var createdTabs = [];
    var removedTabs = [];
    var firstGid = null;

    var colWidths = [56, 250, 165, 130, 120, 95, 620];
    var safeCell = function (val) {
      var s = String(val == null ? '' : val);
      return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    };

    for (var sIdx = 0; sIdx < sheetDefs.length; sIdx++) {
      var def = sheetDefs[sIdx] || {};
      var tabName = String(def.name || 'Rekap Kirim Undangan').trim().slice(0, 90);
      if (/^(tamu|ucapan|rsvp|akun|users|log|audit)$/i.test(tabName)) {
        tabName = 'Rekap ' + tabName;
      }
      var rawRows = Array.isArray(def.rows) ? def.rows : [];
      var sheet = book.getSheetByName(tabName);
      if (!sheet) {
        sheet = book.insertSheet(tabName);
      } else {
        var existingFilter = sheet.getFilter();
        if (existingFilter) existingFilter.remove();
        sheet.clear();
      }

      var data = [headers];
      for (var r = 0; r < rawRows.length; r++) {
        var row = Array.isArray(rawRows[r]) ? rawRows[r] : [];
        data.push([
          Number(row[0]) || (r + 1),
          safeCell(row[1]),
          safeCell(row[2]),
          safeCell(row[3]),
          safeCell(row[4]),
          Number(row[5]) || 1,
          safeCell(row[6])
        ]);
      }

      var numRows = data.length;
      var numCols = headers.length;
      var fullRange = sheet.getRange(1, 1, numRows, numCols);
      fullRange.setValues(data);
      fullRange.setFontFamily('Arial').setFontSize(10);
      fullRange.setBorder(true, true, true, true, true, true, '#DFD7C8', SpreadsheetApp.BorderStyle.SOLID);

      // Header styling
      var headRange = sheet.getRange(1, 1, 1, numCols);
      headRange.setBackground('#17234A')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold')
        .setHorizontalAlignment('center')
        .setVerticalAlignment('middle')
        .setWrap(true);
      sheet.setRowHeight(1, 40);
      sheet.setFrozenRows(1);

      // Column widths
      for (var c = 0; c < colWidths.length; c++) {
        sheet.setColumnWidth(c + 1, colWidths[c]);
      }

      if (numRows > 1) {
        var bodyRange = sheet.getRange(2, 1, numRows - 1, numCols);
        bodyRange.setVerticalAlignment('top').setWrap(true);

        // Zebra striping + tipe color
        var bgs = [];
        for (var i = 1; i < numRows; i++) {
          var baseBg = (i % 2 === 1) ? '#FFFFFF' : '#FAF7F2';
          var tipeStr = String(data[i][3] || '').toLowerCase();
          var tipeBg = tipeStr === 'prioritas' ? '#FCE7F0' : (tipeStr === 'umum' ? '#EAF1FA' : baseBg);
          bgs.push([baseBg, baseBg, baseBg, tipeBg, baseBg, baseBg, baseBg]);
        }
        bodyRange.setBackgrounds(bgs);

        // Alignment per column
        sheet.getRange(2, 1, numRows - 1, 1).setHorizontalAlignment('center').setVerticalAlignment('middle');
        sheet.getRange(2, 2, numRows - 1, 1).setHorizontalAlignment('left').setVerticalAlignment('middle').setFontWeight('bold');
        sheet.getRange(2, 3, numRows - 1, 4).setHorizontalAlignment('center').setVerticalAlignment('middle');
        sheet.getRange(2, 7, numRows - 1, 1).setHorizontalAlignment('left').setVerticalAlignment('top').setWrap(true);

        // Comfortable row heights so wrapped message is easy to read & copy
        sheet.setRowHeights(2, numRows - 1, 270);
        sheet.getRange(1, 1, numRows, numCols).createFilter();
      }

      if (firstGid === null) firstGid = sheet.getSheetId();
      createdTabs.push(tabName);
    }

    // Hapus 4 tab kategori lama (dan Belum Ditentukan) bila masih ada di Spreadsheet.
    for (var dIdx = 0; dIdx < removeTabs.length; dIdx++) {
      var delName = removeTabs[dIdx];
      if (!delName || /^(tamu|ucapan|rsvp|akun|users|log|audit)$/i.test(delName)) continue;
      if (createdTabs.indexOf(delName) >= 0) continue;
      var oldSheet = book.getSheetByName(delName);
      if (oldSheet && book.getSheets().length > 1) {
        book.deleteSheet(oldSheet);
        removedTabs.push(delName);
      }
    }

    var baseUrl = book.getUrl();
    var targetUrl = firstGid !== null ? (baseUrl + '#gid=' + firstGid) : baseUrl;
    return mfaJson_({
      ok: true,
      url: targetUrl,
      tabs: createdTabs,
      removedTabs: removedTabs
    });
  } finally {
    lock.releaseLock();
  }
}

function ujiMfa() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Uji MFA', 'Izin kirim email sudah aktif.');
}
