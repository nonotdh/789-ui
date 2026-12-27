# ui-kit — framework UI generik gaya 789 / App Console

Satu kit komponen UI generik yang diekstrak dari **app-console** (`app.js` + `app.css`),
dibuat reusable dan dipakai bersama. Berlaku di atas template **style.css** (789).

## Isi

| Berkas | Isi |
|---|---|
| `core.css` | Komponen visual generik: badge, tombol, form, header floating, login overlay, modal, subnav/tab, header tabel beku, penampil PDF, panel request, chip, jarak. |
| `core.js` | Perilaku generik: `UIKIT.api`, formatter (`esc/rp/num/pendek`), `salin/salinManual`, `bukaModal/tutupModal`, `pdfTampil/pdfJsMuat`, `theadBekuPasang`. |
| `vendor/pdfjs/` | Salinan `pdf.min.js` + `pdf.worker.min.js` (pdf.js 3.11.174) untuk penampil PDF. |
| `demo.html` | Halaman demo (file:// atau http.server) untuk melihat & menguji semua komponen. |
| `style.css` | Salinan template 789 (untuk demo mandiri). |

## Pemakaian

```html
<!-- CSS: template 789 dulu, lalu kit -->
<link rel="stylesheet" href="assets/style.css?v=N">
<link rel="stylesheet" href="assets/core.css?v=N">

<!-- JS: core.js sebelum app.js, tanpa defer -->
<script src="assets/core.js?v=N"></script>
<script src="assets/app.js?v=N"></script>
```

Konfigurasi opsional sebelum `core.js` (semua punya default):

```js
window.UIKIT = {
  base: '/console',                 // default: pathname tanpa index.html
  token: () => TOKEN,               // default: baca storage 'ac_token'
  tokenNama: 'ac_token',
  pdfjsDir: 'assets/vendor/pdfjs/', // default
  on401: () => keluarLokal()        // dipanggil saat API balas 'belum masuk'
};
```

## API `window.UIKIT`

| Fungsi | Keterangan |
|---|---|
| `api(path, opts)` | `fetch` wrapper + Bearer + JSON + `on401`. `opts.tenang` menekan on401. |
| `esc(s)` | Escape HTML. |
| `rp(v)` | Format Rupiah (id-ID). |
| `num(v)` | Format angka (id-ID). |
| `pendek(s)` | Buang `http(s)://` & trailing slash. |
| `salin(teks, tombol?)` | Salin ke clipboard (+ feedback "tersalin ✓"). |
| `salinManual(teks, beres?)` | Fallback execCommand. |
| `bukaModal(judul, isiHTML, lebar?)` | Buka modal. `lebar`='pdf' → lebar+penuh, truthy → lebar. |
| `tutupModal()` | Tutup modal (`#modalWrap`). |
| `pdfJsMuat()` | Load pdf.js (promise). |
| `pdfTampil(url, wadah, judul?)` | Render PDF ke `<canvas>` di `wadah` (zoom −/+, Buka, Unduh). |
| `theadBekuPasang()` | Aktifkan header tabel beku (klon thead). Panggil sekali per app. |

## Aturan & jebakan

- **Muat `core.js` SEBELUM `app.js`** agar `window.UIKIT` siap.
- **Jangan inline `<script>` konfigurasi** — kena CSP `default-src 'self'`. Pakai
  `window.UIKIT` untuk di file eksternal, atau andalkan default (base auto-detect,
  token dari storage).
- CSS `core.css` **hanya** komponen generik. Komponen spesifik modul/bisnis tetap
  di `app.css` masing-masing aplikasi.
- `core.css` harus dimuat **setelah** `style.css` (boleh menimpa token inti).
- Tabel beku butuh struktur `.tscroll > table[thead]`; tabel di dalam modal dilewati.
- Penampil PDF butuh `vendor/pdfjs/` (salinan). Tidak perlu restart container untuk
  aset statis nginx.

## Dist

Kit hidup di repo `ui-template/apps/common/ui-kit/`. Salin ke `assets/` app target atau
deploy lewat `sync.py` (tambah entri `extra` di `targets.json`).
