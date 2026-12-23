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
  if (p.action === 'cek') return mfaJson_({ ok: true, data: { valid: mfaTamuAda_(p.k, p.to) } });
  return mfaGate_(doGetAsli(e));
}

function doPost(e) {
  var body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (!body) return mfaGate_(doPostAsli(e));
  if (body.action === 'mfaverify') return mfaVerify_(body);
  if (body.action === 'mfaresend') return mfaResend_(body);
  if ((body.action || 'rsvp') === 'rsvp') {
    // Tamu yang sudah dihapus tidak bisa lagi mengirim RSVP dari link lamanya.
    if ((body.k || body.to) && !mfaTamuAda_(body.k, body.to)) return mfaError_('Undangan ini sudah tidak berlaku.');
    e = mfaBatasiPax_(e, body);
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
  if (mfaLocked_(user)) return mfaError_('Akun dikunci sementara. Coba lagi 30 menit lagi.');

  var cache = CacheService.getScriptCache();
  if (cache.get('mfacool:' + user)) return mfaError_('Tunggu 1 menit sebelum meminta kode baru.');

  var id = Utilities.getUuid() + Utilities.getUuid();
  mfaKirim_(id, { user: user, payload: json, tries: 0 }, email);
  return mfaJson_({ ok: true, data: { mfaRequired: true, challenge: id, maskedEmail: mfaSamarkan_(email) } });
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
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var key = 'mfa:' + String(body.challenge || '');
    var raw = cache.get(key);
    if (!raw) return mfaError_('Kode sudah kedaluwarsa. Silakan masuk ulang.');
    var entry = JSON.parse(raw);
    if (mfaLocked_(entry.user) || !mfaEmail_(entry.user)) return mfaError_('Akses ditolak.');

    if (mfaHash_(String(body.challenge), String(body.code || '').trim()) !== entry.hash) {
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
  var cache = CacheService.getScriptCache();
  var raw = cache.get('mfa:' + String(body.challenge || ''));
  if (!raw) return mfaError_('Sesi verifikasi berakhir. Silakan masuk ulang.');
  var entry = JSON.parse(raw);
  var email = mfaEmail_(entry.user);
  if (!email) return mfaError_('Akses ditolak.');
  if (cache.get('mfacool:' + entry.user)) return mfaError_('Tunggu 1 menit sebelum meminta kode baru.');
  mfaKirim_(String(body.challenge), entry, email);
  return mfaJson_({ ok: true, data: { maskedEmail: mfaSamarkan_(email) } });
}

/** Jumlah RSVP tidak boleh melebihi pax tamu di sheet, walau ?pax= di URL diubah. */
function mfaBatasiPax_(e, body) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book && book.getSheetByName('Tamu');
  if (!sheet) return e;
  var rows = sheet.getDataRange().getValues();
  var head = rows.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  var iNama = head.indexOf('nama'), iKode = head.indexOf('kode'),
      iMax = head.indexOf('maks tamu'), iPax = head.indexOf('max pax');
  var kode = String(body.k || '').trim().toUpperCase();
  var nama = String(body.nama || '').trim().toLowerCase();
  var cap = 0;
  rows.forEach(function (r) {
    var cocok = kode ? String(r[iKode]).trim().toUpperCase() === kode
                     : String(r[iNama]).trim().toLowerCase() === nama;
    if (!cocok) return;
    var pax = iPax < 0 ? 0 : Number(r[iPax]) || 0;
    cap = Math.max(cap, pax > 1 ? pax : Number(r[iMax]) || pax || 1);
  });
  if (!cap || !(Number(body.jumlah) > cap)) return e;
  body.jumlah = cap;
  return { parameter: e.parameter, postData: { type: e.postData.type, contents: JSON.stringify(body) } };
}

/** Apakah link ini masih milik tamu yang ada di sheet Tamu? Kode diutamakan, lalu nama. */
function mfaTamuAda_(kode, nama) {
  var rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Tamu').getDataRange().getValues();
  var head = rows.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  var kolom = head.indexOf(kode ? 'kode' : 'nama');
  var rapi = function (v) { return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  var cari = rapi(kode || nama);
  return !!cari && rows.some(function (r) { return rapi(r[kolom]) === cari; });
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
