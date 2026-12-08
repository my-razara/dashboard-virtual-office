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

const SH = { klien: 'Klien', surat: 'Surat', booking: 'Booking', tagihan: 'Tagihan', kon: 'Kontrak', set: 'Pengaturan' };
const F = {
  klien: [['id', 'ID'], ['perusahaan', 'Perusahaan'], ['nama', 'Nama Kontak'], ['wa', 'WhatsApp'], ['email', 'Email'],
    ['lokasi', 'Lokasi'], ['paket', 'Paket'], ['mulai', 'Mulai Sewa'], ['lama', 'Lama (bulan)'], ['habis', 'Habis Sewa'],
    ['status', 'Status'], ['harga', 'Harga Perpanjangan'], ['ppn', 'PPN 11%'], ['catatan', 'Catatan'], ['sumber', 'Sumber'], ['proId', 'ID Prospek'], ['proInfo', 'Info Prospek'],
    ['npwp', 'NPWP'], ['jabatan', 'Jabatan Perwakilan'], ['skd', 'No. Surat Domisili'], ['skdTgl', 'Tanggal Kontrak'], ['skdRiw', 'Riwayat No. Domisili'], ['kode', 'Kode Cek Keaslian'],
    ['sc', 'Status Code'], ['agen', 'Nama Agen'], ['ktp', 'No. KTP'], ['alKtp', 'Alamat KTP'], ['kel', 'Kelurahan'], ['kec', 'Kecamatan'], ['kota', 'Kota/Kab KTP'], ['alKantor', 'Alamat Kantor'], ['ttdUrl', 'Kontrak TTD'],
    ['dibuat', 'Dibuat'], ['diubah', 'Diubah'], ['oleh', 'Oleh']],
  surat: [['id', 'ID'], ['klien', 'ID Klien'], ['tgl', 'Tanggal Datang'], ['jenis', 'Jenis'], ['dari', 'Pengirim'], ['ket', 'Keterangan'],
    ['penting', 'Penting'], ['foto', 'Foto'], ['status', 'Status'], ['selesai', 'Tanggal Selesai'], ['cara', 'Diambil / Diteruskan'],
    ['wa', 'WA Terkirim'], ['oleh', 'Dicatat Oleh'], ['jml', 'Jumlah']],
  booking: [['id', 'ID'], ['lokasi', 'Lokasi'], ['ruang', 'Ruang'], ['tgl', 'Tanggal'], ['mulai', 'Jam Mulai'], ['selesai', 'Jam Selesai'],
    ['klien', 'ID Klien'], ['tamu', 'Nama Tamu'], ['waTamu', 'WA Tamu'], ['orang', 'Jumlah Orang'], ['jamGratis', 'Jam Gratis'],
    ['biaya', 'Biaya'], ['bayar', 'Pembayaran'], ['ket', 'Keterangan'], ['oleh', 'Dicatat Oleh']],
  tagihan: [['id', 'ID'], ['klien', 'ID Klien'], ['tgl', 'Tanggal'], ['jt', 'Jatuh Tempo'], ['ket', 'Keterangan'], ['bulan', 'Perpanjangan (bulan)'],
    ['nominal', 'Nominal'], ['lunas', 'Tanggal Lunas'], ['oleh', 'Dicatat Oleh'],
    ['dari', 'Periode Mulai'], ['auto', 'Dibuat Otomatis'], ['terap', 'Sewa Sudah Diperpanjang'], ['pph', 'Potongan PPH'], ['bpot', 'Bukti Potong Diterima']],
  kon: [['id', 'ID'], ['klien', 'ID Klien'], ['pt', 'Perusahaan'], ['tgl', 'Tanggal Kontrak'], ['versi', 'Versi'], ['skd', 'No. Kontrak'], ['dibuat', 'Dibuat'], ['oleh', 'Dibuat Oleh'],
    ['urut', 'No Urut'], ['npwp', 'NPWP'], ['nama', 'Nama Klien'], ['jabatan', 'Jabatan'], ['email', 'Email'], ['wa', 'WhatsApp'], ['paket', 'Paket'], ['harga', 'Harga Sewa'],
    ['mulai', 'Tanggal Mulai'], ['habis', 'Tanggal Berakhir'], ['lama', 'Lama (bulan)'], ['sc', 'Status Code'], ['agen', 'Nama Agen'], ['ktp', 'No. KTP'], ['alKtp', 'Alamat KTP'],
    ['kel', 'Kelurahan'], ['kec', 'Kecamatan'], ['kota', 'Kota/Kab KTP'], ['alKantor', 'Alamat Kantor'], ['sumber', 'Sumber']]
};
const NUM = { harga: 1, lama: 1, orang: 1, jamGratis: 1, biaya: 1, nominal: 1, bulan: 1, pph: 1, jml: 1, urut: 1 };
const TXT = { ktp: 1, dari: 1, npwp: 1, skd: 1, skdRiw: 1, skdTgl: 1, kode: 1, mulai: 1, habis: 1, tgl: 1, jt: 1, lunas: 1, selesai: 1, wa: 1, waTamu: 1, dibuat: 1, diubah: 1 };
const KIND = ['klien', 'surat', 'booking', 'tagihan'];

const WA_PANJANG_LAMA = 'Halo Bapak/Ibu {nama}, masa sewa Virtual Office {perusahaan} di {lokasi} akan berakhir pada {tgl_habis} ({sisa}). Supaya alamat domisili tetap aktif, silakan konfirmasi perpanjangannya ya. Terima kasih 🙏';
const WA_PANJANG = 'Selamat {salam},\nSehubungan dengan berakhirnya sewa Virtual Office\n\n{perusahaan}\nJatuh Tempo    : {tgl_habis}\nJumlah             : {jumlah}\nPPN 11%          : {ppn}\nTotal                : {total}\n\nPerpanjangan Virtual Office\nDapat di Transfer ke Bank Berikut :\nBCA - 217.047.1469\nMandiri - 101.00.1185.2827\nPT. VORENT OFFICE INDONESIA\n\nAtas perhatiannya terimakasih\nVorent Office';
const WA_SURAT = 'Halo {perusahaan}, mau info ada {jenis} masuk ke alamat Virtual Office ya, dari {pengirim}\nSilahkan dipickup segera..\nTerimakasih 🙏';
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
    '.card{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:24px;max-width:440px;width:100%}.brand{display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 16px}.brand img{height:30px;width:auto}.brand b{font-size:19px;font-weight:800;letter-spacing:.2px;background:linear-gradient(90deg,#E11D2E,#FF4F9A);-webkit-background-clip:text;background-clip:text;color:transparent}' +
    '.st{display:flex;gap:10px;align-items:center;border-radius:12px;padding:12px 14px;font-weight:800;font-size:16px;margin-bottom:16px}.st.ok{background:var(--ok-soft);color:var(--ok)}.st.bad{background:var(--bad-soft);color:var(--bad)}.st.w{background:var(--warn-soft);color:var(--warn)}' +
    '.kv{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;font-size:14px}.kv span{color:var(--ink-3)}.kv b{text-align:right;font-weight:650}p{color:var(--ink-2);font-size:13px;line-height:1.5;margin:14px 0 0}' +
    '</style></head><body><div class="card"><div class="brand"><img src="' + LOGO_ + '" alt=""><b>Vorent Office Indonesia</b></div>' + body + '</div></body></html>';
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
    case 'importKlien': return importKlien(q.token, q.rows, q.timpa);
    case 'importKontrak': return importKontrak(q.token, q.rows, q.timpa);
    case 'kontrakList': return kontrakList(q.token);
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

// tulis banyak baris sekaligus (1 kali baca + 1 kali tulis) — jauh lebih cepat daripada write_ per baris
function writeMany_(k, ups) {
  if (!ups.length) return;
  const sh = ss_().getSheetByName(SH[k]), nc = sh.getLastColumn(), last = sh.getLastRow();
  if (last < 2) return;
  const head = sh.getRange(1, 1, 1, nc).getValues()[0].map(String);
  const rng = sh.getRange(2, 1, last - 1, nc), vals = rng.getValues();
  ups.forEach(u => { const r = vals[u.row - 2]; if (!r) return; F[k].forEach(f => { const i = head.indexOf(f[1]); if (i >= 0 && u.o[f[0]] !== undefined) r[i] = u.o[f[0]]; }); });
  F[k].forEach(f => { if (TXT[f[0]]) { const i = head.indexOf(f[1]); if (i >= 0) sh.getRange(2, i + 1, last - 1, 1).setNumberFormat('@'); } });
  rng.setValues(vals);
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
const mulaiPro_ = p => { const d = String(p.tglLunas || p.tglDp || '').slice(0, 10); return isD_(d) ? d : ''; };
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
        const k = have[p.id], o = {};
        if (k.proInfo !== info) o.proInfo = info;
        const mk = mulaiPro_(p);   // klien baru: mulai kontrak = tanggal bayar di Prospek, lama 1 tahun (bisa diubah)
        if (k.status === 'baru' && !k.mulai && mk) { o.mulai = mk; o.lama = 12; o.habis = habisOf_(mk, 12); o.status = 'aktif'; }
        if (Object.keys(o).length) { o.diubah = now_(); write_('klien', o, k._row); n++; }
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
        lokasi: L.id || '', paket: paket, harga: Number(p.harga) || '', ppn: p.ppn || 'ya',
        mulai: mulaiPro_(p), lama: mulaiPro_(p) ? 12 : '', habis: mulaiPro_(p) ? habisOf_(mulaiPro_(p), 12) : '', status: mulaiPro_(p) ? 'aktif' : 'baru',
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
  try { konLog_(Object.assign({}, k, { mulai: dari, habis: habis, lama: n }), { tgl: today_(), versi: '', oleh: u.name }); } catch (e) {}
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
    if (o.jml !== undefined) o.jml = Math.max(1, Math.min(999, Math.round(o.jml) || 1));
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
    if (o.pph !== undefined) o.pph = Math.max(0, Math.round(o.pph));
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
    if (kind === 'klien' && cur) { try { konSync_(Object.assign({}, cur, o)); } catch (e) {} }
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
    try { konLog_(Object.assign({}, k, { mulai: dari, habis: habis, lama: n }), { tgl: today_(), versi: '', oleh: u.name }); } catch (e) {}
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
    ['npwp', 'jabatan', 'nama', 'email', 'wa', 'ktp', 'alKtp', 'kel', 'kec', 'kota', 'alKantor'].forEach(f => { if (r[f] !== undefined) o[f] = String(r[f] || '').trim().slice(0, 300); });
    const tgl = isD_(r.tgl) ? r.tgl : (r.skdBaru && k.skd ? today_() : (k.mulai || today_()));
    o.skdTgl = tgl;
    if (!k.kode) o.kode = Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase();
    if (!k.skd || r.skdBaru) {
      const no = Math.max(Number(set.skd.last) || 0, skdMax_(all)) + 1;   // lanjut dari nomor terbesar (setting / data lama)
      if (k.skd) o.skdRiw = [k.skdRiw, k.skd].filter(String).join(', ').slice(0, 1000);   // nomor periode sebelumnya disimpan
      const kp = /silver/i.test(String(k.paket || '')) ? 'SVR' : 'BSC';   // kode paket: Silver = SVR, Basic = BSC
      o.skd = String(set.skd.format || DEF_SET.skd.format).replace('{no}', '0' + no).replace('{bln}', '0' + Number(tgl.slice(5, 7))).replace('{thn}', tgl.slice(0, 4))
        .replace('{paket}', kp).replace(/\/(BSC|SVR)\//i, '/' + kp + '/');
      set.skd.last = no;
      writeSet_(ss_().getSheetByName(SH.set), set);
    }
    write_('klien', o, k._row);
    bump_();
    const out = read_('klien').find(x => x.id === id); delete out._row;
    let kn = null; try { kn = konLog_(out, { tgl: tgl, versi: r.versi === 'pkp' ? 'pkp' : 'qr', oleh: u.name }); } catch (e) {}
    return { rec: out, skdLast: set.skd.last, ver: ver_(), kon: kn };
  } finally { lock.releaseLock(); }
}

// ===== riwayat kontrak (1 baris per kontrak/perpanjangan, seperti sheet Input) =====
const KON_F_ = ['npwp', 'nama', 'jabatan', 'email', 'wa', 'paket', 'harga', 'mulai', 'habis', 'lama', 'sc', 'agen', 'ktp', 'alKtp', 'kel', 'kec', 'kota', 'alKantor'];
function konKey_(pt, mulai, habis) { return norm_(pt) + '|' + (mulai || '') + '|' + (habis || ''); }
// catat kontrak dari data klien; dilewati kalau kontrak (klien + mulai + berakhir) sudah tercatat
function konLog_(k, x) {
  const sh = ss_().getSheetByName(SH.kon), all = read_('kon'), pt = k.perusahaan || k.pt || k.nama;
  const key = konKey_(pt, k.mulai, k.habis);
  if (all.some(c => c.klien === k.id && konKey_(c.pt, c.mulai, c.habis) === key)) return null;
  const o = { id: uid_(), klien: k.id, pt: pt, urut: all.length ? Math.max.apply(null, all.map(c => Number(c.urut) || 0)) + 1 : 1, tgl: x.tgl || today_(), versi: x.versi || '', skd: k.skd || '', dibuat: now_(), oleh: x.oleh || '', sumber: 'app' };
  KON_F_.forEach(f => { o[f] = k[f] == null ? '' : k[f]; });
  write_('kon', o); bump_();
  return o;
}
// data klien dilengkapi → baris riwayat kontrak yang periodenya sama (mulai + berakhir) ikut diperbarui
function konSync_(k) {
  if (!k.mulai || !k.habis) return;
  const ups = [];
  read_('kon').forEach(c => {
    if (c.klien !== k.id || c.mulai !== k.mulai || c.habis !== k.habis) return;
    const o = { pt: k.perusahaan || k.nama, skd: k.skd || c.skd };
    KON_F_.forEach(f => { if (k[f] != null && String(k[f]) !== '' && String(k[f]) !== String(c[f])) o[f] = k[f]; });
    ups.push({ row: c._row, o: o });
  });
  if (ups.length) writeMany_('kon', ups);
}
function kontrakList(token) {
  who_(token);
  return { kon: read_('kon').map(o => { delete o._row; return o; }) };
}
function importKontrak(token, rows, timpa) {
  const u = who_(token); writer_(u);
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada data kontrak');
  if (rows.length > 600) throw new Error('Maksimal 600 baris sekali kirim');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const ada = {}, kl = {}; let mx = 0, up = 0;
    read_('kon').forEach(c => { ada[konKey_(c.pt, c.mulai, c.habis)] = c; mx = Math.max(mx, Number(c.urut) || 0); });
    read_('klien').forEach(k => { kl[norm_(k.perusahaan || k.nama)] = k.id; });
    const t = now_(), list = [], ups = []; let dup = 0, bad = 0;
    rows.forEach(r => {
      const pt = String(r.pt || '').trim().slice(0, 300);
      if (!pt) { bad++; return; }
      const o = { pt: pt };
      KON_F_.forEach(f => {
        let v = r[f]; if (v == null) v = '';
        if (f === 'harga' || f === 'lama') v = Math.max(0, Math.round(Number(v) || 0));
        else if (f === 'mulai' || f === 'habis') v = isD_(v) ? v : '';
        else v = String(v).trim().slice(0, 300);
        o[f] = v;
      });
      const key = konKey_(pt, o.mulai, o.habis), c = ada[key];
      if (c) {
        if (timpa && c._row) { const pt2 = {}; KON_F_.forEach(f => { if (o[f] !== '' && o[f] !== 0 && String(o[f]) !== String(c[f])) pt2[f] = o[f]; }); if (Object.keys(pt2).length) { ups.push({ row: c._row, o: pt2 }); up++; return; } }
        dup++; return;
      }
      o.id = uid_(); o.klien = kl[norm_(pt)] || ''; o.urut = ++mx; o.tgl = o.mulai || ''; o.versi = ''; o.skd = String(r.skd || '').slice(0, 60); o.dibuat = t; o.oleh = u.name; o.sumber = 'import';
      ada[key] = o; list.push(o);
    });
    writeMany_('kon', ups);
    appendMany_('kon', list);
    let nm = 0; rows.forEach(r => { const m = String(r.skd || '').trim().match(/^\D*(\d+)/), n = m ? parseInt(m[1], 10) : 0; if (n > nm && n < 1e7) nm = n; });
    const set = readSet_(); if (nm > (Number(set.skd.last) || 0)) { set.skd.last = nm; writeSet_(ss_().getSheetByName(SH.set), set); }   // nomor kontrak berikutnya lanjut dari nomor terbesar di data
    if (list.length || up) bump_();
    return { masuk: list.length, update: up, dobel: dup, gagal: bad, ver: ver_() };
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
function importKlien(token, rows, timpa) {
  const u = who_(token); writer_(u);
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada data untuk di-import');
  if (rows.length > 2000) throw new Error('Maksimal 2000 baris sekali import');
  const set = readSet_(), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const have = {}, ada = {}; read_('klien').forEach(k => { ada[norm_(k.perusahaan || k.nama)] = k; });
    const lok = set.lokasi || [], t = now_(), list = [], ups = []; let dup = 0, bad = 0, upd = 0;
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
        ['nama', 'jabatan', 'wa', 'email', 'npwp', 'paket', 'catatan', 'ktp', 'alKtp', 'kel', 'kec', 'kota', 'alKantor', 'sc', 'agen'].forEach(f => { if ((timpa || !isi(k[f])) && isi(o[f]) && String(o[f]) !== String(k[f] == null ? '' : k[f])) pt[f] = o[f]; });
        if (timpa && !isi(o.agen) && isi(k.agen)) pt.agen = '';   // samakan persis dengan file: agen kosong di file → dikosongkan
        if ((timpa || !isi(k.skd)) && r.skd && String(r.skd) !== String(k.skd || '')) pt.skd = String(r.skd).slice(0, 60);
        if ((timpa || !isi(k.harga)) && isi(o.harga) && Number(o.harga) !== Number(k.harga || 0)) { pt.harga = o.harga; pt.ppn = o.ppn || 'ya'; }
        if (timpa ? (isi(o.mulai) || isi(r.habis)) : (!isi(k.mulai) && !isi(k.habis))) {
          if (isi(o.mulai)) pt.mulai = o.mulai;
          if (isi(o.lama)) pt.lama = o.lama;
          const h = isD_(r.habis) ? r.habis : habisOf_(o.mulai, o.lama);
          if (h) { pt.habis = h; if (k.status === 'baru') pt.status = 'aktif'; }
        }
        if (r.status === 'berhenti' && k.status !== 'berhenti') pt.status = 'berhenti';
        if (Object.keys(pt).length) { pt.diubah = t; pt.oleh = u.name; ups.push({ row: k._row, o: pt }); upd++; } else dup++;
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
    writeMany_('klien', ups);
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
