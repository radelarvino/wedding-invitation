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
        v: 5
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
      iMax = mfaKolom_(head, 'maks tamu'), iPax = mfaKolom_(head, 'max pax');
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

function ujiMfa() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Uji MFA', 'Izin kirim email sudah aktif.');
}
