# Virtual Office

Aplikasi pengelolaan Virtual Office: klien & masa sewa, surat/paket masuk, booking ruang meeting, dan tagihan sewa.
Login memakai akun aplikasi **Prospek** (akses diatur di menu Pengguna → Akses Virtual Office: kelola / lihat).
Klien yang **deal** di Prospek (sudah bayar DP/lunas) dengan layanan *Sewa Virtual Office* atau paket yang termasuk VO masuk otomatis (status "Lengkapi"). Data lama di-import dari Excel (menu Klien VO → Import Excel, ada template-nya); klien lain bisa diinput manual.

Alamat: https://my-razara.github.io/dashboard-virtual-office/

## Pemasangan (sekali saja)

1. **Update Code.gs Prospek** (perlu fitur `voWho` & `voClients`): buka Apps Script Prospek → tempel Code.gs terbaru →
   Deploy → Manage deployments → Edit → Version: **New version** → Deploy.
2. Buat **spreadsheet baru** khusus Virtual Office (jangan pakai spreadsheet Prospek / Finance).
3. Di spreadsheet itu: Extensions → **Apps Script** → hapus isi `Code.gs` → tempel isi `apps-script/Code.gs` repo ini → Simpan.
4. Pilih fungsi **setup** → Run → izinkan akses (Drive untuk foto surat, koneksi ke server Prospek).
5. Deploy → **New deployment** → jenis *Web app* → Execute as: **Me**, Who has access: **Anyone** → Deploy → salin URL (berakhiran `/exec`).
6. Tempel URL itu di `config.js` → `API_URL`.

Update Code.gs VO berikutnya: Deploy → Manage deployments → Edit → **New version** (URL tetap).

## Isi spreadsheet

| Sheet | Isi |
|---|---|
| Klien | klien VO, lokasi, paket, mulai & habis sewa, status |
| Surat | surat / paket masuk dan statusnya |
| Booking | booking ruang meeting, jatah gratis yang terpakai, biaya |
| Tagihan | tagihan sewa / perpanjangan |
| Pengaturan | lokasi & ruang (kapasitas, harga per jam), paket & jatah jam, template WA |
