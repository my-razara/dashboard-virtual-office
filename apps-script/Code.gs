/**
 * Virtual Office — backend Google Apps Script
 * Pasang di spreadsheet KHUSUS Virtual Office (bukan spreadsheet Prospek / Finance).
 * Login memakai akun aplikasi Prospek: token dicek ke server Prospek (voWho).
 * Klien baru masuk otomatis dari Prospek begitu DEAL (sudah bayar DP / lunas) dengan layanan Sewa Virtual Office
 * atau paket yang termasuk VO. Data lama bisa di-import dari Excel; klien lain bisa diinput manual.
 *
 * Deploy: Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Update berikutnya: Deploy → Manage deployments → Edit → Version: New version (URL tetap).
 */

// URL Web App aplikasi Prospek (yang berakhiran /exec) — untuk cek login & mengambil klien VO
const PROSPEK_API = 'https://script.google.com/macros/s/AKfycby80Xr7c6ia8q3aZcwWaJ0k2AmQ91hZjnDsQb4ICSZGAe3qvMR8HwylyE8oC1xnFInlfQ/exec';

const SH = { klien: 'Klien', surat: 'Surat', booking: 'Booking', tagihan: 'Tagihan', set: 'Pengaturan' };
const F = {
  klien: [['id', 'ID'], ['perusahaan', 'Perusahaan'], ['nama', 'Nama Kontak'], ['wa', 'WhatsApp'], ['email', 'Email'],
    ['lokasi', 'Lokasi'], ['paket', 'Paket'], ['mulai', 'Mulai Sewa'], ['lama', 'Lama (bulan)'], ['habis', 'Habis Sewa'],
    ['status', 'Status'], ['harga', 'Harga Perpanjangan'], ['ppn', 'PPN 11%'], ['catatan', 'Catatan'], ['sumber', 'Sumber'], ['proId', 'ID Prospek'], ['proInfo', 'Info Prospek'],
    ['npwp', 'NPWP'], ['jabatan', 'Jabatan Perwakilan'], ['skd', 'No. Surat Domisili'], ['skdTgl', 'Tanggal Kontrak'], ['skdRiw', 'Riwayat No. Domisili'], ['kode', 'Kode Cek Keaslian'],
    ['dibuat', 'Dibuat'], ['diubah', 'Diubah'], ['oleh', 'Oleh']],
  surat: [['id', 'ID'], ['klien', 'ID Klien'], ['tgl', 'Tanggal Datang'], ['jenis', 'Jenis'], ['dari', 'Pengirim'], ['ket', 'Keterangan'],
    ['penting', 'Penting'], ['foto', 'Foto'], ['status', 'Status'], ['selesai', 'Tanggal Selesai'], ['cara', 'Diambil / Diteruskan'],
    ['wa', 'WA Terkirim'], ['oleh', 'Dicatat Oleh']],
  booking: [['id', 'ID'], ['lokasi', 'Lokasi'], ['ruang', 'Ruang'], ['tgl', 'Tanggal'], ['mulai', 'Jam Mulai'], ['selesai', 'Jam Selesai'],
    ['klien', 'ID Klien'], ['tamu', 'Nama Tamu'], ['waTamu', 'WA Tamu'], ['orang', 'Jumlah Orang'], ['jamGratis', 'Jam Gratis'],
    ['biaya', 'Biaya'], ['bayar', 'Pembayaran'], ['ket', 'Keterangan'], ['oleh', 'Dicatat Oleh']],
  tagihan: [['id', 'ID'], ['klien', 'ID Klien'], ['tgl', 'Tanggal'], ['jt', 'Jatuh Tempo'], ['ket', 'Keterangan'], ['bulan', 'Perpanjangan (bulan)'],
    ['nominal', 'Nominal'], ['lunas', 'Tanggal Lunas'], ['oleh', 'Dicatat Oleh'],
    ['dari', 'Periode Mulai'], ['auto', 'Dibuat Otomatis'], ['terap', 'Sewa Sudah Diperpanjang']]
};
const NUM = { harga: 1, lama: 1, orang: 1, jamGratis: 1, biaya: 1, nominal: 1, bulan: 1 };
const TXT = { dari: 1, npwp: 1, skd: 1, skdRiw: 1, skdTgl: 1, kode: 1, mulai: 1, habis: 1, tgl: 1, jt: 1, lunas: 1, selesai: 1, wa: 1, waTamu: 1, dibuat: 1, diubah: 1 };
const KIND = ['klien', 'surat', 'booking', 'tagihan'];

const WA_PANJANG_LAMA = 'Halo Bapak/Ibu {nama}, masa sewa Virtual Office {perusahaan} di {lokasi} akan berakhir pada {tgl_habis} ({sisa}). Supaya alamat domisili tetap aktif, silakan konfirmasi perpanjangannya ya. Terima kasih 🙏';
const WA_PANJANG = 'Selamat {salam},\nSehubungan dengan berakhirnya sewa Virtual Office\n\n{perusahaan}\nJatuh Tempo    : {tgl_habis}\nJumlah             : {jumlah}\nPPN 11%          : {ppn}\nTotal                : {total}\n\nPerpanjangan Virtual Office\nDapat di Transfer ke Bank Berikut :\nBCA - 217.047.1469\nMandiri - 101.00.1185.2827\nPT. VORENT OFFICE INDONESIA\n\nAtas perhatiannya terimakasih\nVorent Office';
const WA_SURAT = 'Halo Bapak/Ibu {nama}, ada {jenis} untuk {perusahaan} dari {pengirim} yang masuk tanggal {tgl}. Mau diambil langsung, atau kami scan/kirimkan? Terima kasih 🙏';
const FAS_LAMA = '- Alamat administrasi klien\n- Penerimaan surat klien\n- Surat keterangan domisili';
const FAS_DEF = '- Alamat Administrasi Klien\n- Penerimaan Surat Klien\n- Surat Keterangan Domisili';   // Basic
const FAS_SILVER = FAS_DEF + '\n- Pelayanan Resepsionis\n- Pantry - Coffee & Tea\n- Proyektor\n- 6 Jam Penggunaan Ruang Meeting/Bulan';
const fasDef_ = n => /silver/i.test(String(n || '')) ? FAS_SILVER : FAS_DEF;
const DEF_SET = {
  lokasi: [{ id: 'L1', n: 'Plaza Aminta', kota: 'Jakarta Selatan', alamat: '', aktif: true,
    ruang: [{ id: 'R1', n: 'Kecil', kap: 4, harga: 0 }, { id: 'R2', n: 'Sedang', kap: 6, harga: 0 }, { id: 'R3', n: 'Besar', kap: 8, harga: 0 }] }],
  paket: [{ n: 'Basic', jam: 0, fas: FAS_DEF }, { n: 'Silver', jam: 6, fas: FAS_SILVER }],
  jam: { buka: '08:00', tutup: '18:00' },
  ingat: 30,
  wa: { panjang: WA_PANJANG, surat: WA_SURAT },
  kop: { nama: 'PT. Vorent Office Indonesia', singkat: 'Vorent Office', propinsi: 'Jakarta Selatan', situs: 'www.vorentoffice.co.id',
    alamat: 'Plaza Aminta Lantai 5/504\nJl TB Simatupang Kav.10 - Pondok Pinang\nKebayoran Lama - Jakarta Selatan 12310',
    email: 'vorentoffice@gmail.com', telp: '021-7511922', kota: 'Jakarta',
    bank: 'BCA | 217-047-1469\nMandiri | 101-00-1185282-7', bankNama: 'PT Vorent Office Indonesia' },
  ttd: { nama: 'Heru Prabowo', jabatan: 'Direktur Utama', img: '' },
  skd: { last: 0, format: '{no}/{bln}/BSC/VOI/{thn}' },
  syarat: '',
  auto: { on: true, bulan: 12 }
};

// QR "cek keaslian" di kontrak mengarah ke alamat web app ini (…/exec?k=KODE), jadi link-nya acak & tanpa nama akun GitHub
function doGet(e) {
  const k = e && e.parameter && e.parameter.k;
  if (!k) return ContentService.createTextOutput('Virtual Office API aktif');
  let x; try { x = cek(k); } catch (err) { x = { ok: false, err: 1 }; }
  return HtmlService.createHtmlOutput(cekHtml_(x)).setTitle('Cek Keaslian Dokumen')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
const LOGO_ = 'data:image/png;base64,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';
function cekHtml_(x) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const B = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const d = v => v ? (+String(v).slice(8, 10)) + ' ' + B[+String(v).slice(5, 7) - 1] + ' ' + String(v).slice(0, 4) : '–';
  let body;
  if (x && x.err) body = '<div class="st bad">✕ Gagal memeriksa</div><p>Server sedang sibuk. Coba lagi beberapa saat.</p>';
  else if (!x || !x.ok) body = '<div class="st bad">✕ Dokumen tidak terdaftar</div><p>Kode ini tidak ada di sistem kami. Dokumen mungkin bukan asli — hubungi Vorent Office untuk konfirmasi.</p>';
  else {
    const st = x.status === 'aktif' ? '<div class="st ok">✓ Dokumen asli · sewa masih berlaku</div>' : x.status === 'berakhir' ? '<div class="st w">✓ Dokumen asli · masa sewa sudah berakhir</div>' : '<div class="st bad">✓ Dokumen asli · layanan sudah dihentikan</div>';
    body = st + '<div class="kv"><span>Perusahaan</span><b>' + esc(x.perusahaan) + '</b>' + (x.skd ? '<span>No. surat domisili</span><b>' + esc(x.skd) + '</b>' : '') +
      '<span>Lokasi</span><b>' + esc(x.lokasi) + '</b><span>Paket</span><b>' + esc(x.paket || '–') + '</b><span>Mulai</span><b>' + d(x.mulai) + '</b><span>Berakhir</span><b>' + d(x.habis) + '</b></div>' +
      '<p>Diterbitkan oleh ' + esc(x.penerbit) + '. Data dicek langsung dari sistem pada ' + d(x.cek) + '.</p>';
  }
  return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="robots" content="noindex"><style>' +
    ':root{--bg:#F4F5F8;--panel:#fff;--ink:#0E1525;--ink-2:#4A5468;--ink-3:#8A93A6;--line:#E7EAF0;--ok:#0E8A4F;--ok-soft:#E7F6EE;--bad:#C2271B;--bad-soft:#FEECEB;--warn:#B25E03;--warn-soft:#FFF4E2}' +
    '@media (prefers-color-scheme:dark){:root{--bg:#0B1020;--panel:#141A2C;--ink:#E8ECF5;--ink-2:#A5AEC2;--ink-3:#6E7890;--line:#252E45;--ok:#5EE0AE;--ok-soft:rgba(52,211,153,.13);--bad:#FCA5A5;--bad-soft:rgba(248,113,113,.14);--warn:#F8C77A;--warn-soft:rgba(245,180,84,.14)}}' +
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.card{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:24px;max-width:440px;width:100%}.logo{display:block;height:44px;margin:0 auto 14px;background:#fff;border-radius:8px;padding:4px 8px}' +
    '.st{display:flex;gap:10px;align-items:center;border-radius:12px;padding:12px 14px;font-weight:800;font-size:16px;margin-bottom:16px}.st.ok{background:var(--ok-soft);color:var(--ok)}.st.bad{background:var(--bad-soft);color:var(--bad)}.st.w{background:var(--warn-soft);color:var(--warn)}' +
    '.kv{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;font-size:14px}.kv span{color:var(--ink-3)}.kv b{text-align:right;font-weight:650}p{color:var(--ink-2);font-size:13px;line-height:1.5;margin:14px 0 0}' +
    '</style></head><body><div class="card"><img class="logo" src="' + LOGO_ + '" alt="Vorent Office">' + body + '</div></body></html>';
}

function doPost(e) {
  let out;
  try {
    const q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = { ok: true, data: route_(q) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(q) {
  if (q.action === 'version') return ver_();
  ensure_();
  switch (q.action) {
    case 'getAll': return getAll(q.token, q.sync);
    case 'save': return save(q.token, q.kind, q.rec);
    case 'del': return del(q.token, q.kind, q.id);
    case 'perpanjang': return perpanjang(q.token, q.id, q.bulan, q.nominal, q.jt, q.ket);
    case 'saveSettings': return saveSettings(q.token, q.settings);
    case 'upload': return upload(q.token, q.name, q.mime, q.data);
    case 'kontrak': return kontrak(q.token, q.id, q.rec || {});
    case 'cek': return cek(q.k);
    case 'importKlien': return importKlien(q.token, q.rows);
  }
  throw new Error('UNKNOWN');
}

/* ---------------- dasar ---------------- */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function norm_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
function ver_() { return PropertiesService.getScriptProperties().getProperty('VER') || '0'; }
function bump_() { const v = String(Date.now()); PropertiesService.getScriptProperties().setProperty('VER', v); return v; }
function uid_() { return Utilities.getUuid().slice(0, 8) + Date.now().toString(36); }
function tz_() { return ss_().getSpreadsheetTimeZone() || 'Asia/Jakarta'; }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
const isD_ = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isT_ = s => /^\d{2}:\d{2}$/.test(String(s || ''));
const mins_ = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
function addMonths_(d, n) {   // tanggal + n bulan (tgl 31 → akhir bulan)
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)) - 1 + Number(n), dd = Number(d.slice(8, 10));
  const Y = y + Math.floor(m / 12), M = ((m % 12) + 12) % 12, last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return Y + '-' + ('0' + (M + 1)).slice(-2) + '-' + ('0' + Math.min(dd, last)).slice(-2);
}
function addDays_(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
// masa sewa: mulai 1 Jan, 12 bulan → habis 31 Des
const habisOf_ = (mulai, lama) => isD_(mulai) && Number(lama) > 0 ? addDays_(addMonths_(mulai, lama), -1) : '';

function ensure_() {
  const props = PropertiesService.getScriptProperties();
  const sig = 'v1|' + Object.keys(F).map(k => F[k].map(f => f[0]).join(',')).join('|');
  if (props.getProperty('SIG') === sig) return;
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const ss = ss_();
    Object.keys(F).forEach(k => {
      let sh = ss.getSheetByName(SH[k]);
      if (!sh) sh = ss.insertSheet(SH[k]);
      const head = F[k].map(f => f[1]);
      const nc = sh.getLastColumn();
      const cur = nc ? sh.getRange(1, 1, 1, nc).getValues()[0].map(String) : [];
      // tambah kolom yang belum ada (kolom lama & urutan dibiarkan)
      const miss = head.filter(h => cur.indexOf(h) < 0);
      if (miss.length) {
        const start = cur.filter(String).length ? cur.length + 1 : 1;
        const list = start === 1 ? head : miss;
        if (sh.getMaxColumns() < start - 1 + list.length) sh.insertColumnsAfter(sh.getMaxColumns(), start - 1 + list.length - sh.getMaxColumns());
        sh.getRange(1, start, 1, list.length).setValues([list]).setFontWeight('bold');
      }
      sh.setFrozenRows(1);
    });
    let s = ss.getSheetByName(SH.set);
    if (!s) { s = ss.insertSheet(SH.set); writeSet_(s, DEF_SET); }
    const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
    if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
    props.setProperty('SIG', sig);
  } finally { lock.releaseLock(); }
}

// baca sheet → array objek, kolom dicari dari judul (aman kalau urutan kolom diubah)
function read_(k) {
  const sh = ss_().getSheetByName(SH[k]);
  if (!sh) return [];
  const last = sh.getLastRow(), nc = sh.getLastColumn();
  if (last < 2) return [];
  const tz = tz_();
  const head = sh.getRange(1, 1, 1, nc).getValues()[0].map(String);
  const idx = F[k].map(f => head.indexOf(f[1]));
  return sh.getRange(2, 1, last - 1, nc).getValues().map((r, i) => {
    const o = { _row: i + 2 };
    F[k].forEach((f, j) => {
      let v = idx[j] >= 0 ? r[idx[j]] : '';
      if (v instanceof Date) v = Utilities.formatDate(v, tz, ['mulai', 'selesai'].indexOf(f[0]) >= 0 && k === 'booking' ? 'HH:mm' : (['dibuat', 'diubah'].indexOf(f[0]) >= 0 ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd'));
      if (NUM[f[0]]) v = Number(v) || 0; else v = v == null ? '' : String(v);
      o[f[0]] = v;
    });
    return o;
  }).filter(o => o.id);
}

function write_(k, o, row) {
  const sh = ss_().getSheetByName(SH[k]), nc = sh.getLastColumn();
  const head = sh.getRange(1, 1, 1, nc).getValues()[0].map(String);
  const r = row || sh.getLastRow() + 1;
  const cur = row ? sh.getRange(r, 1, 1, nc).getValues()[0] : new Array(nc).fill('');
  F[k].forEach(f => { const i = head.indexOf(f[1]); if (i >= 0 && o[f[0]] !== undefined) cur[i] = o[f[0]]; });
  // kolom tanggal/jam/nomor disimpan sebagai teks agar tidak diubah format oleh Sheets
  F[k].forEach(f => { if (TXT[f[0]] || (k === 'booking' && (f[0] === 'mulai' || f[0] === 'selesai'))) { const i = head.indexOf(f[1]); if (i >= 0) sh.getRange(r, i + 1).setNumberFormat('@'); } });
  sh.getRange(r, 1, 1, nc).setValues([cur]);
  return r;
}

function readSet_() {
  const sh = ss_().getSheetByName(SH.set), o = JSON.parse(JSON.stringify(DEF_SET));
  if (!sh || sh.getLastRow() < 2) return o;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => {
    const k = String(r[0]).trim();
    if (!(k in o)) return;
    try {
      const v = JSON.parse(r[1]);
      if (Array.isArray(o[k])) { if (Array.isArray(v) && v.length) o[k] = v; }
      else if (o[k] && typeof o[k] === 'object') { if (v && typeof v === 'object') o[k] = Object.assign(o[k], v); }
      else if (typeof v === typeof o[k]) o[k] = v;
    } catch (e) {}
  });
  if (o.wa && o.wa.panjang === WA_PANJANG_LAMA) o.wa.panjang = WA_PANJANG;
  // fasilitas paket bawaan lama / kosong → daftar fasilitas sesuai paket (Basic / Silver)
  (o.paket || []).forEach(p => { if (p.fas == null || p.fas === FAS_LAMA || p.fas === FAS_LAMA + '\n- Ruang meeting 6 jam / bulan' || p.fas === '') p.fas = fasDef_(p.n); });   // template bawaan lama → format baru
  return o;
}

function writeSet_(sh, s) {
  const keys = Object.keys(DEF_SET);
  sh.clearContents();
  sh.getRange(1, 1, keys.length + 1, 2).setValues([['Kunci', 'Nilai (jangan diubah manual, ubah lewat aplikasi)']].concat(keys.map(k => [k, JSON.stringify(s[k] == null ? DEF_SET[k] : s[k])])));
  sh.getRange(1, 1, 1, 2).setFontWeight('bold');
}

/* ---------------- login (lewat Prospek) ---------------- */
function tokKey_(token) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)).slice(0, 40);
}
// siapa pengguna ini & aksesnya (dicek ke Prospek, disimpan sementara 10 menit supaya cepat)
function who_(token) {
  if (!token) throw new Error('AUTH');
  const c = CacheService.getScriptCache(), key = 'W_' + tokKey_(token);
  const hit = c.get(key);
  if (hit) return JSON.parse(hit);
  const j = prospek_('voWho', token, {});
  c.put(key, JSON.stringify(j), 600);   // akses yang dicabut berlaku paling lama 10 menit
  return j;
}

function prospek_(action, token, extra) {
  const res = UrlFetchApp.fetch(PROSPEK_API, {
    method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify(Object.assign({ action: action, token: token }, extra || {}))
  });
  let j;
  try { j = JSON.parse(res.getContentText()); } catch (e) { throw new Error('Server Prospek tidak bisa dihubungi'); }
  if (!j.ok) {
    if (['AUTH', 'NOVO'].indexOf(j.error) >= 0) throw new Error(j.error);
    if (j.error === 'UNKNOWN') throw new Error('PROLAMA');
    throw new Error(j.error || 'Gagal menghubungi Prospek');
  }
  return j.data;
}

function writer_(u) { if (u.vo !== 'kelola') throw new Error('Akun ini hanya bisa melihat data Virtual Office'); }

/* ---------------- klien otomatis dari Prospek (saat deal) ---------------- */
function sync_(token, force) {
  const c = CacheService.getScriptCache();
  if (!force && c.get('SYNC')) return 0;
  let list;
  try { list = prospek_('voClients', token, {}); } catch (e) { if (e.message === 'AUTH' || e.message === 'NOVO') throw e; return 0; }
  c.put('SYNC', '1', 120);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const all = read_('klien'), have = {}, byName = {};
    all.forEach(k => { if (k.proId) have[k.proId] = k; else byName[norm_(k.perusahaan || k.nama)] = k; });
    const set = readSet_(), lok = set.lokasi || [], pk = (set.paket || []).map(p => p.n);
    const baru = []; let n = 0;
    list.forEach(p => {
      if (!p.id) return;
      const info = [p.layanan, p.paket, p.brand, p.pic ? 'PIC ' + p.pic : '', p.tglLunas ? 'lunas ' + p.tglLunas : (p.tglDp ? 'DP ' + p.tglDp : '')].filter(String).join(' · ');
      if (have[p.id]) {   // sudah terhubung → perbarui info pembayaran (DP → lunas) dari Prospek
        const k = have[p.id];
        if (k.proInfo !== info) { write_('klien', { proInfo: info }, k._row); n++; }
        return;
      }
      const ada = byName[norm_(p.perusahaan || p.nama)];
      if (ada) {   // sudah ada (mis. dari import Excel / input manual) → cukup dihubungkan, isi yang masih kosong
        const o = { proId: p.id, proInfo: info, diubah: now_() };
        if (!ada.wa && p.wa) o.wa = p.wa; if (!ada.email && p.email) o.email = p.email; if (!ada.nama && p.nama) o.nama = p.nama;
        if (!Number(ada.harga) && Number(p.harga)) { o.harga = Number(p.harga); o.ppn = p.ppn || 'ya'; }
        write_('klien', o, ada._row); delete byName[norm_(p.perusahaan || p.nama)]; n++; return;
      }
      const vo = norm_(p.vo), L = lok.find(l => vo && (norm_(l.n) === vo || vo.indexOf(norm_(l.n)) >= 0 || norm_(l.n).indexOf(vo) >= 0)) || lok[0] || {};
      const paket = pk.find(x => norm_(x) === norm_(p.paketVo)) || pk.find(x => norm_(x) === norm_(p.paket)) || p.paketVo || '';
      const t = now_();
      baru.push({
        id: uid_(), perusahaan: p.perusahaan || p.nama || '', nama: p.nama || '', wa: p.wa || '', email: p.email || '',
        lokasi: L.id || '', paket: paket, harga: Number(p.harga) || '', ppn: p.ppn || 'ya', mulai: '', lama: '', habis: '', status: 'baru',
        catatan: '', sumber: 'prospek', proId: p.id, proInfo: info, dibuat: t, diubah: t, oleh: 'Prospek'
      });
    });
    appendMany_('klien', baru);
    if (baru.length || n) bump_();
    return baru.length;
  } finally { lock.releaseLock(); }
}

/* ---------------- tagihan perpanjangan otomatis ---------------- */
// klien yang masa sewanya mau habis (≤ "ingat" hari) atau baru lewat ≤ 30 hari dibuatkan tagihan perpanjangan,
// sekali per periode. Saat tagihan itu ditandai lunas, masa sewa otomatis maju.
function autoTagih_(force) {
  const set = readSet_(), au = set.auto || {};
  if (au.on === false) return 0;
  const c = CacheService.getScriptCache();
  if (!force && c.get('AUTOT')) return 0;
  c.put('AUTOT', '1', 600);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const t = today_(), ingat = Number(set.ingat) || 30, n = Math.round(Number(au.bulan) || 12);
    const ada = {}, buka = {};
    read_('tagihan').forEach(x => { if (x.dari) ada[x.klien + '|' + x.dari] = 1; if (!x.lunas && (Number(x.bulan) > 0 || /perpanjang/i.test(x.ket))) buka[x.klien] = 1; });
    const list = [];
    read_('klien').forEach(k => {
      if (k.status === 'berhenti' || !isD_(k.habis)) return;
      const sisa = Math.round((new Date(k.habis + 'T00:00:00Z') - new Date(t + 'T00:00:00Z')) / 864e5);
      if (sisa > ingat || sisa < -30) return;
      const dari = addDays_(k.habis, 1);
      if (ada[k.id + '|' + dari] || buka[k.id]) return;   // sudah ada tagihan periode ini / tagihan perpanjangan yang belum lunas
      const h = Number(k.harga) || 0, total = h ? h + (k.ppn === 'tidak' ? 0 : Math.round(h * 0.11)) : 0;
      const sampai = addDays_(addMonths_(dari, n), -1), lbl = n % 12 === 0 ? (n / 12) + ' tahun' : n + ' bulan';
      list.push({ id: uid_(), klien: k.id, tgl: t, jt: k.habis, ket: 'Perpanjangan ' + lbl + ' (' + dari + ' s.d. ' + sampai + ')' + (h ? '' : ' — harga belum diisi'),
        bulan: n, nominal: total, lunas: '', oleh: 'Otomatis', dari: dari, auto: 'ya', terap: '' });
    });
    appendMany_('tagihan', list);
    if (list.length) bump_();
    return list.length;
  } finally { lock.releaseLock(); }
}

// tagihan perpanjangan yang baru lunas → majukan masa sewa klien (sekali saja)
function terapLunas_(o, cur, u) {
  if (!o.lunas || (cur && cur.lunas) || !(Number(o.bulan) > 0) || o.terap === 'ya' || !o.klien) return '';
  const k = read_('klien').find(x => x.id === o.klien);
  if (!k || !isD_(k.habis)) return '';
  const dari = addDays_(k.habis, 1);
  if (o.dari && o.dari !== dari) return '';
  const n = Math.round(Number(o.bulan)), habis = addDays_(addMonths_(dari, n), -1);
  write_('klien', { habis: habis, lama: (Number(k.lama) || 0) + n, status: 'aktif', diubah: now_(), oleh: u.name }, k._row);
  o.terap = 'ya'; o.dari = dari;
  return habis;
}

/* ---------------- API ---------------- */
function getAll(token, force) {
  const u = who_(token);
  let baru = 0, syncErr = '';
  try { baru = sync_(token, !!force); } catch (e) { if (e.message === 'AUTH' || e.message === 'NOVO') throw e; syncErr = e.message; }
  let auto = 0;
  try { auto = autoTagih_(!!force); } catch (e) {}
  const out = { user: u, settings: readSet_(), ver: ver_(), baru: baru, syncErr: syncErr, auto: auto };
  KIND.forEach(k => { out[k] = read_(k).map(o => { delete o._row; return o; }); });
  return out;
}

function clean_(kind, r, set, u) {
  const o = {};
  F[kind].forEach(f => { if (r[f[0]] !== undefined) o[f[0]] = NUM[f[0]] ? (Number(r[f[0]]) || 0) : String(r[f[0]] == null ? '' : r[f[0]]).trim().slice(0, 1000); });
  if (kind === 'klien') {
    if (!o.perusahaan && !o.nama) throw new Error('Nama perusahaan / klien wajib diisi');
    if (o.mulai && !isD_(o.mulai)) throw new Error('Tanggal mulai tidak valid');
    if (o.lama && (o.lama < 1 || o.lama > 120)) throw new Error('Lama sewa 1–120 bulan');
    if (o.status && ['baru', 'aktif', 'berhenti'].indexOf(o.status) < 0) o.status = 'aktif';
    if (o.ppn !== undefined) o.ppn = o.ppn === 'tidak' ? 'tidak' : 'ya';
    if (o.harga !== undefined) o.harga = Math.max(0, Math.round(o.harga));
  }
  if (kind === 'surat') {
    if (!o.klien) throw new Error('Pilih klien');
    if (!isD_(o.tgl)) throw new Error('Tanggal datang wajib diisi');
    if (o.status && ['menunggu', 'diambil', 'diteruskan'].indexOf(o.status) < 0) o.status = 'menunggu';
  }
  if (kind === 'booking') {
    if (!isD_(o.tgl)) throw new Error('Tanggal wajib diisi');
    if (!isT_(o.mulai) || !isT_(o.selesai) || mins_(o.selesai) <= mins_(o.mulai)) throw new Error('Jam selesai harus setelah jam mulai');
    if (!o.klien && !o.tamu) throw new Error('Pilih klien atau isi nama tamu');
    const L = (set.lokasi || []).find(l => l.id === o.lokasi);
    if (!L) throw new Error('Lokasi tidak ditemukan');
    if (!(L.ruang || []).some(x => x.id === o.ruang)) throw new Error('Ruang tidak ditemukan');
  }
  if (kind === 'tagihan') {
    if (!o.klien) throw new Error('Pilih klien');
    if (!isD_(o.tgl)) throw new Error('Tanggal wajib diisi');
    if (o.lunas && !isD_(o.lunas)) throw new Error('Tanggal lunas tidak valid');
  }
  o.oleh = u.name;
  return o;
}

// jatah gratis & biaya booking dihitung di server (sumber kebenaran)
function hitungBooking_(o, all, set) {
  const L = set.lokasi.find(l => l.id === o.lokasi), R = L.ruang.find(x => x.id === o.ruang);
  const dur = (mins_(o.selesai) - mins_(o.mulai)) / 60;
  let gratis = 0;
  if (o.klien) {
    const k = read_('klien').find(x => x.id === o.klien);
    const P = k && (set.paket || []).find(p => norm_(p.n) === norm_(k.paket));
    const jatah = P ? Number(P.jam) || 0 : 0;
    if (jatah > 0) {
      const ym = o.tgl.slice(0, 7);
      const used = all.filter(b => b.klien === o.klien && b.id !== o.id && String(b.tgl).slice(0, 7) === ym).reduce((s, b) => s + (Number(b.jamGratis) || 0), 0);
      gratis = Math.max(0, Math.min(dur, jatah - used));
    }
  }
  o.jamGratis = Math.round(gratis * 100) / 100;
  o.biaya = Math.round((dur - gratis) * (Number(R.harga) || 0));
  return o;
}

function save(token, kind, rec) {
  const u = who_(token); writer_(u);
  if (KIND.indexOf(kind) < 0) throw new Error('UNKNOWN');
  const set = readSet_(), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = read_(kind), cur = rec.id ? all.find(x => x.id === rec.id) : null;
    if (rec.id && !cur) throw new Error('Data sudah dihapus orang lain. Muat ulang.');
    const base = cur ? Object.assign({}, cur) : {}; delete base._row;
    const o = clean_(kind, Object.assign(base, rec), set, u);
    o.id = cur ? cur.id : uid_();
    if (kind === 'klien') {
      if (!cur) { o.sumber = 'manual'; o.dibuat = now_(); o.proId = ''; o.proInfo = ''; }
      else { delete o.proId; delete o.proInfo; delete o.sumber; delete o.dibuat; }
      o.kode = cur ? cur.kode : ''; o.skd = cur ? cur.skd : ''; o.skdTgl = cur ? cur.skdTgl : ''; o.skdRiw = cur ? cur.skdRiw : '';
      const mulai = o.mulai !== undefined ? o.mulai : (cur && cur.mulai), lama = o.lama !== undefined ? o.lama : (cur && cur.lama);
      // habis sewa ikut hitungan mulai + lama, kecuali diisi manual (rec.habisManual)
      if (rec.habisManual && isD_(rec.habis)) o.habis = rec.habis;
      else if (cur && isD_(cur.habis) && String(mulai || '') === String(cur.mulai || '') && Number(lama || 0) === Number(cur.lama || 0)) o.habis = cur.habis;   // tanggal tidak diubah → habis tetap
      else o.habis = habisOf_(mulai, lama);
      if (o.habis && (!o.status || o.status === 'baru')) o.status = 'aktif';
      if (!o.status) o.status = o.habis ? 'aktif' : 'baru';
      o.diubah = now_();
    }
    if (kind === 'surat' && !o.status) o.status = 'menunggu';
    if (kind === 'booking') {
      const bentrok = all.find(b => b.id !== o.id && b.lokasi === o.lokasi && b.ruang === o.ruang && b.tgl === o.tgl &&
        mins_(b.mulai) < mins_(o.selesai) && mins_(o.mulai) < mins_(b.selesai));
      if (bentrok) throw new Error('Ruang sudah dibooking ' + bentrok.mulai + '–' + bentrok.selesai + '. Pilih jam atau ruang lain.');
      hitungBooking_(o, all, set);
      if (rec.biayaManual && rec.biaya !== '' && rec.biaya != null) o.biaya = Math.max(0, Number(rec.biaya) || 0);
    }
    let panjang = '';
    if (kind === 'tagihan') { if (cur) { o.auto = cur.auto; if (cur.terap === 'ya') o.terap = 'ya'; } else { o.auto = ''; if (o.terap !== 'ya') o.terap = ''; } panjang = terapLunas_(o, cur, u); }
    write_(kind, o, cur ? cur._row : null);
    bump_();
    const out = read_(kind).find(x => x.id === o.id); delete out._row;
    return { rec: out, ver: ver_(), panjang: panjang };
  } finally { lock.releaseLock(); }
}

function del(token, kind, id) {
  const u = who_(token); writer_(u);
  if (KIND.indexOf(kind) < 0) throw new Error('UNKNOWN');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const cur = read_(kind).find(x => x.id === id);
    if (!cur) return { ver: ver_() };
    if (kind === 'klien') {
      if (cur.proId) throw new Error('Klien dari Prospek tidak bisa dihapus (akan masuk lagi otomatis). Ubah statusnya jadi Berhenti.');
      if (read_('surat').some(s => s.klien === id) || read_('booking').some(b => b.klien === id) || read_('tagihan').some(t => t.klien === id))
        throw new Error('Klien ini masih punya surat / booking / tagihan. Ubah statusnya jadi Berhenti saja.');
    }
    ss_().getSheetByName(SH[kind]).deleteRow(cur._row);
    bump_();
    return { ver: ver_() };
  } finally { lock.releaseLock(); }
}

// perpanjang sewa: tanggal habis maju n bulan + tagihan perpanjangan dibuat
function perpanjang(token, id, bulan, nominal, jt, ket) {
  const u = who_(token); writer_(u);
  const n = Math.round(Number(bulan) || 0);
  if (n < 1 || n > 60) throw new Error('Lama perpanjangan 1–60 bulan');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const k = read_('klien').find(x => x.id === id);
    if (!k) throw new Error('Klien tidak ditemukan');
    if (!isD_(k.habis)) throw new Error('Isi dulu tanggal mulai & lama sewa klien ini');
    const dari = addDays_(k.habis, 1), habis = addDays_(addMonths_(dari, n), -1);
    write_('klien', { habis: habis, lama: (Number(k.lama) || 0) + n, status: 'aktif', diubah: now_(), oleh: u.name }, k._row);
    const lbl = n % 12 === 0 ? (n / 12) + ' tahun' : n + ' bulan';
    const tg = { klien: id, jt: isD_(jt) ? jt : dari, ket: String(ket || ('Perpanjangan ' + lbl + ' (' + dari + ' s.d. ' + habis + ')')).slice(0, 300), bulan: n, dari: dari, terap: 'ya', oleh: u.name };
    const ex = read_('tagihan').find(x => x.klien === id && x.dari === dari && x.terap !== 'ya');
    if (ex) { if (Number(nominal) > 0) tg.nominal = Number(nominal); write_('tagihan', tg, ex._row); }   // pakai tagihan otomatis yang sudah ada
    else write_('tagihan', Object.assign(tg, { id: uid_(), tgl: today_(), nominal: Math.max(0, Number(nominal) || 0), lunas: '', auto: '' }));
    bump_();
    return { habis: habis, ver: ver_() };
  } finally { lock.releaseLock(); }
}

function saveSettings(token, s) {
  const u = who_(token); writer_(u);
  if (!s || typeof s !== 'object') throw new Error('Data pengaturan kosong');
  const cur = readSet_(), o = {};
  const lok = Array.isArray(s.lokasi) ? s.lokasi : cur.lokasi;
  o.lokasi = lok.filter(l => l && String(l.n || '').trim()).map((l, i) => ({
    id: String(l.id || ('L' + Date.now().toString(36) + i)), n: String(l.n).trim().slice(0, 80), kota: String(l.kota || '').trim().slice(0, 80),
    alamat: String(l.alamat || '').trim().slice(0, 300), aktif: l.aktif !== false,
    ruang: (Array.isArray(l.ruang) ? l.ruang : []).filter(r => r && String(r.n || '').trim()).map((r, j) => ({
      id: String(r.id || ('R' + Date.now().toString(36) + i + j)), n: String(r.n).trim().slice(0, 60), kap: Math.max(0, Math.round(Number(r.kap) || 0)), harga: Math.max(0, Math.round(Number(r.harga) || 0)) }))
  }));
  if (!o.lokasi.length) throw new Error('Minimal 1 lokasi');
  o.paket = (Array.isArray(s.paket) ? s.paket : cur.paket).filter(p => p && String(p.n || '').trim()).map(p => ({ n: String(p.n).trim().slice(0, 40), jam: Math.max(0, Number(p.jam) || 0), fas: String(p.fas == null ? fasDef_(p.n) : p.fas).slice(0, 1000) }));
  if (!o.paket.length) throw new Error('Minimal 1 paket');
  const j = s.jam || cur.jam;
  o.jam = { buka: isT_(j.buka) ? j.buka : '08:00', tutup: isT_(j.tutup) ? j.tutup : '18:00' };
  o.ingat = Math.min(120, Math.max(1, Math.round(Number(s.ingat) || cur.ingat || 30)));
  const w = s.wa || cur.wa;
  o.wa = { panjang: String(w.panjang || WA_PANJANG).slice(0, 1500), surat: String(w.surat || WA_SURAT).slice(0, 1500) };
  const kp = Object.assign({}, cur.kop, s.kop || {});
  o.kop = {}; Object.keys(DEF_SET.kop).forEach(k => { o.kop[k] = String(kp[k] == null ? '' : kp[k]).slice(0, 500); });
  const t = Object.assign({}, cur.ttd, s.ttd || {});
  const img = String(t.img || '');
  if (img && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(img)) throw new Error('Gambar tanda tangan tidak valid');
  if (img.length > 45000) throw new Error('Gambar tanda tangan terlalu besar');
  o.ttd = { nama: String(t.nama || '').slice(0, 80), jabatan: String(t.jabatan || '').slice(0, 80), img: img };
  const sk = Object.assign({}, cur.skd, s.skd || {});
  o.skd = { last: Math.max(0, Math.round(Number(sk.last) || 0)), format: String(sk.format || DEF_SET.skd.format).slice(0, 80) };
  o.syarat = String(s.syarat == null ? cur.syarat : s.syarat).slice(0, 45000);
  const au = Object.assign({}, cur.auto, s.auto || {});
  o.auto = { on: au.on !== false, bulan: Math.min(60, Math.max(1, Math.round(Number(au.bulan) || 12))) };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { writeSet_(ss_().getSheetByName(SH.set), o); bump_(); } finally { lock.releaseLock(); }
  return { settings: readSet_(), ver: ver_() };
}

// siapkan kontrak: kode cek keaslian (untuk QR) & nomor surat keterangan domisili
// nomor urut terbesar yang sudah dipakai (termasuk nomor dari data lama hasil import), mis. "01436/07/BSC/VOI/2025" → 1436
function skdMax_(list) {
  let m = 0;
  (list || read_('klien')).forEach(k => [k.skd].concat(String(k.skdRiw || '').split(',')).forEach(x => {
    const g = String(x || '').trim().match(/^\D*(\d+)/), n = g ? parseInt(g[1], 10) : 0;
    if (n > m && n < 1e7) m = n;
  }));
  return m;
}

function kontrak(token, id, r) {
  const u = who_(token); writer_(u);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const all = read_('klien'), k = all.find(x => x.id === id);
    if (!k) throw new Error('Klien tidak ditemukan');
    const set = readSet_(), o = { diubah: now_(), oleh: u.name };
    ['npwp', 'jabatan', 'nama', 'email', 'wa'].forEach(f => { if (r[f] !== undefined) o[f] = String(r[f] || '').trim().slice(0, 200); });
    const tgl = isD_(r.tgl) ? r.tgl : (r.skdBaru && k.skd ? today_() : (k.mulai || today_()));
    o.skdTgl = tgl;
    if (!k.kode) o.kode = Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase();
    if (!k.skd || r.skdBaru) {
      const no = Math.max(Number(set.skd.last) || 0, skdMax_(all)) + 1;   // lanjut dari nomor terbesar (setting / data lama)
      if (k.skd) o.skdRiw = [k.skdRiw, k.skd].filter(String).join(', ').slice(0, 1000);   // nomor periode sebelumnya disimpan
      const kp = /silver/i.test(String(k.paket || '')) ? 'SVR' : 'BSC';   // kode paket: Silver = SVR, Basic = BSC
      o.skd = String(set.skd.format || DEF_SET.skd.format).replace('{no}', ('0000' + no).slice(-5)).replace('{bln}', tgl.slice(5, 7)).replace('{thn}', tgl.slice(0, 4))
        .replace('{paket}', kp).replace(/\/(BSC|SVR)\//i, '/' + kp + '/');
      set.skd.last = no;
      writeSet_(ss_().getSheetByName(SH.set), set);
    }
    write_('klien', o, k._row);
    bump_();
    const out = read_('klien').find(x => x.id === id); delete out._row;
    return { rec: out, skdLast: set.skd.last, ver: ver_() };
  } finally { lock.releaseLock(); }
}

// halaman cek keaslian (QR di kontrak) — tanpa login, hanya data ringkas
function cek(kode) {
  const c = String(kode || '').trim().toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(c)) return { ok: false };
  const k = read_('klien').find(x => String(x.kode).toUpperCase() === c);
  if (!k) return { ok: false };
  const set = readSet_(), L = (set.lokasi || []).find(l => l.id === k.lokasi) || {};
  const t = today_(), st = k.status === 'berhenti' ? 'berhenti' : (k.habis && k.habis < t ? 'berakhir' : 'aktif');
  return { ok: true, perusahaan: k.perusahaan || k.nama, lokasi: L.n || '', alamat: L.alamat || '', paket: k.paket, mulai: k.mulai, habis: k.habis, skd: k.skd, status: st, penerbit: set.kop.nama, cek: t };
}

// import data klien lama dari Excel (sudah dipetakan & dibersihkan di aplikasi)
function importKlien(token, rows) {
  const u = who_(token); writer_(u);
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada data untuk di-import');
  if (rows.length > 2000) throw new Error('Maksimal 2000 baris sekali import');
  const set = readSet_(), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const have = {}, ada = {}; read_('klien').forEach(k => { ada[norm_(k.perusahaan || k.nama)] = k; });
    const lok = set.lokasi || [], t = now_(), list = []; let dup = 0, bad = 0, upd = 0;
    const isi = v => v !== '' && v != null && !(typeof v === 'number' && !v);
    rows.forEach(r => {
      let o;
      try { o = clean_('klien', Object.assign({}, r, { id: '' }), set, u); } catch (e) { bad++; return; }
      const key = norm_(o.perusahaan || o.nama);
      if (have[key]) { dup++; return; }
      have[key] = 1;
      const k = ada[key];
      if (k) {   // klien sudah ada (mis. masuk dari Prospek) → lengkapi kolom yang masih kosong saja
        const pt = {};
        ['nama', 'jabatan', 'wa', 'email', 'npwp', 'paket', 'catatan'].forEach(f => { if (!isi(k[f]) && isi(o[f])) pt[f] = o[f]; });
        if (!isi(k.skd) && r.skd) pt.skd = String(r.skd).slice(0, 60);
        if (!isi(k.harga) && isi(o.harga)) { pt.harga = o.harga; pt.ppn = o.ppn || 'ya'; }
        if (!isi(k.mulai) && !isi(k.habis)) {
          if (isi(o.mulai)) pt.mulai = o.mulai;
          if (isi(o.lama)) pt.lama = o.lama;
          const h = isD_(r.habis) ? r.habis : habisOf_(o.mulai, o.lama);
          if (h) { pt.habis = h; if (k.status === 'baru') pt.status = 'aktif'; }
        }
        if (r.status === 'berhenti' && k.status !== 'berhenti') pt.status = 'berhenti';
        if (Object.keys(pt).length) { pt.diubah = t; pt.oleh = u.name; write_('klien', pt, k._row); upd++; } else dup++;
        return;
      }
      const L = lok.find(l => l.id === o.lokasi) || lok.find(l => norm_(l.n) === norm_(r.lokasi)) || lok[0] || {};
      o.lokasi = L.id || '';
      o.id = uid_(); o.sumber = 'import'; o.proId = ''; o.proInfo = ''; o.kode = ''; o.skd = String(r.skd || '').slice(0, 60); o.skdTgl = '';
      o.habis = isD_(r.habis) ? r.habis : habisOf_(o.mulai, o.lama);
      o.status = r.status === 'berhenti' ? 'berhenti' : (o.habis ? 'aktif' : 'baru');
      if (o.ppn === undefined) o.ppn = 'ya';
      o.dibuat = t; o.diubah = t;
      list.push(o);
    });
    appendMany_('klien', list);
    const mx = skdMax_();   // nomor surat domisili dari data lama → nomor baru melanjutkan
    if (mx > (Number(set.skd.last) || 0)) { set.skd.last = mx; writeSet_(ss_().getSheetByName(SH.set), set); }
    if (list.length || upd) bump_();
    return { masuk: list.length, lengkap: upd, dobel: dup, gagal: bad, ver: ver_() };
  } finally { lock.releaseLock(); }
}

function appendMany_(k, list) {
  if (!list.length) return;
  const sh = ss_().getSheetByName(SH[k]), nc = sh.getLastColumn();
  const head = sh.getRange(1, 1, 1, nc).getValues()[0].map(String);
  const r0 = sh.getLastRow() + 1;
  F[k].forEach(f => { if (TXT[f[0]]) { const i = head.indexOf(f[1]); if (i >= 0) sh.getRange(r0, i + 1, list.length, 1).setNumberFormat('@'); } });
  sh.getRange(r0, 1, list.length, nc).setValues(list.map(o => { const r = new Array(nc).fill(''); F[k].forEach(f => { const i = head.indexOf(f[1]); if (i >= 0 && o[f[0]] !== undefined) r[i] = o[f[0]]; }); return r; }));
}

function upload(token, name, mime, data) {
  const u = who_(token); writer_(u);
  if (!/^image\/|^application\/pdf$/.test(String(mime || ''))) throw new Error('Hanya foto atau PDF');
  const bytes = Utilities.base64Decode(String(data || ''));
  if (bytes.length > 8 * 1024 * 1024) throw new Error('File terlalu besar (maks 8 MB)');
  const props = PropertiesService.getScriptProperties();
  let folder;
  try { folder = DriveApp.getFolderById(props.getProperty('FOLDER') || 'x'); } catch (e) {
    folder = DriveApp.createFolder('Virtual Office - Foto Surat'); props.setProperty('FOLDER', folder.getId());
  }
  const f = folder.createFile(Utilities.newBlob(bytes, mime, String(name || 'surat').slice(0, 80)));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { url: f.getUrl() };
}

// Jalankan sekali dari editor untuk memberi izin (Drive, UrlFetch) dan menyiapkan sheet
function setup() {
  ensure_();
  DriveApp.getRootFolder();
  UrlFetchApp.fetch(PROSPEK_API + '?ping=1', { muteHttpExceptions: true });   // izin cek login ke Prospek
  Logger.log('Siap. Sheet: ' + ss_().getSheets().map(s => s.getName()).join(', '));
}
